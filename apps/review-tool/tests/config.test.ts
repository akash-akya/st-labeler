import { describe, expect, test } from "bun:test";

import { loadConfig } from "../src/config";

const baseArgv = [
  "bun",
  "apps/review-tool/src/index.ts",
  "start",
  "./manifest.json",
  "--task",
  "classification",
  "--reviewer",
  "alice",
];

describe("loadConfig", () => {
  test("parses a single s3:// URL from the CLI", async () => {
    const result = await loadConfig(
      [
        ...baseArgv,
        "--s3-url",
        "s3://docs-bucket/review-pdfs?region=us-west-2&endpoint=https%3A%2F%2Fminio.example.test&forcePathStyle=true&accessKeyId=abc&secretAccessKey=def",
      ],
      {},
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.value.s3).toEqual({
      accessKeyId: "abc",
      bucket: "docs-bucket",
      endpoint: "https://minio.example.test",
      forcePathStyle: true,
      keyPrefix: "review-pdfs",
      region: "us-west-2",
      secretAccessKey: "def",
    });
  });

  test("parses S3_URL from the environment with sensible defaults", async () => {
    const result = await loadConfig(baseArgv, {
      S3_URL: "s3://docs-bucket",
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.value.s3).toEqual({
      bucket: "docs-bucket",
      forcePathStyle: false,
      region: "us-east-1",
    });
  });

  test("parses endpoint-host style S3 URLs for R2", async () => {
    const result = await loadConfig(baseArgv, {
      S3_URL:
        "s3://xxxx:yyy@c6b3f31f47e347c53c0522bccf19344d.r2.cloudflarestorage.com/st-storage-production?region=auto",
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.value.s3).toEqual({
      accessKeyId: "xxxx",
      bucket: "st-storage-production",
      endpoint:
        "https://c6b3f31f47e347c53c0522bccf19344d.r2.cloudflarestorage.com",
      forcePathStyle: true,
      region: "auto",
      secretAccessKey: "yyy",
    });
  });

  test("keeps credentialed bucket URLs in bucket form without an endpoint", async () => {
    const result = await loadConfig(baseArgv, {
      S3_URL:
        "s3://ACCESS_KEY:SECRET_KEY@docs-bucket/review-pdfs?region=us-east-1",
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.value.s3).toEqual({
      accessKeyId: "ACCESS_KEY",
      bucket: "docs-bucket",
      forcePathStyle: false,
      keyPrefix: "review-pdfs",
      region: "us-east-1",
      secretAccessKey: "SECRET_KEY",
    });
  });

  test("uses split label defaults for the splits task", async () => {
    const result = await loadConfig(
      [
        "bun",
        "apps/review-tool/src/index.ts",
        "start",
        "./manifest.json",
        "--task",
        "splits",
        "--reviewer",
        "alice",
      ],
      {},
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(
      result.value.defaultLabelsPath.endsWith("config/split-labels.json"),
    ).toBe(true);
    expect(result.value.defaultLabels).toContain("1099_r");
    expect(result.value.defaultLabels).not.toContain("invoice");
  });

  test("rejects partial credentials inside the s3:// URL", async () => {
    const result = await loadConfig(
      [...baseArgv, "--s3-url", "s3://docs-bucket?accessKeyId=abc"],
      {},
    );

    expect(result.ok).toBe(false);
    expect(result.ok ? undefined : result.error.code).toBe("invalid_config");
  });
});
