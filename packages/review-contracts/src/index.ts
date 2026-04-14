export type ReviewAction = "approved" | "changed";

export type PageRange = {
  first: number;
  last: number;
};

export type ReviewedSplit = {
  finalDocumentTypeId: string | null;
  pageRange: PageRange;
};

type BaseHumanReview = {
  action: ReviewAction;
  note: string | null;
  reviewedAt: string;
  reviewer: string;
};

export type ClassificationHumanReview = BaseHumanReview & {
  kind: "classification";
  newValue: string;
};

export type SplitsHumanReview = BaseHumanReview & {
  kind: "splits";
  splits: ReviewedSplit[];
};

export type HumanReview = ClassificationHumanReview | SplitsHumanReview;

export type RelabelingHint = {
  candidateShortlist: string[];
  counterevidence: string | null;
  proposedLabel: string | null;
  rationale: string | null;
  reviewPriority: string | null;
  verifierStatus: string | null;
};

type BaseReviewCase = {
  caseId: string;
  pdfAvailable: boolean;
  priority: string | null;
  sourceFileName: string | null;
  status: string;
  title: string;
};

export type ClassificationReviewCase = BaseReviewCase & {
  expectedValue: string;
  humanReview: ClassificationHumanReview | null;
  relabeling: RelabelingHint | null;
};

export type SplitsReviewCase = BaseReviewCase & {
  diversityTags: string[];
  humanReview: SplitsHumanReview | null;
  pageCount: number;
  splitCount: number;
  splits: ReviewedSplit[];
  untypedSplitCount: number;
};

export type ReviewCase = ClassificationReviewCase | SplitsReviewCase;

type BaseReviewSession = {
  counts: Record<string, number>;
  digest: string;
  labels: string[];
  name: string;
  reviewer: string;
};

export type ClassificationReviewSession = BaseReviewSession & {
  cases: ClassificationReviewCase[];
  taskId: "classification";
};

export type SplitsReviewSession = BaseReviewSession & {
  cases: SplitsReviewCase[];
  taskId: "splits";
};

export type ReviewSession = ClassificationReviewSession | SplitsReviewSession;

export type ClassificationSaveReviewRequest = {
  label: string;
  loadedDigest: string;
  note?: string;
};

export type SplitsSaveReviewRequest = {
  loadedDigest: string;
  note?: string;
  splits: ReviewedSplit[];
};

export type SaveReviewResponse = {
  case: ReviewCase;
  digest: string;
};

export type ApiErrorPayload = {
  error: {
    code: string;
    details?: Record<string, unknown>;
    message: string;
  };
};
