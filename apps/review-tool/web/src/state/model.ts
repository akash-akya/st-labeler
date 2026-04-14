import type {
  ClassificationReviewCase as CaseSummary,
  ClassificationReviewSession as SessionResponse,
} from "../api/contracts";

export type Filters = {
  caseIdQuery: string;
  fileQuery: string;
  labelQuery: string;
  status: string;
};

export type Draft = {
  approveCurrent: boolean;
  label: string;
  note: string;
};

export type DraftMap = Record<string, Draft>;

export type Notice = {
  tone: "error" | "success";
  message: string;
};

export type Model = {
  drafts: DraftMap;
  errorMessage: string | null;
  filters: Filters;
  notice: Notice | null;
  saveState: "idle" | "saving";
  selectedCaseId: string | null;
  session: SessionResponse | null;
  sessionState: "error" | "loading" | "ready";
  stale: boolean;
};

export type Msg =
  | { type: "clearNotice" }
  | { caseId: string | null; type: "discardDraft" }
  | { type: "discardAllDrafts" }
  | { caseId: string | null; patch: Partial<Draft>; type: "draftChanged" }
  | { type: "loadFailed"; message: string }
  | { type: "loadStarted" }
  | { type: "loadSucceeded"; session: SessionResponse }
  | {
      digest: string;
      savedDraft: Draft;
      type: "saveCaseSucceeded";
      updatedCase: CaseSummary;
    }
  | { savedCount: number; type: "saveFinished" }
  | { type: "saveFailed"; message: string }
  | { type: "saveStarted" }
  | { caseId: string | null; type: "selectedCaseChanged" }
  | { type: "clearFilters" }
  | { type: "setCaseIdQuery"; value: string }
  | { type: "setFileQuery"; value: string }
  | { type: "setLabelQuery"; value: string }
  | { type: "setStatus"; value: string }
  | { type: "staleManifest"; message: string };

export const initialModel: Model = {
  drafts: {},
  errorMessage: null,
  filters: {
    caseIdQuery: "",
    fileQuery: "",
    labelQuery: "",
    status: "all",
  },
  notice: null,
  saveState: "idle",
  selectedCaseId: null,
  session: null,
  sessionState: "loading",
  stale: false,
};

export const initDraft = (selectedCase: CaseSummary | null): Draft => ({
  approveCurrent: false,
  label: selectedCase?.expectedValue ?? "",
  note: "",
});

const normalizeDraft = (draft: Draft): Draft => ({
  approveCurrent: draft.approveCurrent,
  label: draft.label.trim(),
  note: draft.note.trim(),
});

export const getCaseById = (
  session: SessionResponse | null,
  caseId: string | null,
): CaseSummary | null => {
  if (!session || !caseId) {
    return null;
  }

  return session.cases.find((candidate) => candidate.caseId === caseId) ?? null;
};

export const getDraftForCase = (
  session: SessionResponse | null,
  drafts: DraftMap,
  caseId: string | null,
): Draft => {
  if (!caseId) {
    return initDraft(null);
  }

  return drafts[caseId] ?? initDraft(getCaseById(session, caseId));
};

export const getDirtyCaseIds = (drafts: DraftMap): string[] =>
  Object.keys(drafts);

export const isDraftDirty = (
  selectedCase: CaseSummary | null,
  draft: Draft,
): boolean => {
  if (!selectedCase) {
    return false;
  }

  const normalized = normalizeDraft(draft);

  return (
    normalized.label !== selectedCase.expectedValue ||
    normalized.note.length > 0 ||
    normalized.approveCurrent
  );
};

const rebuildCounts = (cases: CaseSummary[]): Record<string, number> =>
  cases.reduce<Record<string, number>>((counts, currentCase) => {
    counts[currentCase.status] = (counts[currentCase.status] ?? 0) + 1;
    return counts;
  }, {});

const withoutDraft = (drafts: DraftMap, caseId: string | null): DraftMap => {
  if (!caseId || !(caseId in drafts)) {
    return drafts;
  }

  const { [caseId]: _removed, ...rest } = drafts;
  return rest;
};

const updateDraft = (
  session: SessionResponse | null,
  drafts: DraftMap,
  caseId: string | null,
  nextDraft: Draft,
): DraftMap => {
  const selectedCase = getCaseById(session, caseId);

  if (!selectedCase || !caseId) {
    return drafts;
  }

  const alignedDraft: Draft = {
    ...nextDraft,
    approveCurrent:
      nextDraft.approveCurrent &&
      nextDraft.label.trim() === selectedCase.expectedValue,
  };

  if (!isDraftDirty(selectedCase, alignedDraft)) {
    return withoutDraft(drafts, caseId);
  }

  return {
    ...drafts,
    [caseId]: alignedDraft,
  };
};

const areDraftsEqual = (left: Draft, right: Draft): boolean => {
  const normalizedLeft = normalizeDraft(left);
  const normalizedRight = normalizeDraft(right);

  return (
    normalizedLeft.approveCurrent === normalizedRight.approveCurrent &&
    normalizedLeft.label === normalizedRight.label &&
    normalizedLeft.note === normalizedRight.note
  );
};

const rebaseDraftAfterSave = (
  currentDraft: Draft | undefined,
  savedDraft: Draft,
  updatedCase: CaseSummary,
): Draft | null => {
  if (!currentDraft) {
    return null;
  }

  if (areDraftsEqual(currentDraft, savedDraft)) {
    return null;
  }

  const normalizedCurrent = normalizeDraft(currentDraft);
  const normalizedSaved = normalizeDraft(savedDraft);

  return {
    approveCurrent:
      normalizedCurrent.approveCurrent === normalizedSaved.approveCurrent
        ? false
        : currentDraft.approveCurrent,
    label:
      normalizedCurrent.label === normalizedSaved.label
        ? updatedCase.expectedValue
        : currentDraft.label,
    note:
      normalizedCurrent.note === normalizedSaved.note ? "" : currentDraft.note,
  };
};

export const filterCases = (
  cases: CaseSummary[],
  filters: Filters,
): CaseSummary[] => {
  const caseIdQuery = filters.caseIdQuery.trim().toLowerCase();
  const fileQuery = filters.fileQuery.trim().toLowerCase();
  const labelQuery = filters.labelQuery.trim().toLowerCase();

  return cases.filter((candidate) => {
    if (filters.status !== "all" && candidate.status !== filters.status) {
      return false;
    }

    if (
      labelQuery.length > 0 &&
      !candidate.expectedValue.toLowerCase().includes(labelQuery)
    ) {
      return false;
    }

    if (fileQuery.length > 0) {
      const haystack =
        `${candidate.title} ${candidate.sourceFileName ?? ""}`.toLowerCase();

      if (!haystack.includes(fileQuery)) {
        return false;
      }
    }

    if (
      caseIdQuery.length > 0 &&
      !candidate.caseId.toLowerCase().includes(caseIdQuery)
    ) {
      return false;
    }

    return true;
  });
};

export const pickAdjacentCaseId = (
  cases: CaseSummary[],
  selectedCaseId: string | null,
  direction: -1 | 1,
): string | null => {
  if (cases.length === 0) {
    return null;
  }

  if (!selectedCaseId) {
    return cases[0]?.caseId ?? null;
  }

  const index = cases.findIndex(
    (candidate) => candidate.caseId === selectedCaseId,
  );

  if (index < 0) {
    return cases[0]?.caseId ?? null;
  }

  const nextIndex = index + direction;

  if (nextIndex < 0 || nextIndex >= cases.length) {
    return selectedCaseId;
  }

  return cases[nextIndex]?.caseId ?? selectedCaseId;
};

export const reducer = (model: Model, msg: Msg): Model => {
  switch (msg.type) {
    case "loadStarted":
      return {
        ...model,
        errorMessage: null,
        notice: null,
        sessionState: "loading",
        stale: false,
      };

    case "loadSucceeded": {
      const selectedCaseId =
        getCaseById(msg.session, model.selectedCaseId)?.caseId ??
        msg.session.cases[0]?.caseId ??
        null;

      return {
        ...model,
        drafts: {},
        errorMessage: null,
        saveState: "idle",
        selectedCaseId,
        session: msg.session,
        sessionState: "ready",
        stale: false,
      };
    }

    case "loadFailed":
      return {
        ...model,
        errorMessage: msg.message,
        sessionState: "error",
      };

    case "selectedCaseChanged":
      return {
        ...model,
        selectedCaseId: msg.caseId,
      };

    case "draftChanged": {
      const currentDraft = getDraftForCase(
        model.session,
        model.drafts,
        msg.caseId,
      );

      return {
        ...model,
        drafts: updateDraft(model.session, model.drafts, msg.caseId, {
          ...currentDraft,
          ...msg.patch,
        }),
      };
    }

    case "discardDraft":
      return {
        ...model,
        drafts: withoutDraft(model.drafts, msg.caseId),
      };

    case "discardAllDrafts":
      return {
        ...model,
        drafts: {},
      };

    case "setStatus":
      return {
        ...model,
        filters: {
          ...model.filters,
          status: msg.value,
        },
      };

    case "setCaseIdQuery":
      return {
        ...model,
        filters: {
          ...model.filters,
          caseIdQuery: msg.value,
        },
      };

    case "setLabelQuery":
      return {
        ...model,
        filters: {
          ...model.filters,
          labelQuery: msg.value,
        },
      };

    case "setFileQuery":
      return {
        ...model,
        filters: {
          ...model.filters,
          fileQuery: msg.value,
        },
      };

    case "clearFilters":
      return {
        ...model,
        filters: {
          caseIdQuery: "",
          fileQuery: "",
          labelQuery: "",
          status: "all",
        },
      };

    case "saveStarted":
      return {
        ...model,
        saveState: "saving",
      };

    case "saveCaseSucceeded": {
      if (!model.session) {
        return model;
      }

      const cases = model.session.cases.map((candidate) =>
        candidate.caseId === msg.updatedCase.caseId
          ? msg.updatedCase
          : candidate,
      );
      const nextSession = {
        ...model.session,
        cases,
        counts: rebuildCounts(cases),
        digest: msg.digest,
      };
      const draftsWithoutSavedCase = withoutDraft(
        model.drafts,
        msg.updatedCase.caseId,
      );
      const rebasedDraft = rebaseDraftAfterSave(
        model.drafts[msg.updatedCase.caseId],
        msg.savedDraft,
        msg.updatedCase,
      );

      return {
        ...model,
        drafts: rebasedDraft
          ? updateDraft(
              nextSession,
              draftsWithoutSavedCase,
              msg.updatedCase.caseId,
              rebasedDraft,
            )
          : draftsWithoutSavedCase,
        session: nextSession,
        stale: false,
      };
    }

    case "saveFinished":
      return {
        ...model,
        notice: {
          message: `${msg.savedCount} review${msg.savedCount === 1 ? "" : "s"} saved.`,
          tone: "success",
        },
        saveState: "idle",
      };

    case "saveFailed":
      return {
        ...model,
        notice: {
          message: msg.message,
          tone: "error",
        },
        saveState: "idle",
      };

    case "staleManifest":
      return {
        ...model,
        notice: {
          message: msg.message,
          tone: "error",
        },
        saveState: "idle",
        stale: true,
      };

    case "clearNotice":
      return {
        ...model,
        notice: null,
      };

    default:
      return model;
  }
};
