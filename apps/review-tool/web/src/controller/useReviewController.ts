import {
  startTransition,
  useCallback,
  useDeferredValue,
  useEffect,
  useEffectEvent,
  useMemo,
  useReducer,
} from "react";

import {
  fetchManifest,
  saveClassificationReview,
  type ApiError,
} from "../api/client";
import type { ClassificationReviewSession } from "../api/contracts";
import {
  isButtonKeyboardTarget,
  shouldIgnoreUnmodifiedGlobalShortcut,
} from "../keyboard";
import {
  filterCases,
  getCaseById,
  getDraftForCase,
  getDirtyCaseIds,
  initialModel,
  isDraftDirty,
  pickAdjacentCaseId,
  reducer,
} from "../state/model";

const isApiError = (value: unknown): value is ApiError =>
  typeof value === "object" &&
  value !== null &&
  "code" in value &&
  "message" in value &&
  "status" in value;

export const useReviewController = (
  initialSession?: ClassificationReviewSession,
) => {
  const [model, dispatch] = useReducer(reducer, initialSession, (session) =>
    session
      ? reducer(initialModel, {
          session,
          type: "loadSucceeded",
        })
      : initialModel,
  );
  const deferredFilters = useDeferredValue(model.filters);
  const filteredCases = useMemo(
    () => filterCases(model.session?.cases ?? [], deferredFilters),
    [deferredFilters, model.session?.cases],
  );
  const selectedCase = useMemo(
    () => getCaseById(model.session, model.selectedCaseId),
    [model.selectedCaseId, model.session],
  );
  const selectedDraft = useMemo(
    () => getDraftForCase(model.session, model.drafts, model.selectedCaseId),
    [model.drafts, model.selectedCaseId, model.session],
  );
  const dirtyCaseIds = useMemo(
    () => getDirtyCaseIds(model.drafts),
    [model.drafts],
  );
  const isSelectedCaseDirty = useMemo(
    () => isDraftDirty(selectedCase, selectedDraft),
    [selectedCase, selectedDraft],
  );
  const isSelectedCaseApproved =
    selectedCase?.humanReview?.action === "approved";
  const canMarkCurrentTypeApproved = Boolean(
    selectedCase && (!isSelectedCaseApproved || isSelectedCaseDirty),
  );
  const markCurrentTypeApprovedLabel = isSelectedCaseApproved
    ? "Re-approve current type"
    : "Mark current type approved";
  const dirtyCaseIdSet = useMemo(() => new Set(dirtyCaseIds), [dirtyCaseIds]);
  const hasDirty = dirtyCaseIds.length > 0;
  const dirtyLabel =
    dirtyCaseIds.length === 0
      ? "Saved"
      : `${dirtyCaseIds.length} unsaved change${dirtyCaseIds.length === 1 ? "" : "s"}`;
  const statuses = useMemo(
    () =>
      Array.from(
        new Set((model.session?.cases ?? []).map((item) => item.status)),
      ).sort(),
    [model.session?.cases],
  );
  const canMovePrevious = useMemo(
    () =>
      pickAdjacentCaseId(filteredCases, model.selectedCaseId, -1) !==
      model.selectedCaseId,
    [filteredCases, model.selectedCaseId],
  );
  const canMoveNext = useMemo(
    () =>
      pickAdjacentCaseId(filteredCases, model.selectedCaseId, 1) !==
      model.selectedCaseId,
    [filteredCases, model.selectedCaseId],
  );

  const loadSession = useCallback(async () => {
    dispatch({
      type: "loadStarted",
    });

    try {
      const session = await fetchManifest();

      if (session.taskId !== "classification") {
        throw new Error(
          "Loaded a non-classification session in the classification reviewer.",
        );
      }

      startTransition(() => {
        dispatch({
          session,
          type: "loadSucceeded",
        });
      });
    } catch (error) {
      dispatch({
        message: isApiError(error) ? error.message : "Failed to load manifest.",
        type: "loadFailed",
      });
    }
  }, []);

  const requestCaseSelection = useCallback(
    (caseId: string | null) => {
      if (!model.session || !caseId || model.selectedCaseId === caseId) {
        return;
      }

      const nextCase = getCaseById(model.session, caseId);

      if (!nextCase) {
        return;
      }

      dispatch({
        caseId: nextCase.caseId,
        type: "selectedCaseChanged",
      });
    },
    [model.selectedCaseId, model.session],
  );

  const moveSelection = useCallback(
    (direction: -1 | 1) => {
      const nextCaseId = pickAdjacentCaseId(
        filteredCases,
        model.selectedCaseId,
        direction,
      );

      requestCaseSelection(nextCaseId);
    },
    [filteredCases, model.selectedCaseId, requestCaseSelection],
  );

  const updateDraft = useCallback(
    (patch: { approveCurrent?: boolean; label?: string; note?: string }) => {
      dispatch({
        caseId: model.selectedCaseId,
        patch,
        type: "draftChanged",
      });
    },
    [model.selectedCaseId],
  );

  const applyQuickPick = useCallback(
    (value: string) => {
      updateDraft({
        label: value,
      });
    },
    [updateDraft],
  );

  const markCurrentTypeApproved = useCallback(() => {
    if (!selectedCase) {
      return;
    }

    updateDraft({
      approveCurrent: true,
      label: selectedCase.expectedValue,
    });
  }, [selectedCase, updateDraft]);

  const discardCurrentDraft = useCallback(() => {
    dispatch({
      caseId: model.selectedCaseId,
      type: "discardDraft",
    });
  }, [model.selectedCaseId]);

  const discardAllDrafts = useCallback(() => {
    dispatch({
      type: "discardAllDrafts",
    });
  }, []);

  const saveAllDrafts = useCallback(async () => {
    if (
      !model.session ||
      model.saveState === "saving" ||
      dirtyCaseIds.length === 0
    ) {
      return;
    }

    const dirtyCases = model.session.cases.filter((reviewCase) =>
      dirtyCaseIdSet.has(reviewCase.caseId),
    );
    const invalidCase = dirtyCases.find((reviewCase) => {
      const draft = getDraftForCase(
        model.session,
        model.drafts,
        reviewCase.caseId,
      );
      return draft.label.trim().length === 0;
    });

    if (invalidCase) {
      requestCaseSelection(invalidCase.caseId);
      dispatch({
        message: "Type cannot be empty.",
        type: "saveFailed",
      });
      return;
    }

    dispatch({
      type: "saveStarted",
    });

    let savedCount = 0;
    let workingDigest = model.session.digest;

    try {
      for (const reviewCase of dirtyCases) {
        const draft = getDraftForCase(
          model.session,
          model.drafts,
          reviewCase.caseId,
        );
        const nextLabel = draft.label.trim();
        const nextNote = draft.note.trim();
        const savedDraft = {
          approveCurrent: draft.approveCurrent,
          label: nextLabel,
          note: nextNote,
        };
        const response = await saveClassificationReview(reviewCase.caseId, {
          label: nextLabel,
          loadedDigest: workingDigest,
          note: nextNote.length > 0 ? nextNote : undefined,
        });

        workingDigest = response.digest;
        savedCount += 1;

        dispatch({
          digest: response.digest,
          savedDraft,
          type: "saveCaseSucceeded",
          updatedCase: response.case,
        });
      }

      dispatch({
        savedCount,
        type: "saveFinished",
      });
    } catch (error) {
      if (isApiError(error) && error.code === "manifest_conflict") {
        dispatch({
          message:
            savedCount > 0
              ? `Saved ${savedCount} review${savedCount === 1 ? "" : "s"} before manifest changed on disk. Reload before continuing.`
              : "Manifest changed on disk. Reload before continuing.",
          type: "staleManifest",
        });
        return;
      }

      dispatch({
        message:
          savedCount > 0
            ? `${isApiError(error) ? error.message : "Save failed."} Saved ${savedCount} review${savedCount === 1 ? "" : "s"} before the failure.`
            : isApiError(error)
              ? error.message
              : "Save failed.",
        type: "saveFailed",
      });
    }
  }, [
    dirtyCaseIdSet,
    dirtyCaseIds.length,
    model.drafts,
    model.saveState,
    model.selectedCaseId,
    model.session,
    requestCaseSelection,
  ]);

  useEffect(() => {
    if (initialSession) {
      return;
    }

    void loadSession();
  }, [initialSession, loadSession]);

  useEffect(() => {
    if (
      model.session &&
      filteredCases.length > 0 &&
      !filteredCases.some((item) => item.caseId === model.selectedCaseId)
    ) {
      dispatch({
        caseId: filteredCases[0]?.caseId ?? null,
        type: "selectedCaseChanged",
      });
    }
  }, [filteredCases, model.selectedCaseId, model.session]);

  useEffect(() => {
    if (!model.notice) {
      return;
    }

    const timer = window.setTimeout(() => {
      dispatch({
        type: "clearNotice",
      });
    }, 2600);

    return () => {
      window.clearTimeout(timer);
    };
  }, [model.notice]);

  useEffect(() => {
    if (!hasDirty) {
      return;
    }

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", onBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [hasDirty]);

  const handleGlobalKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const key = event.key.toLowerCase();

    if ((event.ctrlKey || event.metaKey) && key === "s") {
      event.preventDefault();

      if (model.saveState !== "saving") {
        void saveAllDrafts();
      }

      return;
    }

    if (
      model.saveState === "saving" ||
      shouldIgnoreUnmodifiedGlobalShortcut(event)
    ) {
      return;
    }

    const isButtonTarget = isButtonKeyboardTarget(event.target);

    switch (key) {
      case "a":
        if (canMarkCurrentTypeApproved) {
          event.preventDefault();
          markCurrentTypeApproved();
        }
        break;
      case "j":
        event.preventDefault();
        moveSelection(1);
        break;
      case "k":
        event.preventDefault();
        moveSelection(-1);
        break;
      case "escape":
        event.preventDefault();
        discardCurrentDraft();
        break;
      case "enter":
        if (!isButtonTarget) {
          event.preventDefault();
          void saveAllDrafts();
        }
        break;
      default:
        break;
    }
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      handleGlobalKeyDown(event);
    };

    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [handleGlobalKeyDown]);

  return {
    caseIdQuery: model.filters.caseIdQuery,
    canMoveNext,
    canMovePrevious,
    dirtyCaseIds,
    dirtyLabel,
    draftLabel: selectedDraft.label,
    draftNote: selectedDraft.note,
    errorMessage: model.errorMessage,
    fileQuery: model.filters.fileQuery,
    filteredCases,
    hasDirty,
    isSaving: model.saveState === "saving",
    canMarkCurrentTypeApproved,
    labelQuery: model.filters.labelQuery,
    markCurrentTypeApprovedLabel,
    labels: model.session?.labels ?? [],
    notice: model.notice,
    reviewer: model.session?.reviewer ?? "…",
    selectedCase,
    selectedCaseId: model.selectedCaseId,
    sessionCounts: model.session?.counts ?? {},
    sessionState: model.sessionState,
    stale: model.stale,
    status: model.filters.status,
    statuses,
    totalCaseCount: model.session?.cases.length ?? 0,
    applyQuickPick,
    clearFilters: () => dispatch({ type: "clearFilters" }),
    markCurrentTypeApproved,
    discardAllDrafts,
    discardCurrentDraft,
    loadSession,
    moveSelection,
    requestCaseSelection,
    saveAllDrafts,
    setCaseIdQuery: (value: string) =>
      dispatch({ type: "setCaseIdQuery", value }),
    setFileQuery: (value: string) => dispatch({ type: "setFileQuery", value }),
    setLabelQuery: (value: string) =>
      dispatch({ type: "setLabelQuery", value }),
    setStatus: (value: string) => dispatch({ type: "setStatus", value }),
    updateDraftLabel: (value: string) => updateDraft({ label: value }),
    updateDraftNote: (value: string) => updateDraft({ note: value }),
  };
};
