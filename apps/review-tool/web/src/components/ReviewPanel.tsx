import type { ClassificationReviewCase as CaseSummary } from "../api/contracts";
import {
  compactCaseHash,
  copyCaseIdFromClick,
  copyCaseIdFromSelection,
} from "../caseId";
import styles from "../styles/ui.module.css";
import { getStatusMeta } from "../status";
import { CopyIcon, KeyboardIcon, StatusIcon } from "./icons";

type ReviewPanelProps = {
  canMarkCurrentTypeApproved: boolean;
  canMoveNext: boolean;
  canMovePrevious: boolean;
  draftLabel: string;
  draftNote: string;
  isSaving: boolean;
  labels: string[];
  markCurrentTypeApprovedLabel: string;
  onDraftLabelChange: (value: string) => void;
  onDraftNoteChange: (value: string) => void;
  onMarkCurrentTypeApproved: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onQuickPick: (value: string) => void;
  selectedCase: CaseSummary | null;
};

export const ReviewPanel = ({
  canMarkCurrentTypeApproved,
  canMoveNext,
  canMovePrevious,
  draftLabel,
  draftNote,
  isSaving,
  labels,
  markCurrentTypeApprovedLabel,
  onDraftLabelChange,
  onDraftNoteChange,
  onMarkCurrentTypeApproved,
  onNext,
  onPrevious,
  onQuickPick,
  selectedCase,
}: ReviewPanelProps) => {
  const statusMeta = selectedCase ? getStatusMeta(selectedCase.status) : null;

  return (
    <section className={styles.panel}>
      <div className={styles.panelHeader}>
        <h2>Review</h2>
        {selectedCase ? (
          <span
            className={styles.reviewHeaderCaseId}
            onClick={(event) => copyCaseIdFromClick(event, selectedCase.caseId)}
            onCopy={(event) =>
              copyCaseIdFromSelection(event, selectedCase.caseId)
            }
            title={`Copy full case id: ${selectedCase.caseId}`}
          >
            <CopyIcon className={styles.reviewHeaderCaseIdIcon} />
            <span>{compactCaseHash(selectedCase.caseId)}</span>
          </span>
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
            <div className={styles.reviewSummaryList}>
              <div className={styles.reviewSummaryRow}>
                <span className={styles.summaryLabel}>Current type</span>
                <strong className={styles.summaryValue}>
                  {selectedCase.expectedValue}
                </strong>
              </div>
              <div className={styles.reviewSummaryRow}>
                <span className={styles.summaryLabel}>Status</span>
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
            </div>
          </section>

          <section className={`${styles.sectionBlock} ${styles.editorSection}`}>
            <label className={styles.field}>
              <span>Type</span>
              <input
                disabled={isSaving}
                list="review-tool-labels"
                value={draftLabel}
                onChange={(event) =>
                  onDraftLabelChange(event.currentTarget.value)
                }
              />
            </label>
            <datalist id="review-tool-labels">
              {labels.map((label) => (
                <option key={label} value={label} />
              ))}
            </datalist>

            <label className={styles.field}>
              <span>Note</span>
              <textarea
                disabled={isSaving}
                rows={6}
                placeholder="Optional reviewer note"
                value={draftNote}
                onChange={(event) =>
                  onDraftNoteChange(event.currentTarget.value)
                }
              />
            </label>

            <div className={styles.noteActions}>
              <button
                type="button"
                className={styles.secondaryButton}
                disabled={!canMarkCurrentTypeApproved || isSaving}
                onClick={onMarkCurrentTypeApproved}
              >
                {markCurrentTypeApprovedLabel}
              </button>
            </div>
          </section>

          {selectedCase.relabeling ? (
            <section
              className={`${styles.sectionBlock} ${styles.hintSection} ${styles.hintCard}`}
            >
              <div className={styles.hintHeader}>
                <strong>Machine hints</strong>
                <span>
                  {selectedCase.relabeling.verifierStatus ?? "advisory only"}
                </span>
              </div>
              {selectedCase.relabeling.proposedLabel ? (
                <p>Proposed type: {selectedCase.relabeling.proposedLabel}</p>
              ) : null}
              {selectedCase.relabeling.rationale ? (
                <p>{selectedCase.relabeling.rationale}</p>
              ) : null}
              {selectedCase.relabeling.counterevidence ? (
                <p>{selectedCase.relabeling.counterevidence}</p>
              ) : null}
              {selectedCase.relabeling.candidateShortlist.length > 0 ? (
                <div className={styles.quickPickGrid}>
                  {selectedCase.relabeling.candidateShortlist
                    .slice(0, 9)
                    .map((candidate, index) => (
                      <button
                        key={candidate}
                        type="button"
                        className={styles.quickPickButton}
                        disabled={isSaving}
                        onClick={() => onQuickPick(candidate)}
                      >
                        {index + 1}. {candidate}
                      </button>
                    ))}
                </div>
              ) : null}
            </section>
          ) : null}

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
              <div className={styles.shortcutList}>
                <span>
                  <kbd>j</kbd> next case
                </span>
                <span>
                  <kbd>k</kbd> previous case
                </span>
                <span>
                  <kbd>a</kbd> approve current type
                </span>
                <span>
                  <kbd>Enter</kbd> save all
                </span>
                <span>
                  <kbd>Ctrl/Cmd</kbd> + <kbd>S</kbd> save all
                </span>
                <span>
                  <kbd>Esc</kbd> reset current
                </span>
                <span>
                  <kbd>←</kbd>/<kbd>→</kbd> page
                </span>
                <span>
                  <kbd>↑</kbd>/<kbd>↓</kbd> scroll
                </span>
                <span>
                  <kbd>+</kbd>/<kbd>-</kbd> zoom
                </span>
                <span>
                  <kbd>h</kbd>/<kbd>w</kbd>/<kbd>0</kbd> fit page
                </span>
              </div>
            </div>
          </section>
        </div>
      )}
    </section>
  );
};
