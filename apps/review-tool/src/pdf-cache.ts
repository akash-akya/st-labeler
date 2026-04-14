import { createWriteStream } from "node:fs";
import { mkdir, rename, stat, unlink } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import { join } from "node:path";
import { createHash } from "node:crypto";

import { GetObjectCommand, NoSuchKey, S3Client } from "@aws-sdk/client-s3";
import {
  err,
  ok,
  withSerializedExecution,
  type ArtifactDescriptor,
  type Result,
} from "@review-tool/review-core";

import type { S3Config } from "./config";

type PdfCacheService = {
  ensureCached: (artifact: ArtifactDescriptor) => Promise<Result<string>>;
};

const resolveObjectKey = (prefix: string | undefined, key: string): string => {
  const normalizedKey = key.replace(/^\/+/, "");

  if (!prefix) {
    return normalizedKey;
  }

  return `${prefix}/${normalizedKey}`;
};

const fileExists = async (path: string): Promise<boolean> => {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
};

const toNodeReadable = (body: unknown): Readable | null => {
  if (body instanceof Readable) {
    return body;
  }

  if (
    typeof body === "object" &&
    body !== null &&
    "transformToWebStream" in body &&
    typeof body.transformToWebStream === "function"
  ) {
    return Readable.fromWeb(
      body.transformToWebStream() as unknown as NodeReadableStream<Uint8Array>,
    );
  }

  if (
    typeof body === "object" &&
    body !== null &&
    Symbol.asyncIterator in body
  ) {
    return Readable.from(body as AsyncIterable<Uint8Array>);
  }

  return null;
};

export const createPdfCacheService = async ({
  cacheDir,
  s3,
}: {
  cacheDir: string;
  s3: S3Config | null;
}): Promise<PdfCacheService> => {
  const pdfCacheDir = join(cacheDir, "pdfs");
  await mkdir(pdfCacheDir, {
    recursive: true,
  });

  const client = s3
    ? new S3Client({
        credentials:
          s3.accessKeyId && s3.secretAccessKey
            ? {
                accessKeyId: s3.accessKeyId,
                secretAccessKey: s3.secretAccessKey,
              }
            : undefined,
        endpoint: s3.endpoint,
        forcePathStyle: s3.forcePathStyle,
        region: s3.region,
      })
    : null;

  return {
    ensureCached: async (artifact) => {
      if (!client || !s3) {
        return err(
          "artifact_fetch_failed",
          "S3 is not configured for PDF access.",
        );
      }

      const digest = createHash("sha256")
        .update(`${artifact.cacheKey}:${artifact.key}`)
        .digest("hex");
      const extension = artifact.fileName?.toLowerCase().endsWith(".pdf")
        ? ".pdf"
        : ".pdf";
      const cachedPath = join(pdfCacheDir, `${digest}${extension}`);

      if (await fileExists(cachedPath)) {
        return ok(cachedPath);
      }

      return withSerializedExecution(cachedPath, async () => {
        if (await fileExists(cachedPath)) {
          return ok(cachedPath);
        }

        const tempPath = `${cachedPath}.download`;
        const objectKey = resolveObjectKey(s3.keyPrefix, artifact.key);

        try {
          const response = await client.send(
            new GetObjectCommand({
              Bucket: s3.bucket,
              Key: objectKey,
            }),
          );

          const readable = toNodeReadable(response.Body);

          if (!readable) {
            await unlink(tempPath).catch(() => undefined);

            return err(
              "artifact_fetch_failed",
              "PDF response body could not be streamed.",
              {
                key: objectKey,
              },
            );
          }

          await pipeline(readable, createWriteStream(tempPath));
          await rename(tempPath, cachedPath);
          await unlink(tempPath).catch(() => undefined);

          return ok(cachedPath);
        } catch (error) {
          await unlink(tempPath).catch(() => undefined);

          if (error instanceof NoSuchKey) {
            return err("not_found", "PDF artifact key does not exist.", {
              key: objectKey,
            });
          }

          return err(
            "artifact_fetch_failed",
            "Failed to fetch PDF artifact from S3.",
            {
              key: objectKey,
              cause: error,
            },
          );
        }
      });
    },
  };
};
