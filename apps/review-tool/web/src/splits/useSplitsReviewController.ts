import {
  startTransition,
  useCallback,
  useDeferredValue,
  useEffect,
  useEffectEvent,
  useMemo,
  useState,
} from "react";

import type {
  ReviewedSplit,
  SplitsReviewCase,
  SplitsReviewSession,
} from "../api/contracts";
import { fetchManifest, saveSplitsReview, type ApiError } from "../api/client";
import {
  hasShortcutModifier,
  shouldIgnoreUnmodifiedGlobalShortcut,
} from "../keyboard";
import {
  reviewModifierShortcutKeys,
  splitReviewShortcutKeys,
} from "../shortcuts";
import {
  canMoveSelectionIntoNextSplit,
  canMoveSelectionIntoPreviousSplit,
  countUntypedSplits,
  findSplitIndexForPage,
  findSplitForPage,
  formatRange,
  hasLegacyTypes,
  isolateSelectionAsSplit,
  mergeWithNextSplit,
  mergeWithPreviousSplit,
  moveSelectionIntoNextSplit,
  moveSelectionIntoPreviousSplit,
  normalizeSelection,
  setTypeOnSelection,
  summarizeSplitTypes,
  validateReviewedSplits,
  type SplitSelection,
} from "@review-tool/task-splits/domain";

type Filters = {
  caseIdQuery: string;
  fileQuery: string;
  labelQuery: string;
  status: string;
};

type SplitDraft = {
  approveAsIs: boolean;
  note: string;
  splits: ReviewedSplit[];
};

type DraftMap = Record<string, SplitDraft>;

type Notice = {
  tone: "error" | "success";
  message: string;
};

const isApiError = (value: unknown): value is ApiError =>
  typeof value === "object" &&
  value !== null &&
  "code" in value &&
  "message" in value &&
  "status" in value;

const cloneSplits = (splits: ReviewedSplit[]): ReviewedSplit[] =>
  splits.map((split) => ({
    finalDocumentTypeId: split.finalDocumentTypeId,
    pageRange: {
      first: split.pageRange.first,
      last: split.pageRange.last,
    },
  }));

const readHumanReviewNote = (reviewCase: SplitsReviewCase): string =>
  reviewCase.humanReview?.note ?? "";

const createDraftFromCase = (reviewCase: SplitsReviewCase): SplitDraft => ({
  approveAsIs: false,
  note: readHumanReviewNote(reviewCase),
  splits: cloneSplits(reviewCase.splits),
});

const areSplitsEqual = (
  left: ReviewedSplit[],
  right: ReviewedSplit[],
): boolean => JSON.stringify(left) === JSON.stringify(right);

const isDraftDirty = (
  reviewCase: SplitsReviewCase,
  draft: SplitDraft,
): boolean => {
  const normalizedNote = draft.note.trim();
  const currentNote = readHumanReviewNote(reviewCase).trim();

  return (
    draft.approveAsIs ||
    normalizedNote !== currentNote ||
    !areSplitsEqual(draft.splits, reviewCase.splits)
  );
};

const getDraftForCase = (
  session: SplitsReviewSession | null,
  drafts: DraftMap,
  caseId: string | null,
): SplitDraft | null => {
  if (!session || !caseId) {
    return null;
  }

  const existing = drafts[caseId];

  if (existing) {
    return existing;
  }

  const reviewCase = session.cases.find(
    (candidate) => candidate.caseId === caseId,
  );
  return reviewCase ? createDraftFromCase(reviewCase) : null;
};

const filterCases = (
  cases: SplitsReviewCase[],
  filters: Filters,
): SplitsReviewCase[] => {
  const caseIdQuery = filters.caseIdQuery.trim().toLowerCase();
  const fileQuery = filters.fileQuery.trim().toLowerCase();
  const labelQuery = filters.labelQuery.trim().toLowerCase();

  return cases.filter((candidate) => {
    if (filters.status !== "all" && candidate.status !== filters.status) {
      return false;
    }

    if (caseIdQuery.length > 0) {
      if (!candidate.caseId.toLowerCase().includes(caseIdQuery)) {
        return false;
      }
    }

    if (fileQuery.length > 0) {
      const haystack =
        `${candidate.title} ${candidate.sourceFileName ?? ""}`.toLowerCase();

      if (!haystack.includes(fileQuery)) {
        return false;
      }
    }

    if (labelQuery.length > 0) {
      const splitTypeText = summarizeSplitTypes(candidate.splits)
        .join(" ")
        .toLowerCase();
      if (!splitTypeText.includes(labelQuery)) {
        return false;
      }
    }

    return true;
  });
};

const pickAdjacentCaseId = (
  cases: SplitsReviewCase[],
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

export const useSplitsReviewController = (
  initialSession: SplitsReviewSession,
) => {
  const [session, setSession] = useState<SplitsReviewSession | null>(
    initialSession,
  );
  const [sessionState, setSessionState] = useState<
    "error" | "loading" | "ready"
  >("ready");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving">("idle");
  const [stale, setStale] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [drafts, setDrafts] = useState<DraftMap>({});
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(
    initialSession.cases[0]?.caseId ?? null,
  );
  const [filters, setFilters] = useState<Filters>({
    caseIdQuery: "",
    fileQuery: "",
    labelQuery: "",
    status: "all",
  });
  const [focusedPage, setFocusedPage] = useState(1);
  const [selectionAnchor, setSelectionAnchor] = useState(1);
  const [selection, setSelection] = useState<SplitSelection>({
    first: 1,
    last: 1,
  });
  const [splitTypePickerOpen, setSplitTypePickerOpen] = useState(false);
  const [shortcutsHelpOpen, setShortcutsHelpOpen] = useState(false);
  const [shortcutConfirmation, setShortcutConfirmation] = useState<
    null | "reset-current" | "save-all"
  >(null);
  const deferredFilters = useDeferredValue(filters);

  const casesWithDrafts = useMemo(
    () =>
      (session?.cases ?? []).map((reviewCase) => {
        const draft = drafts[reviewCase.caseId];

        if (!draft) {
          return reviewCase;
        }

        return {
          ...reviewCase,
          splitCount: draft.splits.length,
          splits: draft.splits,
          untypedSplitCount: countUntypedSplits(draft.splits),
        };
      }),
    [drafts, session?.cases],
  );

  const filteredCases = useMemo(
    () => filterCases(casesWithDrafts, deferredFilters),
    [casesWithDrafts, deferredFilters],
  );

  useEffect(() => {
    if (
      session &&
      filteredCases.length > 0 &&
      !filteredCases.some((candidate) => candidate.caseId === selectedCaseId)
    ) {
      setSelectedCaseId(filteredCases[0]?.caseId ?? null);
    }
  }, [filteredCases, selectedCaseId, session]);

  const selectedCase = useMemo(
    () =>
      casesWithDrafts.find(
        (candidate) => candidate.caseId === selectedCaseId,
      ) ?? null,
    [casesWithDrafts, selectedCaseId],
  );
  const savedSelectedCase = useMemo(
    () =>
      session?.cases.find((candidate) => candidate.caseId === selectedCaseId) ??
      null,
    [selectedCaseId, session?.cases],
  );

  useEffect(() => {
    const page = selectedCase
      ? Math.min(Math.max(focusedPage, 1), selectedCase.pageCount)
      : 1;
    setFocusedPage(page);
    setSelectionAnchor(page);
    setSelection({ first: page, last: page });
  }, [selectedCaseId]);

  const selectedDraft = useMemo(
    () => getDraftForCase(session, drafts, selectedCaseId),
    [drafts, selectedCaseId, session],
  );

  const draftSplits = selectedDraft?.splits ?? selectedCase?.splits ?? [];
  const draftNote =
    selectedDraft?.note ?? selectedCase?.humanReview?.note ?? "";
  const isSelectedCaseDirty = Boolean(
    savedSelectedCase &&
      selectedDraft &&
      isDraftDirty(savedSelectedCase, selectedDraft),
  );

  const currentSplitIndex = selectedCase
    ? findSplitIndexForPage(draftSplits, focusedPage)
    : -1;
  const currentSplit =
    currentSplitIndex >= 0 ? (draftSplits[currentSplitIndex] ?? null) : null;
  const selectionNormalized = normalizeSelection(selection);

  useEffect(() => {
    if (!currentSplit && splitTypePickerOpen) {
      setSplitTypePickerOpen(false);
    }
  }, [currentSplit, splitTypePickerOpen]);
  const selectionStartSplitIndex = findSplitIndexForPage(
    draftSplits,
    selectionNormalized.first,
  );
  const selectionEndSplitIndex = findSplitIndexForPage(
    draftSplits,
    selectionNormalized.last,
  );
  const selectionWithinSingleSplit =
    selectionStartSplitIndex >= 0 &&
    selectionStartSplitIndex === selectionEndSplitIndex;

  const validationResult = selectedCase
    ? validateReviewedSplits({
        allowedLabels: session?.labels ?? [],
        pageCount: selectedCase.pageCount,
        splits: draftSplits,
      })
    : null;

  const invalidReason =
    validationResult && !validationResult.ok
      ? validationResult.error.message
      : null;
  const hasLegacyValues = selectedCase
    ? hasLegacyTypes(draftSplits, session?.labels ?? [])
    : false;

  const dirtyCaseIds = useMemo(
    () =>
      (session?.cases ?? [])
        .filter((reviewCase) => {
          const draft = drafts[reviewCase.caseId];
          return draft ? isDraftDirty(reviewCase, draft) : false;
        })
        .map((reviewCase) => reviewCase.caseId),
    [drafts, session?.cases],
  );
  const hasDirty = dirtyCaseIds.length > 0;
  const dirtyLabel =
    dirtyCaseIds.length === 0
      ? "Saved"
      : `${dirtyCaseIds.length} unsaved change${dirtyCaseIds.length === 1 ? "" : "s"}`;

  const canApproveCurrentCase = Boolean(
    selectedCase && validationResult?.ok && !hasLegacyValues,
  );
  const approveCurrentCaseLabel = isSelectedCaseDirty
    ? "Approve changes"
    : "Approve as-is";
  const statuses = useMemo(
    () =>
      Array.from(
        new Set((session?.cases ?? []).map((item) => item.status)),
      ).sort(),
    [session?.cases],
  );
  const canMovePrevious =
    pickAdjacentCaseId(filteredCases, selectedCaseId, -1) !== selectedCaseId;
  const canMoveNext =
    pickAdjacentCaseId(filteredCases, selectedCaseId, 1) !== selectedCaseId;
  const canMergePrevious = currentSplitIndex > 0;
  const canMergeNext =
    currentSplitIndex >= 0 && currentSplitIndex < draftSplits.length - 1;

  const updateDraft = useCallback(
    (
      mutate: (draft: SplitDraft, reviewCase: SplitsReviewCase) => SplitDraft,
    ) => {
      if (!savedSelectedCase || saveState === "saving") {
        return;
      }

      setDrafts((currentDrafts) => {
        const nextDraft = mutate(
          currentDrafts[savedSelectedCase.caseId] ??
            createDraftFromCase(savedSelectedCase),
          savedSelectedCase,
        );

        if (!isDraftDirty(savedSelectedCase, nextDraft)) {
          const { [savedSelectedCase.caseId]: _removed, ...rest } =
            currentDrafts;
          return rest;
        }

        return {
          ...currentDrafts,
          [savedSelectedCase.caseId]: nextDraft,
        };
      });
    },
    [saveState, savedSelectedCase],
  );

  const loadSession = useCallback(async () => {
    setSessionState("loading");
    setErrorMessage(null);

    try {
      const nextSession = await fetchManifest();

      if (nextSession.taskId !== "splits") {
        throw new Error("Loaded a non-splits session in the splits reviewer.");
      }

      startTransition(() => {
        setDrafts({});
        setSession(nextSession);
        setSelectedCaseId(nextSession.cases[0]?.caseId ?? null);
        setSessionState("ready");
        setStale(false);
      });
    } catch (error) {
      setErrorMessage(
        isApiError(error) ? error.message : "Failed to load manifest.",
      );
      setSessionState("error");
    }
  }, []);

  const requestCaseSelection = useCallback(
    (caseId: string | null) => {
      if (!session || !caseId || selectedCaseId === caseId) {
        return;
      }

      const nextCase = session.cases.find(
        (candidate) => candidate.caseId === caseId,
      );

      if (!nextCase) {
        return;
      }

      setSelectedCaseId(nextCase.caseId);
      setFocusedPage(1);
      setSelectionAnchor(1);
      setSelection({ first: 1, last: 1 });
    },
    [selectedCaseId, session],
  );

  const moveCaseSelection = useCallback(
    (direction: -1 | 1) => {
      requestCaseSelection(
        pickAdjacentCaseId(filteredCases, selectedCaseId, direction),
      );
    },
    [filteredCases, requestCaseSelection, selectedCaseId],
  );

  const discardCurrentDraft = useCallback(() => {
    if (!selectedCaseId) {
      return;
    }

    setDrafts((currentDrafts) => {
      const { [selectedCaseId]: _removed, ...rest } = currentDrafts;
      return rest;
    });
  }, [selectedCaseId]);

  const discardAllDrafts = useCallback(() => {
    setDrafts({});
  }, []);

  const markApproved = useCallback(() => {
    if (!savedSelectedCase) {
      return;
    }

    updateDraft((draft) => ({
      ...draft,
      approveAsIs: true,
    }));
  }, [savedSelectedCase, updateDraft]);

  const setPageSelection = useCallback(
    (pageNumber: number, extend: boolean) => {
      if (!selectedCase) {
        return;
      }

      const clampedPage = Math.max(
        1,
        Math.min(pageNumber, selectedCase.pageCount),
      );
      setFocusedPage(clampedPage);

      if (extend) {
        setSelection({ first: selectionAnchor, last: clampedPage });
        return;
      }

      setSelectionAnchor(clampedPage);
      setSelection({ first: clampedPage, last: clampedPage });
    },
    [selectedCase, selectionAnchor],
  );

  const beginDragPage = useCallback(
    (pageNumber: number) => {
      const normalized = normalizeSelection(selection);

      if (pageNumber >= normalized.first && pageNumber <= normalized.last) {
        setFocusedPage(pageNumber);
        return;
      }

      setPageSelection(pageNumber, false);
    },
    [selection, setPageSelection],
  );

  const selectWholeSplit = useCallback(
    (splitIndex: number) => {
      const split = draftSplits[splitIndex];

      if (!split) {
        return;
      }

      setFocusedPage(split.pageRange.first);
      setSelectionAnchor(split.pageRange.first);
      setSelection({
        first: split.pageRange.first,
        last: split.pageRange.last,
      });
    },
    [draftSplits],
  );

  const createSplitFromSelection = useCallback(() => {
    if (!selectedCase) {
      return;
    }

    const sourceSplit = findSplitForPage(
      draftSplits,
      selectionNormalized.first,
    );
    const inheritedType = selectionWithinSingleSplit
      ? (sourceSplit?.finalDocumentTypeId ?? null)
      : null;

    updateDraft((draft) => ({
      ...draft,
      approveAsIs: false,
      splits: isolateSelectionAsSplit(
        draft.splits,
        selectionNormalized,
        inheritedType,
      ),
    }));
  }, [
    draftSplits,
    selectedCase,
    selectionNormalized,
    selectionWithinSingleSplit,
    updateDraft,
  ]);

  const setTypeForFocusedSplit = useCallback(
    (value: string | null) => {
      if (!currentSplit) {
        return;
      }

      updateDraft((draft) => ({
        ...draft,
        approveAsIs: false,
        splits: setTypeOnSelection(draft.splits, currentSplit.pageRange, value),
      }));
    },
    [currentSplit, updateDraft],
  );

  const mergePrevious = useCallback(() => {
    if (currentSplitIndex < 0) {
      return;
    }

    updateDraft((draft) => {
      const merged = mergeWithPreviousSplit(draft.splits, currentSplitIndex);
      return merged.ok
        ? {
            ...draft,
            approveAsIs: false,
            splits: merged.value,
          }
        : draft;
    });
  }, [currentSplitIndex, updateDraft]);

  const mergeNext = useCallback(() => {
    if (currentSplitIndex < 0) {
      return;
    }

    updateDraft((draft) => {
      const merged = mergeWithNextSplit(draft.splits, currentSplitIndex);
      return merged.ok
        ? {
            ...draft,
            approveAsIs: false,
            splits: merged.value,
          }
        : draft;
    });
  }, [currentSplitIndex, updateDraft]);

  const dropSelectionIntoPreviousSplit = useCallback(() => {
    updateDraft((draft) => {
      const moved = moveSelectionIntoPreviousSplit(
        draft.splits,
        selectionNormalized,
      );
      return moved.ok
        ? {
            ...draft,
            approveAsIs: false,
            splits: moved.value,
          }
        : draft;
    });
  }, [selectionNormalized, updateDraft]);

  const dropSelectionIntoNextSplit = useCallback(() => {
    updateDraft((draft) => {
      const moved = moveSelectionIntoNextSplit(
        draft.splits,
        selectionNormalized,
      );
      return moved.ok
        ? {
            ...draft,
            approveAsIs: false,
            splits: moved.value,
          }
        : draft;
    });
  }, [selectionNormalized, updateDraft]);

  const updateDraftNote = useCallback(
    (value: string) => {
      updateDraft((draft) => ({
        ...draft,
        note: value,
      }));
    },
    [updateDraft],
  );

  const saveAllDrafts = useCallback(async () => {
    if (!session || saveState === "saving" || dirtyCaseIds.length === 0) {
      return;
    }

    setSaveState("saving");
    let workingSession = session;
    let savedCount = 0;

    try {
      for (const caseId of dirtyCaseIds) {
        const reviewCase = workingSession.cases.find(
          (candidate) => candidate.caseId === caseId,
        );
        const draft = drafts[caseId];

        if (!reviewCase || !draft) {
          continue;
        }

        const validation = validateReviewedSplits({
          allowedLabels: workingSession.labels,
          pageCount: reviewCase.pageCount,
          splits: draft.splits,
        });

        if (!validation.ok) {
          requestCaseSelection(caseId);
          setNotice({
            message: validation.error.message,
            tone: "error",
          });
          setSaveState("idle");
          return;
        }

        const response = await saveSplitsReview(caseId, {
          loadedDigest: workingSession.digest,
          note: draft.note.trim().length > 0 ? draft.note.trim() : undefined,
          splits: draft.splits,
        });

        savedCount += 1;
        workingSession = {
          ...workingSession,
          cases: workingSession.cases.map((candidate) =>
            candidate.caseId === caseId
              ? (response.case as SplitsReviewCase)
              : candidate,
          ),
          counts: workingSession.cases.reduce<Record<string, number>>(
            (counts, candidate) => {
              const nextStatus =
                candidate.caseId === caseId
                  ? (response.case as SplitsReviewCase).status
                  : candidate.status;
              counts[nextStatus] = (counts[nextStatus] ?? 0) + 1;
              return counts;
            },
            {},
          ),
          digest: response.digest,
        };

        setSession(workingSession);
        setDrafts((currentDrafts) => {
          const { [caseId]: _removed, ...rest } = currentDrafts;
          return rest;
        });
      }

      setNotice({
        message: `${savedCount} review${savedCount === 1 ? "" : "s"} saved.`,
        tone: "success",
      });
      setStale(false);
    } catch (error) {
      if (isApiError(error) && error.code === "manifest_conflict") {
        setNotice({
          message:
            savedCount > 0
              ? `Saved ${savedCount} review${savedCount === 1 ? "" : "s"} before manifest changed on disk. Reload before continuing.`
              : "Manifest changed on disk. Reload before continuing.",
          tone: "error",
        });
        setStale(true);
      } else {
        setNotice({
          message:
            savedCount > 0
              ? `${isApiError(error) ? error.message : "Save failed."} Saved ${savedCount} review${savedCount === 1 ? "" : "s"} before the failure.`
              : isApiError(error)
                ? error.message
                : "Save failed.",
          tone: "error",
        });
      }
    } finally {
      setSaveState("idle");
    }
  }, [dirtyCaseIds, drafts, requestCaseSelection, saveState, session]);

  const confirmShortcutAction = useCallback(() => {
    if (shortcutConfirmation === "save-all") {
      setShortcutConfirmation(null);
      void saveAllDrafts();
      return;
    }

    if (shortcutConfirmation === "reset-current") {
      setShortcutConfirmation(null);
      discardCurrentDraft();
    }
  }, [discardCurrentDraft, saveAllDrafts, shortcutConfirmation]);

  useEffect(() => {
    if (!notice) {
      return;
    }

    const timer = window.setTimeout(() => {
      setNotice(null);
    }, 2600);

    return () => {
      window.clearTimeout(timer);
    };
  }, [notice]);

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
    const key = event.key;
    const normalizedKey = key.toLowerCase();

    if (
      (event.ctrlKey || event.metaKey) &&
      normalizedKey === reviewModifierShortcutKeys.save
    ) {
      event.preventDefault();
      if (saveState !== "saving") {
        void saveAllDrafts();
      }
      return;
    }

    if (splitTypePickerOpen) {
      if (normalizedKey === splitReviewShortcutKeys.resetCurrentDraft) {
        event.preventDefault();
        setSplitTypePickerOpen(false);
      }
      return;
    }

    if (shouldIgnoreUnmodifiedGlobalShortcut(event)) {
      return;
    }

    if (shortcutConfirmation) {
      if (normalizedKey === splitReviewShortcutKeys.resetCurrentDraft) {
        event.preventDefault();
        setShortcutConfirmation(null);
      }
      return;
    }

    if (shortcutsHelpOpen) {
      if (
        normalizedKey === splitReviewShortcutKeys.resetCurrentDraft ||
        key === splitReviewShortcutKeys.showShortcutHelp
      ) {
        event.preventDefault();
        setShortcutsHelpOpen(false);
      }
      return;
    }

    if (key === splitReviewShortcutKeys.showShortcutHelp) {
      event.preventDefault();
      setShortcutsHelpOpen(true);
      return;
    }

    if (saveState === "saving") {
      return;
    }

    switch (normalizedKey) {
      case splitReviewShortcutKeys.nextCase:
        event.preventDefault();
        moveCaseSelection(1);
        break;
      case splitReviewShortcutKeys.previousCase:
        event.preventDefault();
        moveCaseSelection(-1);
        break;
      case splitReviewShortcutKeys.approveCurrentCase:
        if (canApproveCurrentCase) {
          event.preventDefault();
          markApproved();
        }
        break;
      case splitReviewShortcutKeys.splitSelection:
        event.preventDefault();
        createSplitFromSelection();
        break;
      case splitReviewShortcutKeys.focusSplitTypeField:
        if (currentSplit) {
          event.preventDefault();
          setSplitTypePickerOpen(true);
        }
        break;
      case splitReviewShortcutKeys.clearFocusedSplitType:
        if (currentSplit) {
          event.preventDefault();
          setTypeForFocusedSplit(null);
        }
        break;
      case splitReviewShortcutKeys.mergePreviousSplit:
        if (canMergePrevious) {
          event.preventDefault();
          mergePrevious();
        }
        break;
      case splitReviewShortcutKeys.mergeNextSplit:
        if (canMergeNext) {
          event.preventDefault();
          mergeNext();
        }
        break;
      case splitReviewShortcutKeys.movePageFocusPrevious:
        event.preventDefault();
        setPageSelection(focusedPage - 1, event.shiftKey);
        break;
      case splitReviewShortcutKeys.movePageFocusNext:
        event.preventDefault();
        setPageSelection(focusedPage + 1, event.shiftKey);
        break;
      case splitReviewShortcutKeys.resetCurrentDraft:
        if (isSelectedCaseDirty) {
          event.preventDefault();
          setShortcutsHelpOpen(false);
          setShortcutConfirmation("reset-current");
        }
        break;
      case splitReviewShortcutKeys.saveAllDraftsWithConfirmation:
        if (!hasShortcutModifier(event) && hasDirty) {
          event.preventDefault();
          setShortcutsHelpOpen(false);
          setShortcutConfirmation("save-all");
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
    approveCurrentCaseLabel,
    canApproveCurrentCase,
    canCreateSplitFromSelection: Boolean(selectedCase),
    canDropIntoNextSplit: canMoveSelectionIntoNextSplit(
      draftSplits,
      selectionNormalized,
    ),
    canDropIntoPreviousSplit: canMoveSelectionIntoPreviousSplit(
      draftSplits,
      selectionNormalized,
    ),
    canMergeNext,
    canMergePrevious,
    canMoveNext,
    canMovePrevious,
    caseIdQuery: filters.caseIdQuery,
    currentSplit,
    dirtyCaseIds,
    dirtyLabel,
    draftNote,
    draftSplits,
    errorMessage,
    fileQuery: filters.fileQuery,
    filteredCases,
    focusedPage,
    hasDirty,
    hasLegacyValues,
    invalidReason,
    isSelectedCaseDirty,
    isSaving: saveState === "saving",
    labelQuery: filters.labelQuery,
    labels: session?.labels ?? [],
    notice,
    pageSelectionLabel: formatRange(selectionNormalized),
    reviewer: session?.reviewer ?? "…",
    shortcutConfirmation,
    shortcutsHelpOpen,
    splitTypePickerOpen,
    selectedCase,
    selectedCaseId,
    selection: selectionNormalized,
    splitCount: draftSplits.length,
    sessionCounts: session?.counts ?? {},
    sessionState,
    stale,
    status: filters.status,
    statuses,
    totalCaseCount: session?.cases.length ?? 0,
    updateDraftNote,
    beginDragPage,
    clearFilters: () =>
      setFilters({
        caseIdQuery: "",
        fileQuery: "",
        labelQuery: "",
        status: "all",
      }),
    createSplitFromSelection,
    discardAllDrafts,
    discardCurrentDraft,
    cancelShortcutConfirmation: () => setShortcutConfirmation(null),
    closeSplitTypePicker: () => setSplitTypePickerOpen(false),
    dropSelectionIntoNextSplit,
    dropSelectionIntoPreviousSplit,
    loadSession,
    markApproved,
    closeShortcutsHelp: () => setShortcutsHelpOpen(false),
    confirmShortcutAction,
    mergeNext,
    mergePrevious,
    moveCaseSelection,
    openShortcutsHelp: () => setShortcutsHelpOpen(true),
    openSplitTypePicker: () => {
      if (currentSplit) {
        setSplitTypePickerOpen(true);
      }
    },
    requestCaseSelection,
    saveAllDrafts,
    selectPage: setPageSelection,
    selectWholeSplit,
    setCaseIdQuery: (value: string) =>
      setFilters((current) => ({ ...current, caseIdQuery: value })),
    setFileQuery: (value: string) =>
      setFilters((current) => ({ ...current, fileQuery: value })),
    setFocusedPage: (page: number) => setPageSelection(page, false),
    setLabelQuery: (value: string) =>
      setFilters((current) => ({ ...current, labelQuery: value })),
    setStatus: (value: string) =>
      setFilters((current) => ({ ...current, status: value })),
    setTypeForFocusedSplit,
    untypedSplitCount: countUntypedSplits(draftSplits),
  };
};
