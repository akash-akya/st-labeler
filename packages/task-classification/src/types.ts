import type { JsonObject } from "@review-tool/review-core";

export type ClassificationCase = JsonObject & {
  case_id: string;
  expected_result: JsonObject & {
    value: string;
  };
  meta?: JsonObject;
  status: string;
};

export type ClassificationManifest = JsonObject & {
  cases: ClassificationCase[];
  name?: string | null;
};
