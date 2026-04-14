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
  ClassificationHumanReview,
  ClassificationReviewCase,
  ClassificationReviewSession,
  RelabelingHint,
} from "@review-tool/review-contracts";

import type { ClassificationCase, ClassificationManifest } from "./types";

type ClassificationReviewInput = {
  label: string;
  note?: string;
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

const asPriority = (value: JsonValue | undefined): string | null => {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  if (typeof value === "number") {
    return String(value);
  }

  return null;
};

const sanitizeNote = (note: string | undefined): string | undefined => {
  if (note === undefined) {
    return undefined;
  }

  const trimmed = note.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const buildRelabelingHint = (
  meta: JsonObject | undefined,
): RelabelingHint | null => {
  const relabeling = asMetaObject(meta?.relabeling);

  if (!relabeling) {
    return null;
  }

  const shortlistValue = relabeling.candidate_shortlist;
  const candidateShortlist = Array.isArray(shortlistValue)
    ? shortlistValue.filter(
        (candidate): candidate is string => typeof candidate === "string",
      )
    : [];

  return {
    candidateShortlist,
    counterevidence: asTrimmedString(relabeling.counterevidence),
    proposedLabel: asTrimmedString(relabeling.proposed_label),
    rationale: asTrimmedString(relabeling.rationale),
    reviewPriority: asPriority(relabeling.review_priority),
    verifierStatus: asTrimmedString(relabeling.verifier_status),
  };
};

const buildHumanReview = (
  meta: JsonObject | undefined,
): ClassificationHumanReview | null => {
  const humanReview = asMetaObject(meta?.human_review);

  if (!humanReview) {
    return null;
  }

  const reviewer = asTrimmedString(humanReview.reviewer);
  const reviewedAt = asTrimmedString(humanReview.reviewed_at);
  const action = asTrimmedString(humanReview.action);
  const newValue = asTrimmedString(humanReview.new_value);

  if (
    reviewer === null ||
    reviewedAt === null ||
    newValue === null ||
    (action !== "approved" && action !== "changed")
  ) {
    return null;
  }

  return {
    action,
    kind: "classification",
    newValue,
    note: asTrimmedString(humanReview.note),
    reviewedAt,
    reviewer,
  };
};

const buildCaseView = (
  reviewCase: ClassificationCase,
): ClassificationReviewCase => {
  const sourceFileName = asTrimmedString(reviewCase.meta?.source_file_name);
  const relabeling = buildRelabelingHint(reviewCase.meta);

  return {
    caseId: reviewCase.case_id,
    expectedValue: reviewCase.expected_result.value,
    humanReview: buildHumanReview(reviewCase.meta),
    pdfAvailable:
      asTrimmedString(reviewCase.meta?.pdf_artifact_s3_key) !== null,
    priority:
      asPriority(reviewCase.meta?.review_priority) ??
      relabeling?.reviewPriority ??
      null,
    relabeling,
    sourceFileName,
    status: reviewCase.status,
    title: sourceFileName ?? reviewCase.case_id,
  };
};

const buildStatusCounts = (
  cases: ClassificationCase[],
): Record<string, number> =>
  cases.reduce<Record<string, number>>((counts, reviewCase) => {
    counts[reviewCase.status] = (counts[reviewCase.status] ?? 0) + 1;
    return counts;
  }, {});

const findCaseIndex = (
  manifest: ClassificationManifest,
  caseId: string,
): number =>
  manifest.cases.findIndex((reviewCase) => reviewCase.case_id === caseId);

const getCaseOrError = (
  manifest: ClassificationManifest,
  caseId: string,
): Result<ClassificationCase> => {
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
): Result<ClassificationCase> => {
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

  if (
    typeof value.expected_result.value !== "string" ||
    value.expected_result.value.trim().length === 0
  ) {
    return err(
      "invalid_manifest",
      "Each case must have an expected_result.value string.",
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

  return ok(value as ClassificationCase);
};

const parseReviewInput = (
  document: JsonObject,
): Result<ClassificationReviewInput> => {
  const label = asTrimmedString(document.label);

  if (label === null) {
    return err("invalid_request", "Type cannot be empty.");
  }

  const noteValue = document.note;

  if (noteValue !== undefined && typeof noteValue !== "string") {
    return err("invalid_request", "Note must be a string when present.");
  }

  return ok({
    label,
    note: typeof noteValue === "string" ? noteValue : undefined,
  });
};

export const classificationTask: TaskModule<
  ClassificationManifest,
  ClassificationReviewSession,
  ClassificationReviewCase,
  ClassificationReviewInput
> = {
  taskId: "classification",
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
    }

    return ok(document as ClassificationManifest);
  },
  parseReviewInput,
  collectLabels: (manifest) =>
    Array.from(
      new Set(
        manifest.cases.map((reviewCase) => reviewCase.expected_result.value),
      ),
    ).sort((left, right) => left.localeCompare(right)),
  buildSession: ({
    digest,
    labels,
    manifest,
    reviewer,
  }): ClassificationReviewSession => ({
    cases: manifest.cases.map(buildCaseView),
    counts: buildStatusCounts(manifest.cases),
    digest,
    labels,
    name:
      typeof manifest.name === "string" && manifest.name.trim().length > 0
        ? manifest.name
        : "classification",
    reviewer,
    taskId: "classification",
  }),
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

    const nextValue = review.label.trim();

    if (nextValue.length === 0) {
      return err("invalid_request", "Type cannot be empty.", {
        caseId,
      });
    }

    const action =
      nextValue === currentCase.expected_result.value ? "approved" : "changed";

    if (action === "changed" && !labels.includes(nextValue)) {
      return err("invalid_label", "Label is not available for this manifest.", {
        caseId,
        newValue: nextValue,
      });
    }

    const meta = currentCase.meta ?? {};
    const updatedCase: ClassificationCase = {
      ...currentCase,
      expected_result: {
        ...currentCase.expected_result,
        value: nextValue,
      },
      meta: {
        ...meta,
        human_review: {
          reviewer,
          reviewed_at: reviewedAt,
          action,
          new_value: nextValue,
          note: sanitizeNote(review.note) ?? null,
        },
      },
      status: "human_verified",
    };

    const updatedCases = manifest.cases.map((reviewCase, index) =>
      index === caseIndex ? updatedCase : reviewCase,
    );

    const updatedManifest: ClassificationManifest = {
      ...manifest,
      cases: updatedCases,
    };

    return ok({
      manifest: updatedManifest,
      updatedCase: buildCaseView(updatedCase),
    });
  },
};
