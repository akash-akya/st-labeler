import type {
  ApiErrorPayload,
  ClassificationReviewCase,
  ClassificationSaveReviewRequest,
  ReviewSession,
  SplitsReviewCase,
  SplitsSaveReviewRequest,
} from "./contracts";

export type ApiError = {
  code: string;
  details?: Record<string, unknown>;
  message: string;
  status: number;
};

const parseError = async (response: Response): Promise<ApiError> => {
  let payload: ApiErrorPayload | null = null;

  try {
    payload = (await response.json()) as ApiErrorPayload;
  } catch {
    payload = null;
  }

  return {
    code: payload?.error.code ?? "unknown_error",
    details: payload?.error.details,
    message:
      payload?.error.message ?? `Request failed with ${response.status}.`,
    status: response.status,
  };
};

const jsonFetch = async <Payload>(
  input: RequestInfo,
  init?: RequestInit,
): Promise<Payload> => {
  const response = await fetch(input, init);

  if (!response.ok) {
    throw await parseError(response);
  }

  return (await response.json()) as Payload;
};

const saveReview = <Payload extends object, Case>(
  caseId: string,
  payload: Payload,
) =>
  jsonFetch<{ case: Case; digest: string }>(
    `/api/cases/${encodeURIComponent(caseId)}`,
    {
      body: JSON.stringify(payload),
      headers: {
        "Content-Type": "application/json",
      },
      method: "PATCH",
    },
  );

export const fetchManifest = () => jsonFetch<ReviewSession>("/api/manifest");

export const saveClassificationReview = (
  caseId: string,
  payload: ClassificationSaveReviewRequest,
) =>
  saveReview<ClassificationSaveReviewRequest, ClassificationReviewCase>(
    caseId,
    payload,
  );

export const saveSplitsReview = (
  caseId: string,
  payload: SplitsSaveReviewRequest,
) => saveReview<SplitsSaveReviewRequest, SplitsReviewCase>(caseId, payload);

export const fetchPdf = async (caseId: string): Promise<ArrayBuffer> => {
  const response = await fetch(`/api/cases/${encodeURIComponent(caseId)}/pdf`);

  if (!response.ok) {
    throw await parseError(response);
  }

  return await response.arrayBuffer();
};
