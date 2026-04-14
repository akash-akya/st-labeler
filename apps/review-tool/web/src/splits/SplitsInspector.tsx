import { useMemo } from "react";

import type { SplitsReviewCase } from "../api/contracts";
import { compactCaseHash, copyCaseId } from "../caseId";
import { CopyIcon, KeyboardIcon, StatusIcon } from "../components/icons";
import styles from "../styles/ui.module.css";
import { getStatusMeta } from "../status";

type SplitsInspectorProps = {
  approveCurrentCaseLabel: string;
  canApproveCurrentCase: boolean;
  canCreateSplitFromSelection: boolean;
  canMergeNext: boolean;
  canMergePrevious: boolean;
  canMoveNext: boolean;
  canMovePrevious: boolean;
  currentSplit: SplitsReviewCase["splits"][number] | null;
  draftNote: string;
  hasLegacyValues: boolean;
  invalidReason: string | null;
  isSaving: boolean;
  onApproveCurrentCase: () => void;
  onCreateSplitFromSelection: () => void;
  onDiscardCurrentDraft: () => void;
  onDraftNoteChange: (value: string) => void;
  onMergeNext: () => void;
  onMergePrevious: () => void;
  onNext: () => void;
  onOpenShortcutsHelp: () => void;
  onOpenSplitTypePicker: () => void;
  onPrevious: () => void;
  pageSelectionLabel: string;
  selectedCase: SplitsReviewCase | null;
  splitCount: number;
  untypedSplitCount: number;
};

export const SplitsInspector = ({
  approveCurrentCaseLabel,
  canApproveCurrentCase,
  canCreateSplitFromSelection,
  canMergeNext,
  canMergePrevious,
  canMoveNext,
  canMovePrevious,
  currentSplit,
  draftNote,
  hasLegacyValues,
  invalidReason,
  isSaving,
  onApproveCurrentCase,
  onCreateSplitFromSelection,
  onDiscardCurrentDraft,
  onDraftNoteChange,
  onMergeNext,
  onMergePrevious,
  onNext,
  onOpenShortcutsHelp,
  onOpenSplitTypePicker,
  onPrevious,
  pageSelectionLabel,
  selectedCase,
  splitCount,
  untypedSplitCount,
}: SplitsInspectorProps) => {
  const statusMeta = selectedCase ? getStatusMeta(selectedCase.status) : null;

  const focusedSplitLabel = useMemo(() => {
    if (!currentSplit) {
      return "No split focused";
    }

    return currentSplit.pageRange.first === currentSplit.pageRange.last
      ? `p${currentSplit.pageRange.first}`
      : `p${currentSplit.pageRange.first}-${currentSplit.pageRange.last}`;
  }, [currentSplit]);

  return (
    <aside className={styles.panel}>
      <div className={styles.panelHeader}>
        <h2>Inspect</h2>
        {selectedCase ? (
          <button
            type="button"
            className={styles.reviewHeaderCaseId}
            onClick={() => void copyCaseId(selectedCase.caseId)}
            title={`Copy full case id: ${selectedCase.caseId}`}
          >
            <CopyIcon className={styles.reviewHeaderCaseIdIcon} />
            <span>{compactCaseHash(selectedCase.caseId)}</span>
          </button>
        ) : (
          <span className={styles.panelMeta}>No case selected</span>
        )}
      </div>

      {!selectedCase ? (
        <div className={styles.emptyState}>
          Pick a case from the queue to review it.
        </div>
      ) : (
        <div className={styles.reviewContent}>
          <section
            className={`${styles.sectionBlock} ${styles.summarySection}`}
          >
            <div className={styles.splitSummaryHeader}>
              <span className={styles.splitSummaryEyebrow}>Case summary</span>
              <span
                className={styles.statusBadge}
                data-status={selectedCase.status}
                title={statusMeta?.title}
              >
                <StatusIcon
                  className={styles.statusIcon}
                  status={selectedCase.status}
                />
                <span className={styles.statusText}>{statusMeta?.label}</span>
              </span>
            </div>

            <div className={styles.splitSummaryStatsGrid}>
              <div className={styles.splitSummaryStatCard}>
                <span className={styles.splitSummaryStatLabel}>Pages</span>
                <strong className={styles.splitSummaryStatValue}>
                  {selectedCase.pageCount}
                </strong>
              </div>
              <div className={styles.splitSummaryStatCard}>
                <span className={styles.splitSummaryStatLabel}>Splits</span>
                <strong className={styles.splitSummaryStatValue}>
                  {splitCount}
                </strong>
              </div>
              <div className={styles.splitSummaryStatCard}>
                <span className={styles.splitSummaryStatLabel}>Untyped</span>
                <strong className={styles.splitSummaryStatValue}>
                  {untypedSplitCount}
                </strong>
              </div>
            </div>

            {selectedCase.diversityTags.length > 0 ? (
              <div className={styles.splitSignalsSection}>
                <span className={styles.splitSignalsLabel}>Signals</span>
                <div className={styles.splitTagRail}>
                  <div className={styles.splitTagList}>
                    {selectedCase.diversityTags.map((tag) => (
                      <span key={tag} className={styles.metaTag}>
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}
          </section>

          <section className={`${styles.sectionBlock} ${styles.editorSection}`}>
            <div className={styles.splitInspectorHeader}>
              <strong>Selection</strong>
              <span className={styles.panelMeta}>{pageSelectionLabel}</span>
            </div>
            <div className={styles.inlineActions}>
              <button
                type="button"
                className={styles.secondaryButton}
                disabled={!canCreateSplitFromSelection || isSaving}
                onClick={onCreateSplitFromSelection}
              >
                Split selection
              </button>
            </div>
            <p className={styles.helperText}>
              Drag onto a neighboring split to absorb pages, or drag to the
              workspace header to create a new split. Selections can span
              adjacent splits as long as the selected pages stay contiguous.
            </p>
          </section>

          <section className={`${styles.sectionBlock} ${styles.editorSection}`}>
            <div className={styles.splitInspectorHeader}>
              <strong>Focused split</strong>
              <span className={styles.panelMeta}>{focusedSplitLabel}</span>
            </div>
            <label className={styles.field}>
              <span>Type</span>
              <button
                type="button"
                aria-label={`Type: ${currentSplit?.finalDocumentTypeId ?? "Untyped"}`}
                className={`${styles.typePickerTrigger} ${currentSplit?.finalDocumentTypeId === null ? styles.typePickerTriggerUntyped : ""}`}
                disabled={isSaving || !currentSplit}
                onClick={onOpenSplitTypePicker}
              >
                <span className={styles.typePickerTriggerValue}>
                  {currentSplit?.finalDocumentTypeId ?? "Untyped"}
                </span>
                <span className={styles.typePickerTriggerHint}>Press T</span>
              </button>
            </label>
            <div className={styles.helperText}>
              Search the type list, then press Tab to move and Enter to apply.
            </div>
            <div className={styles.inlineActions}>
              <button
                type="button"
                className={styles.secondaryButton}
                disabled={!canMergePrevious || isSaving}
                onClick={onMergePrevious}
              >
                Merge previous
              </button>
              <button
                type="button"
                className={styles.secondaryButton}
                disabled={!canMergeNext || isSaving}
                onClick={onMergeNext}
              >
                Merge next
              </button>
            </div>
          </section>

          <section className={`${styles.sectionBlock} ${styles.editorSection}`}>
            <label className={styles.field}>
              <span>Reviewer note</span>
              <textarea
                disabled={isSaving}
                rows={5}
                placeholder="Optional reviewer note"
                value={draftNote}
                onChange={(event) =>
                  onDraftNoteChange(event.currentTarget.value)
                }
              />
            </label>
            {hasLegacyValues ? (
              <div className={styles.warningCard}>
                One or more splits use labels outside the allowed taxonomy.
                Change or clear them before approval.
              </div>
            ) : null}
            {invalidReason ? (
              <div className={styles.warningCard}>{invalidReason}</div>
            ) : null}
            {untypedSplitCount > 0 ? (
              <div className={styles.helperText}>
                {untypedSplitCount} untyped split
                {untypedSplitCount === 1 ? "" : "s"} remain. Approval is still
                allowed.
              </div>
            ) : null}
            <div className={styles.inlineActions}>
              <button
                type="button"
                className={styles.primaryButton}
                disabled={!canApproveCurrentCase || isSaving}
                onClick={onApproveCurrentCase}
              >
                {approveCurrentCaseLabel}
              </button>
              <button
                type="button"
                className={styles.secondaryButton}
                disabled={isSaving}
                onClick={onDiscardCurrentDraft}
              >
                Reset current
              </button>
            </div>
          </section>

          <section className={`${styles.sectionBlock} ${styles.actionSection}`}>
            <div className={styles.inlineActions}>
              <button
                type="button"
                className={styles.secondaryButton}
                disabled={!canMovePrevious}
                onClick={onPrevious}
              >
                Prev case
              </button>
              <button
                type="button"
                className={styles.secondaryButton}
                disabled={!canMoveNext}
                onClick={onNext}
              >
                Next case
              </button>
            </div>

            <div className={styles.shortcutPanel}>
              <span className={styles.shortcutTitle}>
                <KeyboardIcon className={styles.shortcutIcon} />
                <span>Shortcuts</span>
              </span>
              <div className={styles.shortcutHintCard}>
                <p className={styles.shortcutHintText}>
                  Press <kbd>?</kbd> to show the full keyboard shortcut list.
                </p>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={onOpenShortcutsHelp}
                >
                  Show shortcuts
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </aside>
  );
};
