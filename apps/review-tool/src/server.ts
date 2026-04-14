import { stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { Hono } from "hono";
import type {
  ReviewCase,
  ReviewSession,
  SaveReviewResponse,
} from "@review-tool/review-contracts";

import {
  createManifestStore,
  isJsonObject,
  ok,
  type AppError,
  type JsonObject,
  type ManifestStore,
  type TaskModule,
} from "@review-tool/review-core";

import type { AppConfig } from "./config";
import { createPdfCacheService } from "./pdf-cache";
import { classificationTask } from "@review-tool/task-classification";
import { splitsTask } from "@review-tool/task-splits";

const errorStatus = (error: AppError): number => {
  switch (error.code) {
    case "invalid_action":
    case "invalid_label":
    case "invalid_request":
      return 422;
    case "manifest_conflict":
      return 409;
    case "not_found":
      return 404;
    case "artifact_fetch_failed":
      return 502;
    default:
      return 500;
  }
};

const jsonError = (error: AppError) =>
  new Response(
    JSON.stringify({
      error: {
        code: error.code,
        details: error.details,
        message: error.message,
      },
    }),
    {
      headers: {
        "Content-Type": "application/json",
      },
      status: errorStatus(error),
    },
  );

const fileExists = async (path: string): Promise<boolean> => {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
};

const maybeServeStatic = async (
  webDistPath: string,
  requestPath: string,
): Promise<Response | null> => {
  const sanitizedPath = normalize(requestPath).replace(/^(\.\.(\/|\\|$))+/, "");
  const requestedAsset = join(
    webDistPath,
    sanitizedPath === "/" ? "index.html" : sanitizedPath.slice(1),
  );
  const assetPath =
    extname(requestedAsset).length > 0
      ? requestedAsset
      : join(webDistPath, "index.html");

  if (!(await fileExists(assetPath))) {
    return null;
  }

  return new Response(Bun.file(assetPath));
};

const createServerForTask = async <
  Manifest extends JsonObject,
  Session extends ReviewSession,
  SessionCase extends ReviewCase,
  ReviewInput,
>(
  config: AppConfig,
  task: TaskModule<Manifest, Session, SessionCase, ReviewInput>,
) => {
  type AppState = {
    manifestStore: ManifestStore<Manifest, Session, SessionCase, ReviewInput>;
    pdfCache: Awaited<ReturnType<typeof createPdfCacheService>>;
    webDistPath: string;
  };

  const manifestStore = createManifestStore({
    defaultLabels: config.defaultLabels,
    manifestPath: config.manifestPath,
    reviewer: config.reviewer,
    task,
  });
  const pdfCache = await createPdfCacheService({
    cacheDir: config.cacheDir,
    s3: config.s3,
  });

  const state: AppState = {
    manifestStore,
    pdfCache,
    webDistPath: config.webDistPath,
  };

  const app = new Hono<{ Variables: AppState }>();

  app.use(async (c, next) => {
    c.set("manifestStore", state.manifestStore);
    c.set("pdfCache", state.pdfCache);
    c.set("webDistPath", state.webDistPath);
    await next();
  });

  app.get("/api/manifest", async (c) => {
    const sessionResult = await c.get("manifestStore").loadSession();

    if (!sessionResult.ok) {
      return jsonError(sessionResult.error);
    }

    return c.json(sessionResult.value);
  });

  app.patch("/api/cases/:caseId", async (c) => {
    let body: unknown;

    try {
      body = await c.req.json();
    } catch (error) {
      return jsonError({
        code: "invalid_request",
        message: "Request body must be valid JSON.",
        details: {
          cause: error,
        },
      });
    }

    if (!isJsonObject(body)) {
      return jsonError({
        code: "invalid_request",
        message: "Review payload must be a JSON object.",
      });
    }

    const loadedDigest =
      typeof body.loadedDigest === "string" ? body.loadedDigest.trim() : "";

    if (loadedDigest.length === 0) {
      return jsonError({
        code: "invalid_request",
        message: "Review payload must include a loadedDigest string.",
      });
    }

    const { loadedDigest: _loadedDigest, ...reviewDocument } = body;
    const reviewResult = task.parseReviewInput(reviewDocument);

    if (!reviewResult.ok) {
      return jsonError(reviewResult.error);
    }

    const saveResult = await c.get("manifestStore").applyReview({
      caseId: c.req.param("caseId"),
      loadedDigest,
      review: reviewResult.value,
    });

    if (!saveResult.ok) {
      return jsonError(saveResult.error);
    }

    return c.json(saveResult.value as SaveReviewResponse);
  });

  app.get("/api/cases/:caseId/pdf", async (c) => {
    const manifestResult = await c.get("manifestStore").loadTaskManifest();

    if (!manifestResult.ok) {
      return jsonError(manifestResult.error);
    }

    const taskArtifactResult = task.getPdfArtifact({
      caseId: c.req.param("caseId"),
      manifest: manifestResult.value.manifest,
    });

    if (!taskArtifactResult.ok) {
      return jsonError(taskArtifactResult.error);
    }

    if (!taskArtifactResult.value) {
      return jsonError({
        code: "not_found",
        message: "PDF is not available for this case.",
      });
    }

    const cachedResult = await c
      .get("pdfCache")
      .ensureCached(taskArtifactResult.value);

    if (!cachedResult.ok) {
      console.error("[pdf]", {
        bucket: config.s3?.bucket,
        caseId: c.req.param("caseId"),
        error: cachedResult.error,
        keyPrefix: config.s3?.keyPrefix,
        s3Configured: config.s3 !== null,
      });
      return jsonError(cachedResult.error);
    }

    return new Response(Bun.file(cachedResult.value), {
      headers: {
        "Content-Type": "application/pdf",
      },
    });
  });

  app.get("/favicon.ico", () => new Response(null, { status: 204 }));

  app.get("*", async (c) => {
    if (c.req.path.startsWith("/api/")) {
      return jsonError({
        code: "not_found",
        message: "API route not found.",
      });
    }

    const response = await maybeServeStatic(c.get("webDistPath"), c.req.path);

    if (response) {
      return response;
    }

    return c.html(
      "<!doctype html><html><body><p>Web assets are missing. Run `bun run build` from the workspace root.</p></body></html>",
      503,
    );
  });

  return ok({
    app,
  });
};

export const createServer = async (config: AppConfig) => {
  switch (config.taskId) {
    case "classification":
      return createServerForTask(config, classificationTask);
    case "splits":
      return createServerForTask(config, splitsTask);
  }
};
