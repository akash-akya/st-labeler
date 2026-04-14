export type AppErrorCode =
  | "artifact_fetch_failed"
  | "invalid_action"
  | "invalid_config"
  | "invalid_json"
  | "invalid_label"
  | "invalid_manifest"
  | "invalid_request"
  | "manifest_conflict"
  | "not_found"
  | "read_failed"
  | "save_failed";

export type AppError = {
  code: AppErrorCode;
  message: string;
  details?: Record<string, unknown>;
};

export type Result<Value> =
  | {
      ok: true;
      value: Value;
    }
  | {
      ok: false;
      error: AppError;
    };

export const ok = <Value>(value: Value): Result<Value> => ({
  ok: true,
  value,
});

export const err = (
  code: AppErrorCode,
  message: string,
  details?: Record<string, unknown>,
): Result<never> => ({
  ok: false,
  error: {
    code,
    message,
    details,
  },
});
