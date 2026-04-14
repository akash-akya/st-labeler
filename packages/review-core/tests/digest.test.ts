import { describe, expect, test } from "bun:test";

import {
  digestDocument,
  stablePrettyStringify,
  stableStringify,
} from "../src/index";

describe("stableStringify", () => {
  test("sorts object keys deterministically", () => {
    expect(
      stableStringify({
        zebra: 1,
        alpha: {
          second: 2,
          first: 1,
        },
      }),
    ).toBe('{"alpha":{"first":1,"second":2},"zebra":1}');
  });
});

describe("stablePrettyStringify", () => {
  test("sorts object keys deterministically with two-space indentation", () => {
    expect(
      stablePrettyStringify({
        zebra: 1,
        alpha: {
          second: 2,
          first: 1,
        },
      }),
    ).toBe(`{
  "alpha": {
    "first": 1,
    "second": 2
  },
  "zebra": 1
}`);
  });
});

describe("digestDocument", () => {
  test("changes when persisted content changes", () => {
    const before = digestDocument({
      cases: [],
      name: "classification",
    });
    const after = digestDocument({
      cases: [],
      name: "classification",
      schema_version: "1",
    });

    expect(before).not.toBe(after);
  });
});
