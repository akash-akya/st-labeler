import { describe, expect, test } from "bun:test";

import { classificationTask } from "../src/index";

const buildManifest = () => ({
  cases: [
    {
      case_id: "case-1",
      expected_result: {
        value: "w2",
      },
      meta: {
        relabeling: {
          candidate_shortlist: ["1099_int", "invoice"],
          rationale: "header says interest income",
        },
        review_priority: "high",
        source_file_name: "document-1.pdf",
      },
      status: "unverified",
    },
  ],
  name: "classification",
  schema_version: "1",
});

describe("classificationTask.applyReview", () => {
  test("approve keeps label, writes audit metadata, and marks case human_verified", () => {
    const result = classificationTask.applyReview({
      caseId: "case-1",
      labels: ["w2"],
      manifest: buildManifest(),
      review: {
        label: "w2",
      },
      reviewedAt: "2026-04-07T12:00:00.000Z",
      reviewer: "alice",
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.value.manifest.cases[0].expected_result.value).toBe("w2");
    expect(result.value.manifest.cases[0].status).toBe("human_verified");
    expect(result.value.manifest.cases[0].meta?.human_review).toEqual({
      action: "approved",
      new_value: "w2",
      note: null,
      reviewed_at: "2026-04-07T12:00:00.000Z",
      reviewer: "alice",
    });
  });

  test("change updates the label and preserves unrelated metadata", () => {
    const result = classificationTask.applyReview({
      caseId: "case-1",
      labels: ["1099_int", "w2"],
      manifest: buildManifest(),
      review: {
        label: "1099_int",
        note: "looked wrong",
      },
      reviewedAt: "2026-04-07T12:00:00.000Z",
      reviewer: "alice",
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.value.manifest.cases[0].expected_result.value).toBe(
      "1099_int",
    );
    expect(result.value.manifest.cases[0].meta?.relabeling).toEqual({
      candidate_shortlist: ["1099_int", "invoice"],
      rationale: "header says interest income",
    });
    expect(result.value.updatedCase.relabeling?.candidateShortlist).toEqual([
      "1099_int",
      "invoice",
    ]);
  });

  test("repeated review overwrites the latest human review", () => {
    const manifest = buildManifest();
    manifest.cases[0].meta = {
      ...manifest.cases[0].meta,
      human_review: {
        action: "approved",
        new_value: "w2",
        note: null,
        reviewed_at: "2026-04-06T12:00:00.000Z",
        reviewer: "bob",
      },
    };

    const result = classificationTask.applyReview({
      caseId: "case-1",
      labels: ["1099_int", "w2"],
      manifest,
      review: {
        label: "1099_int",
      },
      reviewedAt: "2026-04-07T12:00:00.000Z",
      reviewer: "alice",
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.value.manifest.cases[0].meta?.human_review).toEqual({
      action: "changed",
      new_value: "1099_int",
      note: null,
      reviewed_at: "2026-04-07T12:00:00.000Z",
      reviewer: "alice",
    });
  });
});

describe("classificationTask.applyReview validation", () => {
  test("rejects invalid case ids", () => {
    const result = classificationTask.applyReview({
      caseId: "missing",
      labels: ["w2"],
      manifest: buildManifest(),
      review: {
        label: "w2",
      },
      reviewedAt: "2026-04-07T12:00:00.000Z",
      reviewer: "alice",
    });

    expect(result.ok).toBe(false);
    expect(result.ok ? undefined : result.error.code).toBe("not_found");
  });

  test("rejects empty types", () => {
    const result = classificationTask.applyReview({
      caseId: "case-1",
      labels: ["w2"],
      manifest: buildManifest(),
      review: {
        label: "   ",
      },
      reviewedAt: "2026-04-07T12:00:00.000Z",
      reviewer: "alice",
    });

    expect(result.ok).toBe(false);
    expect(result.ok ? undefined : result.error.code).toBe("invalid_request");
  });

  test("rejects labels outside the available set", () => {
    const result = classificationTask.applyReview({
      caseId: "case-1",
      labels: ["w2"],
      manifest: buildManifest(),
      review: {
        label: "unknown",
      },
      reviewedAt: "2026-04-07T12:00:00.000Z",
      reviewer: "alice",
    });

    expect(result.ok).toBe(false);
    expect(result.ok ? undefined : result.error.code).toBe("invalid_label");
  });
});
