import { readFile, rename, unlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import type { JsonObject } from "./json";
import { isJsonObject, stablePrettyStringify } from "./json";
import { withSerializedExecution } from "./lock";
import { err, ok, type Result } from "./result";
import { digestDocument } from "./digest";
import type { TaskModule } from "./task";

const readJsonDocument = async (
  manifestPath: string,
): Promise<Result<JsonObject>> => {
  let raw = "";

  try {
    raw = await readFile(manifestPath, "utf8");
  } catch (error) {
    return err("read_failed", "Failed to read manifest from disk.", {
      manifestPath,
      cause: error,
    });
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    return err("invalid_json", "Manifest is not valid JSON.", {
      manifestPath,
      cause: error,
    });
  }

  if (!isJsonObject(parsed)) {
    return err("invalid_manifest", "Manifest must be a JSON object.", {
      manifestPath,
    });
  }

  return ok(parsed);
};

export const writeJsonDocumentAtomic = async (
  manifestPath: string,
  document: JsonObject,
): Promise<Result<void>> => {
  const directory = dirname(manifestPath);
  const tempPath = join(
    directory,
    `.tmp-${Date.now()}-${Math.random().toString(16).slice(2)}.json`,
  );
  const serialized = `${stablePrettyStringify(document, 2)}\n`;

  try {
    await writeFile(tempPath, serialized, "utf8");
    await rename(tempPath, manifestPath);
  } catch (error) {
    await unlink(tempPath).catch(() => undefined);

    return err("save_failed", "Failed to save manifest to disk.", {
      manifestPath,
      cause: error,
    });
  }

  return ok(undefined);
};

type CreateManifestStoreOptions<
  Manifest extends JsonObject,
  Session,
  SessionCase,
  ReviewInput,
> = {
  defaultLabels: string[];
  manifestPath: string;
  reviewer: string;
  task: TaskModule<Manifest, Session, SessionCase, ReviewInput>;
};

type LoadedManifest<Manifest extends JsonObject> = {
  digest: string;
  labels: string[];
  manifest: Manifest;
};

const dedupeLabels = (
  defaultLabels: string[],
  manifestLabels: string[],
): string[] =>
  Array.from(new Set([...defaultLabels, ...manifestLabels])).sort(
    (left, right) => left.localeCompare(right),
  );

const loadManifest = async <
  Manifest extends JsonObject,
  Session,
  SessionCase,
  ReviewInput,
>({
  defaultLabels,
  manifestPath,
  task,
}: {
  defaultLabels: string[];
  manifestPath: string;
  task: TaskModule<Manifest, Session, SessionCase, ReviewInput>;
}): Promise<Result<LoadedManifest<Manifest>>> => {
  const readResult = await readJsonDocument(manifestPath);

  if (!readResult.ok) {
    return readResult;
  }

  const parseResult = task.parseManifest(readResult.value);

  if (!parseResult.ok) {
    return parseResult;
  }

  const manifest = parseResult.value;
  const digest = digestDocument(manifest);
  const labels = dedupeLabels(defaultLabels, task.collectLabels(manifest));

  return ok({
    digest,
    labels,
    manifest,
  });
};

export type ManifestStore<
  Manifest extends JsonObject,
  Session,
  SessionCase,
  ReviewInput,
> = {
  applyReview: (input: {
    caseId: string;
    loadedDigest: string;
    review: ReviewInput;
  }) => Promise<Result<{ case: SessionCase; digest: string }>>;
  loadSession: () => Promise<Result<Session>>;
  loadTaskManifest: () => Promise<Result<LoadedManifest<Manifest>>>;
};

export const createManifestStore = <
  Manifest extends JsonObject,
  Session,
  SessionCase,
  ReviewInput,
>({
  defaultLabels,
  manifestPath,
  reviewer,
  task,
}: CreateManifestStoreOptions<
  Manifest,
  Session,
  SessionCase,
  ReviewInput
>): ManifestStore<Manifest, Session, SessionCase, ReviewInput> => ({
  loadTaskManifest: () =>
    loadManifest({
      defaultLabels,
      manifestPath,
      task,
    }),
  loadSession: async () => {
    const loadedResult = await loadManifest({
      defaultLabels,
      manifestPath,
      task,
    });

    if (!loadedResult.ok) {
      return loadedResult;
    }

    return ok(
      task.buildSession({
        digest: loadedResult.value.digest,
        labels: loadedResult.value.labels,
        manifest: loadedResult.value.manifest,
        reviewer,
      }),
    );
  },
  applyReview: async ({ caseId, loadedDigest, review }) =>
    withSerializedExecution(manifestPath, async () => {
      const loadedResult = await loadManifest({
        defaultLabels,
        manifestPath,
        task,
      });

      if (!loadedResult.ok) {
        return loadedResult;
      }

      if (loadedResult.value.digest !== loadedDigest) {
        return err(
          "manifest_conflict",
          "Manifest changed on disk. Reload before saving.",
          {
            currentDigest: loadedResult.value.digest,
            loadedDigest,
          },
        );
      }

      const mutationResult = task.applyReview({
        caseId,
        labels: loadedResult.value.labels,
        manifest: loadedResult.value.manifest,
        review,
        reviewedAt: new Date().toISOString(),
        reviewer,
      });

      if (!mutationResult.ok) {
        return mutationResult;
      }

      const saveResult = await writeJsonDocumentAtomic(
        manifestPath,
        mutationResult.value.manifest,
      );

      if (!saveResult.ok) {
        return saveResult;
      }

      return ok({
        case: mutationResult.value.updatedCase,
        digest: digestDocument(mutationResult.value.manifest),
      });
    }),
});
