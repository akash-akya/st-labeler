export type JsonPrimitive = boolean | null | number | string;

export type JsonValue = JsonArray | JsonObject | JsonPrimitive;

export type JsonArray = JsonValue[];

export type JsonObject = {
  [key: string]: JsonValue;
};

export const isJsonObject = (value: unknown): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const getSortedKeys = (value: JsonObject): string[] =>
  Object.keys(value).sort((left, right) => left.localeCompare(right));

export const stableStringify = (value: JsonValue): string => {
  if (value === null) {
    return "null";
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return JSON.stringify(value);
  }

  if (typeof value === "string") {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }

  return `{${getSortedKeys(value)
    .map((key) => `${JSON.stringify(key)}:${stableStringify(value[key]!)}`)
    .join(",")}}`;
};

const sortJsonValue = (value: JsonValue): JsonValue => {
  if (value === null) {
    return value;
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return value;
  }

  if (typeof value === "string") {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map(sortJsonValue);
  }

  return Object.fromEntries(
    getSortedKeys(value).map((key) => [key, sortJsonValue(value[key]!)]),
  ) as JsonObject;
};

export const stablePrettyStringify = (
  value: JsonValue,
  indentSize = 2,
): string => JSON.stringify(sortJsonValue(value), null, indentSize);
