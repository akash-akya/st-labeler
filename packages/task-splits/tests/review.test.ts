import { describe, expect, test } from "bun:test";

import {
  isolateSelectionAsSplit,
  moveSelectionIntoNextSplit,
  moveSelectionIntoPreviousSplit,
  splitsTask,
  validateReviewedSplits,
} from "../src/index";

const buildManifest = () => ({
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
              last: 3,
            },
          },
          {
            final_document_type_id: null,
            page_range: {
              first: 4,
              last: 5,
            },
          },
        ],
      },
      meta: {
        page_count: 5,
        source_file_name: "document.pdf",
      },
      status: "unverified",
    },
  ],
  name: "splits",
});

describe("split domain helpers", () => {
  test("isolates a selection into its own split without reordering pages", () => {
    const result = isolateSelectionAsSplit(
      [
        {
          finalDocumentTypeId: "w2",
          pageRange: { first: 1, last: 5 },
        },
      ],
      { first: 2, last: 3 },
      "w2",
    );

    expect(result).toEqual([
      {
        finalDocumentTypeId: "w2",
        pageRange: { first: 1, last: 1 },
      },
      {
        finalDocumentTypeId: "w2",
        pageRange: { first: 2, last: 3 },
      },
      {
        finalDocumentTypeId: "w2",
        pageRange: { first: 4, last: 5 },
      },
    ]);
  });

  test("moves a boundary-adjacent selection into the next split", () => {
    const result = moveSelectionIntoNextSplit(
      [
        {
          finalDocumentTypeId: "w2",
          pageRange: { first: 1, last: 3 },
        },
        {
          finalDocumentTypeId: "1099_int",
          pageRange: { first: 4, last: 5 },
        },
      ],
      { first: 3, last: 3 },
    );

    expect(result).toEqual({
      ok: true,
      value: [
        {
          finalDocumentTypeId: "w2",
          pageRange: { first: 1, last: 2 },
        },
        {
          finalDocumentTypeId: "1099_int",
          pageRange: { first: 3, last: 5 },
        },
      ],
    });
  });

  test("moves a boundary-adjacent selection into the previous split", () => {
    const result = moveSelectionIntoPreviousSplit(
      [
        {
          finalDocumentTypeId: "w2",
          pageRange: { first: 1, last: 2 },
        },
        {
          finalDocumentTypeId: "1099_int",
          pageRange: { first: 3, last: 5 },
        },
      ],
      { first: 3, last: 4 },
    );

    expect(result).toEqual({
      ok: true,
      value: [
        {
          finalDocumentTypeId: "w2",
          pageRange: { first: 1, last: 4 },
        },
        {
          finalDocumentTypeId: "1099_int",
          pageRange: { first: 5, last: 5 },
        },
      ],
    });
  });

  test("rejects disallowed split labels during validation", () => {
    const result = validateReviewedSplits({
      allowedLabels: ["1099_int", "w2"],
      pageCount: 2,
      splits: [
        {
          finalDocumentTypeId: "invoice",
          pageRange: { first: 1, last: 2 },
        },
      ],
    });

    expect(result.ok).toBe(false);
    expect(result.ok ? undefined : result.error.code).toBe("invalid_label");
  });
});

describe("splitsTask.applyReview", () => {
  test("writes reviewed splits and human review metadata", () => {
    const manifest = buildManifest();
    const result = splitsTask.applyReview({
      caseId: "case-1",
      labels: ["1099_int", "w2"],
      manifest,
      review: {
        note: "verified",
        splits: [
          {
            finalDocumentTypeId: "w2",
            pageRange: { first: 1, last: 2 },
          },
          {
            finalDocumentTypeId: "1099_int",
            pageRange: { first: 3, last: 5 },
          },
        ],
      },
      reviewedAt: "2026-04-09T12:00:00.000Z",
      reviewer: "alice",
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.value.manifest.cases[0]?.expected_result.value).toEqual([
      {
        final_document_type_id: "w2",
        page_range: { first: 1, last: 2 },
      },
      {
        final_document_type_id: "1099_int",
        page_range: { first: 3, last: 5 },
      },
    ]);
    expect(result.value.manifest.cases[0]?.meta?.human_review).toEqual({
      action: "changed",
      new_splits: [
        {
          final_document_type_id: "w2",
          page_range: { first: 1, last: 2 },
        },
        {
          final_document_type_id: "1099_int",
          page_range: { first: 3, last: 5 },
        },
      ],
      note: "verified",
      reviewed_at: "2026-04-09T12:00:00.000Z",
      reviewer: "alice",
    });
    expect(result.value.updatedCase.untypedSplitCount).toBe(0);
  });

  test("allows approving unchanged splits with untyped segments", () => {
    const manifest = buildManifest();
    const result = splitsTask.applyReview({
      caseId: "case-1",
      labels: ["1099_int", "w2"],
      manifest,
      review: {
        splits: [
          {
            finalDocumentTypeId: "w2",
            pageRange: { first: 1, last: 3 },
          },
          {
            finalDocumentTypeId: null,
            pageRange: { first: 4, last: 5 },
          },
        ],
      },
      reviewedAt: "2026-04-09T12:00:00.000Z",
      reviewer: "alice",
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.value.manifest.cases[0]?.meta?.human_review).toMatchObject({
      action: "approved",
      reviewer: "alice",
    });
  });
});
