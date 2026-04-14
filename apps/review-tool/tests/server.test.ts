import { beforeEach, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { digestDocument } from "@review-tool/review-core";

import { createServer } from "../src/server";
import type { AppConfig } from "../src/config";

const buildManifest = () => ({
  cases: [
    {
      case_id: "case-1",
      expected_result: {
        value: "w2",
      },
      meta: {
        source_file_name: "document-1.pdf",
      },
      status: "unverified",
    },
  ],
  name: "classification",
  schema_version: "1",
});

const buildSplitsManifest = () => ({
  cases: [
    {
      case_id: "case-1",
      expected_result: {
        status: "ok",
        value: [
          {
            final_document_type_id: "w2",
            page_range: {
              first: 1,
              last: 1,
            },
          },
          {
            final_document_type_id: null,
            page_range: {
              first: 2,
              last: 2,
            },
          },
        ],
      },
      meta: {
        page_count: 2,
        source_file_name: "split-document.pdf",
      },
      status: "unverified",
    },
  ],
  name: "splits",
  schema_version: "1",
});

let fixtureDir = "";
let manifestPath = "";
let webDistPath = "";

beforeEach(async () => {
  fixtureDir = await mkdtemp(join(tmpdir(), "review-tool-server-"));
  manifestPath = join(fixtureDir, "manifest.json");
  webDistPath = join(fixtureDir, "web-dist");

  await mkdir(webDistPath, {
    recursive: true,
  });
  await Bun.write(
    join(webDistPath, "index.html"),
    "<html><body>test</body></html>",
  );
  await writeFile(manifestPath, JSON.stringify(buildManifest(), null, 2));
});

const createConfig = (
  taskId: AppConfig["taskId"] = "classification",
): AppConfig => ({
  cacheDir: join(fixtureDir, ".review-tool-cache"),
  defaultLabels:
    taskId === "classification" ? ["w2", "1099_int"] : ["w2", "1099_int"],
  defaultLabelsPath: join(fixtureDir, "labels.json"),
  host: "127.0.0.1",
  manifestPath,
  port: 4001,
  reviewer: "alice",
  s3: null,
  taskId,
  webDistPath,
});

describe("server", () => {
  test("loads the manifest session", async () => {
    const serverResult = await createServer(createConfig());

    expect(serverResult.ok).toBe(true);

    if (!serverResult.ok) {
      return;
    }

    const response = await serverResult.value.app.request(
      "http://localhost/api/manifest",
    );
    expect(response.status).toBe(200);

    const payload = await response.json();
    expect(payload.reviewer).toBe("alice");
    expect(payload.cases).toHaveLength(1);
  });

  test("writes reviews back to disk", async () => {
    const manifest = buildManifest();
    const loadedDigest = digestDocument(manifest);
    const serverResult = await createServer(createConfig());

    expect(serverResult.ok).toBe(true);

    if (!serverResult.ok) {
      return;
    }

    const response = await serverResult.value.app.request(
      "http://localhost/api/cases/case-1",
      {
        body: JSON.stringify({
          label: "1099_int",
          loadedDigest: loadedDigest,
          note: "looked wrong",
        }),
        headers: {
          "Content-Type": "application/json",
        },
        method: "PATCH",
      },
    );

    expect(response.status).toBe(200);

    const persistedRaw = await readFile(manifestPath, "utf8");
    expect(persistedRaw).toContain('\n  "cases": [\n');
    expect(persistedRaw).toContain('\n      "case_id": "case-1"');

    const persisted = JSON.parse(persistedRaw);
    expect(persisted.cases[0].expected_result.value).toBe("1099_int");
    expect(persisted.cases[0].meta.human_review.reviewer).toBe("alice");
  });

  test("returns 409 for stale digests", async () => {
    const serverResult = await createServer(createConfig());

    expect(serverResult.ok).toBe(true);

    if (!serverResult.ok) {
      return;
    }

    const response = await serverResult.value.app.request(
      "http://localhost/api/cases/case-1",
      {
        body: JSON.stringify({
          label: "w2",
          loadedDigest: "stale",
          note: "ok",
        }),
        headers: {
          "Content-Type": "application/json",
        },
        method: "PATCH",
      },
    );

    expect(response.status).toBe(409);
  });

  test("returns 404 for a missing case", async () => {
    const manifest = buildManifest();
    const loadedDigest = digestDocument(manifest);
    const serverResult = await createServer(createConfig());

    expect(serverResult.ok).toBe(true);

    if (!serverResult.ok) {
      return;
    }

    const response = await serverResult.value.app.request(
      "http://localhost/api/cases/missing",
      {
        body: JSON.stringify({
          label: "w2",
          loadedDigest: loadedDigest,
        }),
        headers: {
          "Content-Type": "application/json",
        },
        method: "PATCH",
      },
    );

    expect(response.status).toBe(404);
  });

  test("writes split reviews back to disk", async () => {
    const manifest = buildSplitsManifest();
    await writeFile(manifestPath, JSON.stringify(manifest, null, 2));
    const loadedDigest = digestDocument(manifest);
    const serverResult = await createServer(createConfig("splits"));

    expect(serverResult.ok).toBe(true);

    if (!serverResult.ok) {
      return;
    }

    const response = await serverResult.value.app.request(
      "http://localhost/api/cases/case-1",
      {
        body: JSON.stringify({
          loadedDigest,
          note: "verified",
          splits: [
            {
              finalDocumentTypeId: "w2",
              pageRange: {
                first: 1,
                last: 2,
              },
            },
          ],
        }),
        headers: {
          "Content-Type": "application/json",
        },
        method: "PATCH",
      },
    );

    expect(response.status).toBe(200);

    const persisted = JSON.parse(await readFile(manifestPath, "utf8"));
    expect(persisted.cases[0].expected_result.value).toEqual([
      {
        final_document_type_id: "w2",
        page_range: {
          first: 1,
          last: 2,
        },
      },
    ]);
    expect(persisted.cases[0].meta.human_review.new_splits).toHaveLength(1);
  });

  test("returns 404 when a PDF reference is missing", async () => {
    const serverResult = await createServer(createConfig());

    expect(serverResult.ok).toBe(true);

    if (!serverResult.ok) {
      return;
    }

    const response = await serverResult.value.app.request(
      "http://localhost/api/cases/case-1/pdf",
    );
    expect(response.status).toBe(404);
  });

  test("returns 204 for favicon requests", async () => {
    const serverResult = await createServer(createConfig());

    expect(serverResult.ok).toBe(true);

    if (!serverResult.ok) {
      return;
    }

    const response = await serverResult.value.app.request(
      "http://localhost/favicon.ico",
    );
    expect(response.status).toBe(204);
  });
});
