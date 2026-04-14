import {
  err,
  isJsonObject,
  ok,
  type ArtifactDescriptor,
  type JsonObject,
  type JsonValue,
  type Result,
  type TaskModule,
} from "@review-tool/review-core";
import type {
  ReviewedSplit,
  SplitsHumanReview,
  SplitsReviewCase,
  SplitsReviewSession,
} from "@review-tool/review-contracts";

import { countUntypedSplits, validateReviewedSplits } from "./domain";
import type { SplitsCase, SplitsCaseValue, SplitsManifest } from "./types";

type SplitsReviewInput = {
  note?: string;
  splits: ReviewedSplit[];
};

const asTrimmedString = (value: JsonValue | undefined): string | null => {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const asMetaObject = (value: JsonValue | undefined): JsonObject | null =>
  isJsonObject(value) ? value : null;

const asInteger = (value: JsonValue | undefined): number | null =>
  typeof value === "number" && Number.isInteger(value) ? value : null;

const sanitizeNote = (note: string | undefined): string | undefined => {
  if (note === undefined) {
    return undefined;
  }

  const trimmed = note.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const buildReviewedSplit = (value: SplitsCaseValue): ReviewedSplit | null => {
  const pageRange = asMetaObject(value.page_range);
  const first = asInteger(pageRange?.first);
  const last = asInteger(pageRange?.last);
  const finalDocumentTypeId =
    value.final_document_type_id === null
      ? null
      : asTrimmedString(value.final_document_type_id);

  if (first === null || last === null) {
    return null;
  }

  return {
    finalDocumentTypeId,
    pageRange: {
      first,
      last,
    },
  };
};

const buildHumanReview = (
  meta: JsonObject | undefined,
): SplitsHumanReview | null => {
  const humanReview = asMetaObject(meta?.human_review);

  if (!humanReview) {
    return null;
  }

  const reviewer = asTrimmedString(humanReview.reviewer);
  const reviewedAt = asTrimmedString(humanReview.reviewed_at);
  const action = asTrimmedString(humanReview.action);
  const splitsValue = humanReview.new_splits;

  if (
    reviewer === null ||
    reviewedAt === null ||
    (action !== "approved" && action !== "changed") ||
    !Array.isArray(splitsValue)
  ) {
    return null;
  }

  const splits = splitsValue
    .map((value) =>
      isJsonObject(value) ? buildReviewedSplit(value as SplitsCaseValue) : null,
    )
    .filter((value): value is ReviewedSplit => value !== null);

  if (splits.length !== splitsValue.length) {
    return null;
  }

  return {
    action,
    kind: "splits",
    note: asTrimmedString(humanReview.note),
    reviewedAt,
    reviewer,
    splits,
  };
};

const buildCaseSplits = (reviewCase: SplitsCase): Result<ReviewedSplit[]> => {
  const rawSplits = reviewCase.expected_result.value;

  if (!Array.isArray(rawSplits)) {
    return err(
      "invalid_manifest",
      "Split cases must have an expected_result.value array.",
      {
        caseId: reviewCase.case_id,
      },
    );
  }

  const splits: ReviewedSplit[] = [];

  for (const [index, value] of rawSplits.entries()) {
    if (!isJsonObject(value)) {
      return err("invalid_manifest", "Each split entry must be an object.", {
        caseId: reviewCase.case_id,
        splitIndex: index,
      });
    }

    const split = buildReviewedSplit(value as SplitsCaseValue);

    if (!split) {
      return err(
        "invalid_manifest",
        "Each split entry must have a valid page range.",
        {
          caseId: reviewCase.case_id,
          splitIndex: index,
        },
      );
    }

    splits.push(split);
  }

  return ok(splits);
};

const buildCaseView = (reviewCase: SplitsCase): Result<SplitsReviewCase> => {
  const splitsResult = buildCaseSplits(reviewCase);

  if (!splitsResult.ok) {
    return splitsResult;
  }

  const sourceFileName = asTrimmedString(reviewCase.meta?.source_file_name);
  const diversityTagsValue = reviewCase.meta?.diversity_tags;
  const diversityTags = Array.isArray(diversityTagsValue)
    ? diversityTagsValue.filter(
        (value): value is string => typeof value === "string",
      )
    : [];
  const pageCount = asInteger(reviewCase.meta?.page_count);

  if (pageCount === null || pageCount < 1) {
    return err(
      "invalid_manifest",
      "Split cases require a positive integer meta.page_count.",
      {
        caseId: reviewCase.case_id,
      },
    );
  }

  const structureValidation = validateReviewedSplits({
    allowedLabels: Array.from(
      new Set(
        splitsResult.value
          .map((split) => split.finalDocumentTypeId)
          .filter((value): value is string => value !== null),
      ),
    ),
    pageCount,
    splits: splitsResult.value,
  });

  if (!structureValidation.ok) {
    return err("invalid_manifest", structureValidation.error.message, {
      ...structureValidation.error.details,
      caseId: reviewCase.case_id,
    });
  }

  return ok({
    caseId: reviewCase.case_id,
    diversityTags,
    humanReview: buildHumanReview(reviewCase.meta),
    pageCount,
    pdfAvailable:
      asTrimmedString(reviewCase.meta?.pdf_artifact_s3_key) !== null,
    priority: null,
    sourceFileName,
    splitCount: structureValidation.value.length,
    splits: structureValidation.value,
    status: reviewCase.status,
    title: sourceFileName ?? reviewCase.case_id,
    untypedSplitCount: countUntypedSplits(structureValidation.value),
  });
};

const buildStatusCounts = (cases: SplitsCase[]): Record<string, number> =>
  cases.reduce<Record<string, number>>((counts, reviewCase) => {
    counts[reviewCase.status] = (counts[reviewCase.status] ?? 0) + 1;
    return counts;
  }, {});

const findCaseIndex = (manifest: SplitsManifest, caseId: string): number =>
  manifest.cases.findIndex((reviewCase) => reviewCase.case_id === caseId);

const getCaseOrError = (
  manifest: SplitsManifest,
  caseId: string,
): Result<SplitsCase> => {
  const caseIndex = findCaseIndex(manifest, caseId);

  if (caseIndex < 0) {
    return err("not_found", "Case not found.", {
      caseId,
    });
  }

  const reviewCase = manifest.cases[caseIndex];

  if (!reviewCase) {
    return err("not_found", "Case not found.", {
      caseId,
    });
  }

  return ok(reviewCase);
};

const validateManifestCase = (
  value: JsonValue,
  index: number,
): Result<SplitsCase> => {
  if (!isJsonObject(value)) {
    return err("invalid_manifest", "Each case must be a JSON object.", {
      index,
    });
  }

  if (typeof value.case_id !== "string" || value.case_id.trim().length === 0) {
    return err("invalid_manifest", "Each case must have a case_id string.", {
      index,
    });
  }

  if (!isJsonObject(value.expected_result)) {
    return err(
      "invalid_manifest",
      "Each case must have an expected_result object.",
      {
        caseId: value.case_id,
      },
    );
  }

  if (!Array.isArray(value.expected_result.value)) {
    return err(
      "invalid_manifest",
      "Split cases must have an expected_result.value array.",
      {
        caseId: value.case_id,
      },
    );
  }

  if (typeof value.status !== "string" || value.status.trim().length === 0) {
    return err("invalid_manifest", "Each case must have a status string.", {
      caseId: value.case_id,
    });
  }

  if (value.meta !== undefined && !isJsonObject(value.meta)) {
    return err(
      "invalid_manifest",
      "Case meta must be an object when present.",
      {
        caseId: value.case_id,
      },
    );
  }

  return ok(value as SplitsCase);
};

const parseReviewInput = (document: JsonObject): Result<SplitsReviewInput> => {
  const noteValue = document.note;

  if (noteValue !== undefined && typeof noteValue !== "string") {
    return err("invalid_request", "Note must be a string when present.");
  }

  const splitsValue = document.splits;

  if (!Array.isArray(splitsValue)) {
    return err(
      "invalid_request",
      "Split review payload must include a splits array.",
    );
  }

  const splits: ReviewedSplit[] = [];

  for (const [index, value] of splitsValue.entries()) {
    if (!isJsonObject(value)) {
      return err("invalid_request", "Each reviewed split must be an object.", {
        splitIndex: index,
      });
    }

    const pageRange = asMetaObject(value.pageRange);
    const first = asInteger(pageRange?.first);
    const last = asInteger(pageRange?.last);
    const finalDocumentTypeId =
      value.finalDocumentTypeId === null
        ? null
        : asTrimmedString(value.finalDocumentTypeId);

    if (first === null || last === null) {
      return err(
        "invalid_request",
        "Each reviewed split must include a valid pageRange.",
        {
          splitIndex: index,
        },
      );
    }

    splits.push({
      finalDocumentTypeId,
      pageRange: {
        first,
        last,
      },
    });
  }

  return ok({
    note: typeof noteValue === "string" ? noteValue : undefined,
    splits,
  });
};

export const splitsTask: TaskModule<
  SplitsManifest,
  SplitsReviewSession,
  SplitsReviewCase,
  SplitsReviewInput
> = {
  taskId: "splits",
  parseManifest: (document) => {
    const casesValue = document.cases;

    if (!Array.isArray(casesValue)) {
      return err("invalid_manifest", "Manifest must contain a cases array.");
    }

    for (const [index, reviewCase] of casesValue.entries()) {
      const validationResult = validateManifestCase(reviewCase, index);

      if (!validationResult.ok) {
        return validationResult;
      }

      const caseViewResult = buildCaseView(validationResult.value);

      if (!caseViewResult.ok) {
        return caseViewResult;
      }
    }

    return ok(document as SplitsManifest);
  },
  parseReviewInput,
  collectLabels: () => [],
  buildSession: ({
    digest,
    labels,
    manifest,
    reviewer,
  }): SplitsReviewSession => {
    const cases = manifest.cases.map((reviewCase) => {
      const caseViewResult = buildCaseView(reviewCase);

      if (!caseViewResult.ok) {
        throw new Error(
          `Unexpected invalid split case during session build: ${reviewCase.case_id}`,
        );
      }

      return caseViewResult.value;
    });

    return {
      cases,
      counts: buildStatusCounts(manifest.cases),
      digest,
      labels,
      name:
        typeof manifest.name === "string" && manifest.name.trim().length > 0
          ? manifest.name
          : "splits",
      reviewer,
      taskId: "splits",
    };
  },
  getPdfArtifact: ({ caseId, manifest }) => {
    const caseResult = getCaseOrError(manifest, caseId);

    if (!caseResult.ok) {
      return caseResult;
    }

    const key = asTrimmedString(caseResult.value.meta?.pdf_artifact_s3_key);

    if (key === null) {
      return ok(null);
    }

    return ok<ArtifactDescriptor>({
      cacheKey: caseResult.value.case_id,
      contentType: "application/pdf",
      fileName: asTrimmedString(caseResult.value.meta?.pdf_artifact_file_name),
      key,
    });
  },
  applyReview: ({ caseId, labels, manifest, review, reviewedAt, reviewer }) => {
    const caseIndex = findCaseIndex(manifest, caseId);

    if (caseIndex < 0) {
      return err("not_found", "Case not found.", {
        caseId,
      });
    }

    const currentCase = manifest.cases[caseIndex];

    if (!currentCase) {
      return err("not_found", "Case not found.", {
        caseId,
      });
    }

    const pageCount = asInteger(currentCase.meta?.page_count);

    if (pageCount === null) {
      return err(
        "invalid_manifest",
        "Split cases require meta.page_count for review validation.",
        { caseId },
      );
    }

    const validatedSplitsResult = validateReviewedSplits({
      allowedLabels: labels,
      pageCount,
      splits: review.splits,
    });

    if (!validatedSplitsResult.ok) {
      return validatedSplitsResult;
    }

    const currentSplitsResult = buildCaseSplits(currentCase);

    if (!currentSplitsResult.ok) {
      return currentSplitsResult;
    }

    const nextSplits = validatedSplitsResult.value;
    const action =
      JSON.stringify(nextSplits) === JSON.stringify(currentSplitsResult.value)
        ? "approved"
        : "changed";

    const meta = currentCase.meta ?? {};
    const updatedCase: SplitsCase = {
      ...currentCase,
      expected_result: {
        ...currentCase.expected_result,
        value: nextSplits.map((split) => ({
          final_document_type_id: split.finalDocumentTypeId,
          page_range: {
            first: split.pageRange.first,
            last: split.pageRange.last,
          },
        })),
      },
      meta: {
        ...meta,
        human_review: {
          reviewer,
          reviewed_at: reviewedAt,
          action,
          new_splits: nextSplits.map((split) => ({
            final_document_type_id: split.finalDocumentTypeId,
            page_range: {
              first: split.pageRange.first,
              last: split.pageRange.last,
            },
          })),
          note: sanitizeNote(review.note) ?? null,
        },
      },
      status: "human_verified",
    };

    const updatedCases = manifest.cases.map((reviewCase, index) =>
      index === caseIndex ? updatedCase : reviewCase,
    );

    const updatedManifest: SplitsManifest = {
      ...manifest,
      cases: updatedCases,
    };

    const updatedCaseView = buildCaseView(updatedCase);

    if (!updatedCaseView.ok) {
      return updatedCaseView;
    }

    return ok({
      manifest: updatedManifest,
      updatedCase: updatedCaseView.value,
    });
  },
};
