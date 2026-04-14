import type { JsonObject } from "./json";
import type { Result } from "./result";

export type ArtifactDescriptor = {
  cacheKey: string;
  contentType: "application/pdf";
  fileName: string | null;
  key: string;
};

export type ReviewMutationResult<Manifest extends JsonObject, SessionCase> = {
  manifest: Manifest;
  updatedCase: SessionCase;
};

export type TaskModule<
  Manifest extends JsonObject,
  Session,
  SessionCase,
  ReviewInput,
> = {
  taskId: string;
  applyReview: (input: {
    caseId: string;
    labels: string[];
    manifest: Manifest;
    review: ReviewInput;
    reviewedAt: string;
    reviewer: string;
  }) => Result<ReviewMutationResult<Manifest, SessionCase>>;
  buildSession: (input: {
    digest: string;
    labels: string[];
    manifest: Manifest;
    reviewer: string;
  }) => Session;
  collectLabels: (manifest: Manifest) => string[];
  getPdfArtifact: (input: {
    caseId: string;
    manifest: Manifest;
  }) => Result<ArtifactDescriptor | null>;
  parseManifest: (document: JsonObject) => Result<Manifest>;
  parseReviewInput: (document: JsonObject) => Result<ReviewInput>;
};
