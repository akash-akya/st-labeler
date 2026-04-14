import { useEffect, useId, useMemo, useRef, useState } from "react";

import type { ReviewedSplit } from "../api/contracts";
import styles from "../styles/ui.module.css";

type SplitTypePickerDialogProps = {
  currentSplit: ReviewedSplit | null;
  isOpen: boolean;
  labels: string[];
  onClose: () => void;
  onSelectType: (value: string | null) => void;
};

type TypeOption = {
  description: string | null;
  id: string;
  label: string;
  value: string | null;
};

const normalizeSearch = (value: string): string => value.trim().toLowerCase();

const buildOptions = (
  labels: string[],
  currentType: string | null,
): TypeOption[] => {
  const options: TypeOption[] = [
    {
      description: "Clear the split type",
      id: "untyped",
      label: "Untyped",
      value: null,
    },
  ];

  if (currentType && !labels.includes(currentType)) {
    options.push({
      description: "Current value · not in the allowed taxonomy",
      id: `legacy-${currentType}`,
      label: currentType,
      value: currentType,
    });
  }

  options.push(
    ...labels.map((label) => ({
      description: null,
      id: `label-${label}`,
      label,
      value: label,
    })),
  );

  return options;
};

const sameTypeValue = (left: string | null, right: string | null): boolean =>
  left === right;

const formatSplitLabel = (split: ReviewedSplit): string =>
  split.pageRange.first === split.pageRange.last
    ? `p${split.pageRange.first}`
    : `p${split.pageRange.first}-${split.pageRange.last}`;

export const SplitTypePickerDialog = ({
  currentSplit,
  isOpen,
  labels,
  onClose,
  onSelectType,
}: SplitTypePickerDialogProps) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const optionRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const titleId = useId();
  const listboxId = useId();

  const currentType = currentSplit?.finalDocumentTypeId ?? null;
  const splitLabel = currentSplit ? formatSplitLabel(currentSplit) : null;
  const options = useMemo(
    () => buildOptions(labels, currentType),
    [currentType, labels],
  );
  const filteredOptions = useMemo(() => {
    const query = normalizeSearch(searchQuery);

    if (query.length === 0) {
      return options;
    }

    return options.filter((option) => {
      const haystack = `${option.label} ${option.description ?? ""}`;
      return normalizeSearch(haystack).includes(query);
    });
  }, [options, searchQuery]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    setSearchQuery("");
    setSelectedType(currentType);
  }, [currentType, isOpen]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    searchInputRef.current?.focus();
    searchInputRef.current?.select();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || filteredOptions.length === 0) {
      return;
    }

    if (
      filteredOptions.some((option) =>
        sameTypeValue(option.value, selectedType),
      )
    ) {
      return;
    }

    setSelectedType(filteredOptions[0]?.value ?? null);
  }, [filteredOptions, isOpen, selectedType]);

  const selectedOption =
    filteredOptions.find((option) =>
      sameTypeValue(option.value, selectedType),
    ) ??
    filteredOptions[0] ??
    null;

  useEffect(() => {
    if (!isOpen || !selectedOption) {
      return;
    }

    optionRefs.current[selectedOption.id]?.scrollIntoView?.({
      block: "nearest",
    });
  }, [isOpen, selectedOption]);

  const moveSelection = (direction: -1 | 1) => {
    if (filteredOptions.length === 0) {
      return;
    }

    const currentIndex = filteredOptions.findIndex((option) =>
      sameTypeValue(option.value, selectedType),
    );
    const startIndex = currentIndex >= 0 ? currentIndex : 0;
    const nextIndex =
      (startIndex + direction + filteredOptions.length) %
      filteredOptions.length;

    setSelectedType(filteredOptions[nextIndex]?.value ?? null);
  };

  const commitSelection = () => {
    if (!selectedOption) {
      return;
    }

    onSelectType(selectedOption.value);
    onClose();
  };

  if (!isOpen || !currentSplit || !splitLabel) {
    return null;
  }

  return (
    <div className={styles.modalBackdrop} onClick={onClose}>
      <div
        className={`${styles.modalDialog} ${styles.typePickerDialog}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.modalHeader}>
          <div className={styles.modalTitleGroup}>
            <div>
              <h2 id={titleId}>Select split type</h2>
              <p>
                Focused split {splitLabel}. Search labels, press <kbd>Tab</kbd>{" "}
                to move, and <kbd>Enter</kbd> to apply.
              </p>
            </div>
          </div>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={onClose}
          >
            Close
          </button>
        </div>
        <div className={styles.modalBody}>
          <div className={styles.typePickerBody}>
            <label className={styles.field}>
              <span>Search types</span>
              <input
                ref={searchInputRef}
                autoFocus
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.currentTarget.value)}
                onKeyDown={(event) => {
                  switch (event.key) {
                    case "ArrowDown":
                      event.preventDefault();
                      moveSelection(1);
                      break;
                    case "ArrowUp":
                      event.preventDefault();
                      moveSelection(-1);
                      break;
                    case "Enter":
                      if (!selectedOption) {
                        return;
                      }

                      event.preventDefault();
                      commitSelection();
                      break;
                    case "Tab":
                      if (filteredOptions.length === 0) {
                        return;
                      }

                      event.preventDefault();
                      moveSelection(event.shiftKey ? -1 : 1);
                      break;
                    default:
                      break;
                  }
                }}
                placeholder="Filter types"
                aria-controls={listboxId}
                aria-activedescendant={selectedOption?.id}
              />
            </label>

            {filteredOptions.length === 0 ? (
              <div className={styles.typePickerEmpty}>
                No types match “{searchQuery.trim()}”.
              </div>
            ) : (
              <div
                id={listboxId}
                className={styles.typePickerList}
                role="listbox"
                aria-label="Split type options"
              >
                {filteredOptions.map((option) => {
                  const isSelected = sameTypeValue(option.value, selectedType);

                  return (
                    <button
                      key={option.id}
                      id={option.id}
                      ref={(node) => {
                        optionRefs.current[option.id] = node;
                      }}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      className={styles.typePickerOption}
                      tabIndex={-1}
                      onMouseDown={(event) => event.preventDefault()}
                      onMouseEnter={() => setSelectedType(option.value)}
                      onClick={() => {
                        onSelectType(option.value);
                        onClose();
                      }}
                    >
                      <span className={styles.typePickerOptionLabel}>
                        {option.label}
                      </span>
                      {option.description ? (
                        <span className={styles.typePickerOptionDescription}>
                          {option.description}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
