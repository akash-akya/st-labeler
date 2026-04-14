import { createHash } from "node:crypto";

import type { JsonObject } from "./json";
import { stableStringify } from "./json";

export const digestDocument = (document: JsonObject): string =>
  createHash("sha256").update(stableStringify(document)).digest("hex");
