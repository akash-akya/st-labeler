import type { PageRange, ReviewedSplit } from "@review-tool/review-contracts";

export type SplitDomainErrorCode =
  | "invalid_action"
  | "invalid_label"
  | "invalid_manifest"
  | "invalid_request";

export type SplitDomainResult<Value> =
  | {
      ok: true;
      value: Value;
    }
  | {
      ok: false;
      error: {
        code: SplitDomainErrorCode;
        details?: Record<string, unknown>;
        message: string;
      };
    };

const ok = <Value>(value: Value): SplitDomainResult<Value> => ({
  ok: true,
  value,
});

const err = (
  code: SplitDomainErrorCode,
  message: string,
  details?: Record<string, unknown>,
): SplitDomainResult<never> => ({
  ok: false,
  error: {
    code,
    details,
    message,
  },
});

export type SplitSelection = PageRange;

const isInteger = (value: number): boolean =>
  Number.isInteger(value) && Number.isFinite(value);

const normalizeType = (value: string | null): string | null => {
  if (value === null) {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const cloneSplit = (split: ReviewedSplit): ReviewedSplit => ({
  finalDocumentTypeId: split.finalDocumentTypeId,
  pageRange: {
    first: split.pageRange.first,
    last: split.pageRange.last,
  },
});

const buildSplit = (
  first: number,
  last: number,
  finalDocumentTypeId: string | null,
): ReviewedSplit => ({
  finalDocumentTypeId: normalizeType(finalDocumentTypeId),
  pageRange: {
    first,
    last,
  },
});

export const normalizeSelection = (
  selection: SplitSelection,
): SplitSelection => ({
  first: Math.min(selection.first, selection.last),
  last: Math.max(selection.first, selection.last),
});

export const formatRange = ({ first, last }: PageRange): string =>
  first === last ? `Page ${first}` : `Pages ${first}–${last}`;

export const countUntypedSplits = (splits: ReviewedSplit[]): number =>
  splits.filter((split) => split.finalDocumentTypeId === null).length;

export const findSplitIndexForPage = (
  splits: ReviewedSplit[],
  pageNumber: number,
): number =>
  splits.findIndex(
    (split) =>
      pageNumber >= split.pageRange.first && pageNumber <= split.pageRange.last,
  );

export const findSplitForPage = (
  splits: ReviewedSplit[],
  pageNumber: number,
): ReviewedSplit | null => {
  const index = findSplitIndexForPage(splits, pageNumber);
  return index >= 0 ? (splits[index] ?? null) : null;
};

export const hasLegacyTypes = (
  splits: ReviewedSplit[],
  allowedLabels: string[],
): boolean => {
  const allowed = new Set(allowedLabels);
  return splits.some(
    (split) =>
      split.finalDocumentTypeId !== null &&
      !allowed.has(split.finalDocumentTypeId),
  );
};

export const validateReviewedSplits = ({
  allowedLabels,
  pageCount,
  splits,
}: {
  allowedLabels: string[];
  pageCount: number;
  splits: ReviewedSplit[];
}): SplitDomainResult<ReviewedSplit[]> => {
  if (!isInteger(pageCount) || pageCount < 1) {
    return err("invalid_manifest", "Page count must be a positive integer.", {
      pageCount,
    });
  }

  if (splits.length === 0) {
    return err("invalid_request", "At least one split is required.");
  }

  const allowed = new Set(allowedLabels);
  let expectedFirstPage = 1;

  for (const [index, split] of splits.entries()) {
    const first = split.pageRange.first;
    const last = split.pageRange.last;
    const finalDocumentTypeId = normalizeType(split.finalDocumentTypeId);

    if (!isInteger(first) || !isInteger(last)) {
      return err("invalid_request", "Split page bounds must be integers.", {
        index,
      });
    }

    if (first < 1 || last < first || last > pageCount) {
      return err("invalid_request", "Split page bounds are out of range.", {
        first,
        index,
        last,
        pageCount,
      });
    }

    if (first !== expectedFirstPage) {
      return err(
        "invalid_request",
        "Splits must cover all pages in order with no gaps or overlaps.",
        {
          expectedFirstPage,
          first,
          index,
        },
      );
    }

    if (finalDocumentTypeId !== null && !allowed.has(finalDocumentTypeId)) {
      return err("invalid_label", "Split type is not allowed.", {
        index,
        type: finalDocumentTypeId,
      });
    }

    expectedFirstPage = last + 1;
  }

  if (expectedFirstPage !== pageCount + 1) {
    return err(
      "invalid_request",
      "Splits must cover all pages in order with no gaps or overlaps.",
      {
        expectedFirstPage,
        pageCount,
      },
    );
  }

  return ok(
    splits.map((split) =>
      buildSplit(
        split.pageRange.first,
        split.pageRange.last,
        split.finalDocumentTypeId,
      ),
    ),
  );
};

export const isolateSelectionAsSplit = (
  splits: ReviewedSplit[],
  selection: SplitSelection,
  type: string | null,
): ReviewedSplit[] => {
  const normalizedSelection = normalizeSelection(selection);
  const next: ReviewedSplit[] = [];
  let inserted = false;

  for (const split of splits) {
    if (
      split.pageRange.last < normalizedSelection.first ||
      split.pageRange.first > normalizedSelection.last
    ) {
      next.push(cloneSplit(split));
      continue;
    }

    if (split.pageRange.first < normalizedSelection.first) {
      next.push(
        buildSplit(
          split.pageRange.first,
          normalizedSelection.first - 1,
          split.finalDocumentTypeId,
        ),
      );
    }

    if (!inserted) {
      next.push(
        buildSplit(normalizedSelection.first, normalizedSelection.last, type),
      );
      inserted = true;
    }

    if (split.pageRange.last > normalizedSelection.last) {
      next.push(
        buildSplit(
          normalizedSelection.last + 1,
          split.pageRange.last,
          split.finalDocumentTypeId,
        ),
      );
    }
  }

  return next;
};

export const setTypeOnSelection = (
  splits: ReviewedSplit[],
  selection: SplitSelection,
  type: string | null,
): ReviewedSplit[] => isolateSelectionAsSplit(splits, selection, type);

const pageBeforeSelection = (
  splits: ReviewedSplit[],
  selection: SplitSelection,
): ReviewedSplit | null =>
  selection.first <= 1 ? null : findSplitForPage(splits, selection.first - 1);

const pageAfterSelection = (
  splits: ReviewedSplit[],
  selection: SplitSelection,
): ReviewedSplit | null => findSplitForPage(splits, selection.last + 1);

export const canMoveSelectionIntoPreviousSplit = (
  splits: ReviewedSplit[],
  selection: SplitSelection,
): boolean => {
  const normalizedSelection = normalizeSelection(selection);
  const previous = pageBeforeSelection(splits, normalizedSelection);
  return previous?.pageRange.last === normalizedSelection.first - 1;
};

export const canMoveSelectionIntoNextSplit = (
  splits: ReviewedSplit[],
  selection: SplitSelection,
): boolean => {
  const normalizedSelection = normalizeSelection(selection);
  const next = pageAfterSelection(splits, normalizedSelection);
  return next?.pageRange.first === normalizedSelection.last + 1;
};

export const moveSelectionIntoPreviousSplit = (
  splits: ReviewedSplit[],
  selection: SplitSelection,
): SplitDomainResult<ReviewedSplit[]> => {
  const normalizedSelection = normalizeSelection(selection);
  const previous = pageBeforeSelection(splits, normalizedSelection);

  if (!previous || previous.pageRange.last !== normalizedSelection.first - 1) {
    return err(
      "invalid_action",
      "Selection must start at a split boundary to move into the previous split.",
    );
  }

  const next: ReviewedSplit[] = [];
  const combinedFirst = previous.pageRange.first;
  const combinedLast = normalizedSelection.last;
  let inserted = false;

  for (const split of splits) {
    if (
      split.pageRange.last < combinedFirst ||
      split.pageRange.first > combinedLast
    ) {
      next.push(cloneSplit(split));
      continue;
    }

    if (split.pageRange.first < combinedFirst) {
      next.push(
        buildSplit(
          split.pageRange.first,
          combinedFirst - 1,
          split.finalDocumentTypeId,
        ),
      );
    }

    if (!inserted) {
      next.push(
        buildSplit(combinedFirst, combinedLast, previous.finalDocumentTypeId),
      );
      inserted = true;
    }

    if (split.pageRange.last > combinedLast) {
      next.push(
        buildSplit(
          combinedLast + 1,
          split.pageRange.last,
          split.finalDocumentTypeId,
        ),
      );
    }
  }

  return ok(next);
};

export const moveSelectionIntoNextSplit = (
  splits: ReviewedSplit[],
  selection: SplitSelection,
): SplitDomainResult<ReviewedSplit[]> => {
  const normalizedSelection = normalizeSelection(selection);
  const nextSplit = pageAfterSelection(splits, normalizedSelection);

  if (
    !nextSplit ||
    nextSplit.pageRange.first !== normalizedSelection.last + 1
  ) {
    return err(
      "invalid_action",
      "Selection must end at a split boundary to move into the next split.",
    );
  }

  const next: ReviewedSplit[] = [];
  const combinedFirst = normalizedSelection.first;
  const combinedLast = nextSplit.pageRange.last;
  let inserted = false;

  for (const split of splits) {
    if (
      split.pageRange.last < combinedFirst ||
      split.pageRange.first > combinedLast
    ) {
      next.push(cloneSplit(split));
      continue;
    }

    if (split.pageRange.first < combinedFirst) {
      next.push(
        buildSplit(
          split.pageRange.first,
          combinedFirst - 1,
          split.finalDocumentTypeId,
        ),
      );
    }

    if (!inserted) {
      next.push(
        buildSplit(combinedFirst, combinedLast, nextSplit.finalDocumentTypeId),
      );
      inserted = true;
    }

    if (split.pageRange.last > combinedLast) {
      next.push(
        buildSplit(
          combinedLast + 1,
          split.pageRange.last,
          split.finalDocumentTypeId,
        ),
      );
    }
  }

  return ok(next);
};

export const mergeWithPreviousSplit = (
  splits: ReviewedSplit[],
  splitIndex: number,
): SplitDomainResult<ReviewedSplit[]> => {
  if (splitIndex <= 0 || splitIndex >= splits.length) {
    return err("invalid_action", "Previous split is not available.");
  }

  const previous = splits[splitIndex - 1];
  const current = splits[splitIndex];

  if (!previous || !current) {
    return err("invalid_action", "Split was not found.");
  }

  return ok(
    splits.flatMap((split, index) => {
      if (index === splitIndex - 1) {
        return [
          buildSplit(
            previous.pageRange.first,
            current.pageRange.last,
            previous.finalDocumentTypeId,
          ),
        ];
      }

      if (index === splitIndex) {
        return [];
      }

      return [cloneSplit(split)];
    }),
  );
};

export const mergeWithNextSplit = (
  splits: ReviewedSplit[],
  splitIndex: number,
): SplitDomainResult<ReviewedSplit[]> => {
  if (splitIndex < 0 || splitIndex >= splits.length - 1) {
    return err("invalid_action", "Next split is not available.");
  }

  return mergeWithPreviousSplit(splits, splitIndex + 1);
};

export const summarizeSplitTypes = (splits: ReviewedSplit[]): string[] =>
  Array.from(
    new Set(
      splits
        .map((split) => split.finalDocumentTypeId)
        .filter((value): value is string => value !== null),
    ),
  ).sort((left, right) => left.localeCompare(right));
