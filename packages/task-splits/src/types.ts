import type { JsonObject, JsonValue } from "@review-tool/review-core";

export type SplitsCaseValue = JsonObject & {
  final_document_type_id: string | null;
  page_range: JsonObject & {
    first: number;
    last: number;
  };
};

export type SplitsCase = JsonObject & {
  case_id: string;
  expected_result: JsonObject & {
    value: JsonValue[];
  };
  inputs?: JsonValue[];
  meta?: JsonObject;
  status: string;
};

export type SplitsManifest = JsonObject & {
  cases: SplitsCase[];
  name?: string | null;
};
