import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import * as v from "valibot";

import { err, ok, type Result } from "@review-tool/review-core";

import {
  isSupportedTaskId,
  supportedTaskIds,
  type SupportedTaskId,
} from "./tasks";

const rootDirectory = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../..",
);

const appConfigSchema = v.object({
  cacheDir: v.string(),
  defaultLabelsPath: v.string(),
  host: v.string(),
  manifestPath: v.string(),
  port: v.number(),
  reviewer: v.string(),
  s3: v.nullable(
    v.object({
      accessKeyId: v.optional(v.string()),
      bucket: v.string(),
      endpoint: v.optional(v.string()),
      forcePathStyle: v.boolean(),
      keyPrefix: v.optional(v.string()),
      region: v.string(),
      secretAccessKey: v.optional(v.string()),
    }),
  ),
  taskId: v.string(),
  webDistPath: v.string(),
});

const labelSchema = v.array(v.string());

export type S3Config = {
  accessKeyId?: string;
  bucket: string;
  endpoint?: string;
  forcePathStyle: boolean;
  keyPrefix?: string;
  region: string;
  secretAccessKey?: string;
};

export type AppConfig = {
  cacheDir: string;
  defaultLabels: string[];
  defaultLabelsPath: string;
  host: string;
  manifestPath: string;
  port: number;
  reviewer: string;
  s3: S3Config | null;
  taskId: SupportedTaskId;
  webDistPath: string;
};

const parseForcePathStyle = (value: string | undefined): boolean => {
  if (!value) {
    return false;
  }

  return value === "1" || value.toLowerCase() === "true";
};

const parsePort = (value: string | undefined): number => {
  if (!value) {
    return 4001;
  }

  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : Number.NaN;
};

const normalizeS3Prefix = (value: string): string | undefined => {
  const normalized = value.replace(/^\/+/, "").replace(/\/+$/, "");
  return normalized.length > 0 ? normalized : undefined;
};

const normalizePathSegments = (pathname: string): string[] =>
  pathname
    .split("/")
    .filter((segment) => segment.length > 0)
    .map((segment) => decodeURIComponent(segment));

const readDefaultLabels = async (
  defaultLabelsPath: string,
): Promise<Result<string[]>> => {
  let raw = "";

  try {
    raw = await readFile(defaultLabelsPath, "utf8");
  } catch (error) {
    return err("read_failed", "Failed to read the default label taxonomy.", {
      defaultLabelsPath,
      cause: error,
    });
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    return err("invalid_json", "Default label taxonomy is not valid JSON.", {
      defaultLabelsPath,
      cause: error,
    });
  }

  const labelResult = v.safeParse(labelSchema, parsed);

  if (!labelResult.success) {
    return err(
      "invalid_config",
      "Default label taxonomy must be an array of strings.",
      {
        defaultLabelsPath,
        issues: labelResult.issues,
      },
    );
  }

  return ok(labelResult.output);
};

const parseS3UrlConfig = (rawUrl: string): Result<S3Config> => {
  let parsedUrl: URL;

  try {
    parsedUrl = new URL(rawUrl);
  } catch (error) {
    return err("invalid_config", "S3 URL is not a valid URL.", {
      cause: error,
      s3Url: rawUrl,
    });
  }

  if (parsedUrl.protocol !== "s3:") {
    return err("invalid_config", "S3 URL must use the s3:// scheme.", {
      s3Url: rawUrl,
    });
  }

  const accessKeyId =
    parsedUrl.searchParams.get("accessKeyId")?.trim() ||
    decodeURIComponent(parsedUrl.username || "").trim() ||
    undefined;
  const secretAccessKey =
    parsedUrl.searchParams.get("secretAccessKey")?.trim() ||
    decodeURIComponent(parsedUrl.password || "").trim() ||
    undefined;

  if ((accessKeyId && !secretAccessKey) || (!accessKeyId && secretAccessKey)) {
    return err(
      "invalid_config",
      "S3 URL credentials must include both accessKeyId and secretAccessKey.",
    );
  }

  const endpoint = parsedUrl.searchParams.get("endpoint")?.trim() || undefined;
  const pathSegments = normalizePathSegments(parsedUrl.pathname);
  const forcePathStyleParam =
    parsedUrl.searchParams.get("forcePathStyle") ?? undefined;
  // Credentials do not imply endpoint-host form. Bucket-shaped URLs like
  // s3://ACCESS_KEY:SECRET_KEY@bucket/prefix should still parse the hostname
  // as the bucket unless the URL is using the known R2 host form.
  const usesEndpointHostShape =
    !endpoint &&
    pathSegments.length > 0 &&
    parsedUrl.hostname.endsWith(".r2.cloudflarestorage.com");

  const bucket = usesEndpointHostShape
    ? (pathSegments[0]?.trim() ?? "")
    : decodeURIComponent(parsedUrl.hostname).trim();

  if (bucket.length === 0) {
    return err("invalid_config", "S3 URL must include a bucket name.", {
      s3Url: rawUrl,
    });
  }

  if (endpoint) {
    try {
      const endpointUrl = new URL(endpoint);

      if (
        endpointUrl.protocol !== "http:" &&
        endpointUrl.protocol !== "https:"
      ) {
        return err(
          "invalid_config",
          "S3 endpoint must use http:// or https://.",
          {
            endpoint,
          },
        );
      }
    } catch (error) {
      return err("invalid_config", "S3 endpoint is not a valid URL.", {
        cause: error,
        endpoint,
      });
    }
  }

  return ok({
    accessKeyId,
    bucket,
    endpoint: usesEndpointHostShape
      ? `${parsedUrl.protocol === "s3:" ? "https:" : parsedUrl.protocol}//${parsedUrl.host}`
      : endpoint,
    forcePathStyle: usesEndpointHostShape
      ? forcePathStyleParam === undefined
        ? true
        : parseForcePathStyle(forcePathStyleParam)
      : parseForcePathStyle(forcePathStyleParam),
    keyPrefix: usesEndpointHostShape
      ? normalizeS3Prefix(pathSegments.slice(1).join("/"))
      : normalizeS3Prefix(parsedUrl.pathname),
    region: parsedUrl.searchParams.get("region")?.trim() || "us-east-1",
    secretAccessKey,
  });
};

const parseLegacyS3Config = (
  env: NodeJS.ProcessEnv,
): Result<S3Config | null> => {
  const rawConfig = {
    accessKeyId: env.S3_ACCESS_KEY_ID,
    bucket: env.S3_BUCKET,
    endpoint: env.S3_ENDPOINT,
    forcePathStyle: parseForcePathStyle(env.S3_FORCE_PATH_STYLE),
    region: env.S3_REGION,
    secretAccessKey: env.S3_SECRET_ACCESS_KEY,
  };

  const requiredValues = [
    rawConfig.bucket,
    rawConfig.region,
    rawConfig.accessKeyId,
    rawConfig.secretAccessKey,
  ];

  const hasAny = requiredValues.some((value) => value !== undefined);
  const hasAll = requiredValues.every(
    (value) => value !== undefined && value.trim().length > 0,
  );

  if (!hasAny) {
    return ok(null);
  }

  if (!hasAll) {
    return err(
      "invalid_config",
      "S3 config is partially set. Provide bucket, region, access key, and secret key together.",
    );
  }

  return ok({
    accessKeyId: rawConfig.accessKeyId as string,
    bucket: rawConfig.bucket as string,
    endpoint: rawConfig.endpoint,
    forcePathStyle: rawConfig.forcePathStyle,
    region: rawConfig.region as string,
    secretAccessKey: rawConfig.secretAccessKey as string,
  });
};

const parseS3Config = (
  rawS3Url: string | undefined,
  env: NodeJS.ProcessEnv,
): Result<S3Config | null> => {
  const s3Url = rawS3Url?.trim();

  if (s3Url) {
    return parseS3UrlConfig(s3Url);
  }

  return parseLegacyS3Config(env);
};

export const loadConfig = async (
  argv: string[],
  env: NodeJS.ProcessEnv,
): Promise<Result<AppConfig>> => {
  const command = argv.slice(2);

  if (command[0] !== "start") {
    return err(
      "invalid_config",
      `Usage: review-tool start <manifest-path> --task ${supportedTaskIds.join("|")} --reviewer <name> [--port 4001] [--s3-url s3://bucket/prefix]`,
    );
  }

  const manifestPath = command[1];

  const parsedArgs = parseArgs({
    allowPositionals: true,
    args: command.slice(2),
    options: {
      "cache-dir": {
        type: "string",
      },
      host: {
        type: "string",
      },
      labels: {
        type: "string",
      },
      port: {
        type: "string",
      },
      reviewer: {
        type: "string",
      },
      "s3-url": {
        type: "string",
      },
      task: {
        type: "string",
      },
    },
  });

  const inferredDefaultLabelsPath =
    parsedArgs.values.task === "splits"
      ? resolve(rootDirectory, "config/split-labels.json")
      : resolve(rootDirectory, "config/classification-labels.json");
  const defaultLabelsPath = parsedArgs.values.labels
    ? resolve(process.cwd(), parsedArgs.values.labels)
    : inferredDefaultLabelsPath;
  const webDistPath = resolve(rootDirectory, "apps/review-tool/web/dist");
  const cacheDir = parsedArgs.values["cache-dir"]
    ? resolve(process.cwd(), parsedArgs.values["cache-dir"])
    : resolve(
        dirname(resolve(process.cwd(), manifestPath ?? "")),
        ".review-tool-cache",
      );

  const s3Result = parseS3Config(
    parsedArgs.values["s3-url"] ?? env.S3_URL,
    env,
  );

  if (!s3Result.ok) {
    return s3Result;
  }

  const rawConfig = {
    cacheDir,
    defaultLabelsPath,
    host: parsedArgs.values.host ?? "127.0.0.1",
    manifestPath: manifestPath ? resolve(process.cwd(), manifestPath) : "",
    port: parsePort(parsedArgs.values.port),
    reviewer: parsedArgs.values.reviewer ?? "",
    s3: s3Result.value,
    taskId: parsedArgs.values.task ?? "",
    webDistPath,
  };

  const configResult = v.safeParse(appConfigSchema, rawConfig);

  if (!configResult.success) {
    return err("invalid_config", "Startup arguments are invalid.", {
      issues: configResult.issues,
    });
  }

  if (!isSupportedTaskId(configResult.output.taskId)) {
    return err(
      "invalid_config",
      `Task must be one of: ${supportedTaskIds.join(", ")}.`,
      {
        taskId: configResult.output.taskId,
      },
    );
  }

  if (configResult.output.manifestPath.trim().length === 0) {
    return err("invalid_config", "A manifest path is required.");
  }

  if (configResult.output.reviewer.trim().length === 0) {
    return err("invalid_config", "A reviewer name is required.");
  }

  if (
    !Number.isInteger(configResult.output.port) ||
    configResult.output.port < 1 ||
    configResult.output.port > 65535
  ) {
    return err(
      "invalid_config",
      "Port must be an integer between 1 and 65535.",
      {
        port: configResult.output.port,
      },
    );
  }

  const defaultLabelsResult = await readDefaultLabels(
    configResult.output.defaultLabelsPath,
  );

  if (!defaultLabelsResult.ok) {
    return defaultLabelsResult;
  }

  return ok({
    ...configResult.output,
    defaultLabels: defaultLabelsResult.value,
    taskId: configResult.output.taskId,
  });
};
