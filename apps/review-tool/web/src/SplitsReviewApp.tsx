import type { SplitsReviewSession } from "./api/contracts";
import {
  CheckIcon,
  KeyboardIcon,
  PendingIcon,
  ReviewIcon,
  StatusIcon,
} from "./components/icons";
import { splitShortcutHelpItems } from "./shortcuts";
import styles from "./styles/ui.module.css";
import { getStatusMeta } from "./status";
import { SplitQueuePanel } from "./splits/SplitQueuePanel";
import { SplitTypePickerDialog } from "./splits/SplitTypePickerDialog";
import { SplitWorkspace } from "./splits/SplitWorkspace";
import { SplitsInspector } from "./splits/SplitsInspector";
import { useSplitsReviewController } from "./splits/useSplitsReviewController";

export const SplitsReviewApp = ({
  initialSession,
}: {
  initialSession: SplitsReviewSession;
}) => {
  const controller = useSplitsReviewController(initialSession);
  const confirmationTitle =
    controller.shortcutConfirmation === "save-all"
      ? "Save all drafts?"
      : "Reset current draft?";
  const confirmationMessage =
    controller.shortcutConfirmation === "save-all"
      ? "Enter was pressed. Confirm before saving all unsaved split review changes."
      : "Escape was pressed. Confirm before discarding the current case draft.";
  const confirmationButtonLabel =
    controller.shortcutConfirmation === "save-all"
      ? "Save all drafts"
      : "Reset current draft";

  return (
    <div className={styles.appShell}>
      <header
        className={`${styles.topBar} ${controller.hasDirty ? styles.topBarDirty : ""}`}
      >
        <div className={styles.brandBlock}>
          <span className={styles.titleIconBadge}>
            <ReviewIcon className={styles.titleIcon} />
          </span>
          <h1>Split Review</h1>
        </div>
        <div className={styles.topBarMeta}>
          <div className={styles.workspaceMeta}>
            <span className={styles.topMetaLabel}>Reviewer</span>
            <strong>{controller.reviewer}</strong>
          </div>
          <div className={styles.statusGroup}>
            {Object.entries(controller.sessionCounts).map(([status, count]) => {
              const statusMeta = getStatusMeta(status);

              return (
                <span
                  key={status}
                  className={styles.statusStat}
                  data-status={status}
                  title={statusMeta.title}
                >
                  <StatusIcon className={styles.statusIcon} status={status} />
                  <span className={styles.statusText}>{statusMeta.label}</span>
                  <strong>{count}</strong>
                </span>
              );
            })}
          </div>
          <div className={styles.titleBarActions}>
            <span
              className={
                controller.hasDirty
                  ? styles.saveStateDirty
                  : styles.saveStateSaved
              }
            >
              {controller.hasDirty ? (
                <PendingIcon className={styles.saveStateIcon} />
              ) : (
                <CheckIcon className={styles.saveStateIcon} />
              )}
              <span>{controller.dirtyLabel}</span>
            </span>
            <button
              type="button"
              className={styles.primaryButton}
              disabled={!controller.hasDirty || controller.isSaving}
              onClick={() => void controller.saveAllDrafts()}
            >
              Save
            </button>
            <button
              type="button"
              className={styles.secondaryButton}
              disabled={!controller.hasDirty || controller.isSaving}
              onClick={controller.discardAllDrafts}
            >
              Reset all
            </button>
          </div>
        </div>
      </header>

      <div className={styles.appBody}>
        {controller.stale ? (
          <div className={styles.banner}>
            <span>Manifest changed on disk. Reload to continue safely.</span>
            <button
              type="button"
              className={styles.primaryButton}
              onClick={() => void controller.loadSession()}
            >
              Reload
            </button>
          </div>
        ) : null}

        {controller.sessionState === "error" ? (
          <main className={styles.centerState}>
            <p>
              {controller.errorMessage ?? "Failed to load the review session."}
            </p>
            <button
              type="button"
              className={styles.primaryButton}
              onClick={() => void controller.loadSession()}
            >
              Retry
            </button>
          </main>
        ) : (
          <main className={styles.layout}>
            <SplitQueuePanel
              caseIdQuery={controller.caseIdQuery}
              cases={controller.filteredCases}
              clearFilters={controller.clearFilters}
              dirtyCaseIds={controller.dirtyCaseIds}
              fileQuery={controller.fileQuery}
              labelQuery={controller.labelQuery}
              onCaseIdQueryChange={controller.setCaseIdQuery}
              onFileQueryChange={controller.setFileQuery}
              onLabelQueryChange={controller.setLabelQuery}
              onSelectCase={controller.requestCaseSelection}
              onStatusChange={controller.setStatus}
              selectedCaseId={controller.selectedCaseId}
              status={controller.status}
              statuses={controller.statuses}
              totalCaseCount={controller.totalCaseCount}
            />

            <SplitWorkspace
              canDropIntoNextSplit={controller.canDropIntoNextSplit}
              canDropIntoPreviousSplit={controller.canDropIntoPreviousSplit}
              caseId={controller.selectedCase?.caseId ?? null}
              focusedPage={controller.focusedPage}
              onCreateSplitFromSelection={controller.createSplitFromSelection}
              onDropIntoNextSplit={controller.dropSelectionIntoNextSplit}
              onDropIntoPreviousSplit={
                controller.dropSelectionIntoPreviousSplit
              }
              onSelectPage={controller.selectPage}
              onSelectSplit={controller.selectWholeSplit}
              onSetFocusedPage={controller.setFocusedPage}
              onStartDragPage={controller.beginDragPage}
              selectedCase={controller.selectedCase}
              selection={controller.selection}
              splits={controller.draftSplits}
            />

            <SplitsInspector
              approveCurrentCaseLabel={controller.approveCurrentCaseLabel}
              canApproveCurrentCase={controller.canApproveCurrentCase}
              canCreateSplitFromSelection={
                controller.canCreateSplitFromSelection
              }
              canMergeNext={controller.canMergeNext}
              canMergePrevious={controller.canMergePrevious}
              canMoveNext={controller.canMoveNext}
              canMovePrevious={controller.canMovePrevious}
              currentSplit={controller.currentSplit}
              draftNote={controller.draftNote}
              hasLegacyValues={controller.hasLegacyValues}
              invalidReason={controller.invalidReason}
              isSaving={controller.isSaving}
              onApproveCurrentCase={controller.markApproved}
              onCreateSplitFromSelection={controller.createSplitFromSelection}
              onDiscardCurrentDraft={controller.discardCurrentDraft}
              onDraftNoteChange={controller.updateDraftNote}
              onMergeNext={controller.mergeNext}
              onMergePrevious={controller.mergePrevious}
              onNext={() => controller.moveCaseSelection(1)}
              onOpenShortcutsHelp={controller.openShortcutsHelp}
              onOpenSplitTypePicker={controller.openSplitTypePicker}
              onPrevious={() => controller.moveCaseSelection(-1)}
              pageSelectionLabel={controller.pageSelectionLabel}
              selectedCase={controller.selectedCase}
              splitCount={controller.splitCount}
              untypedSplitCount={controller.untypedSplitCount}
            />
          </main>
        )}
      </div>

      <SplitTypePickerDialog
        currentSplit={controller.currentSplit}
        isOpen={controller.splitTypePickerOpen}
        labels={controller.labels}
        onClose={controller.closeSplitTypePicker}
        onSelectType={controller.setTypeForFocusedSplit}
      />

      {controller.shortcutsHelpOpen ? (
        <div
          className={styles.modalBackdrop}
          onClick={controller.closeShortcutsHelp}
        >
          <div
            className={styles.modalDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="split-shortcuts-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <div className={styles.modalTitleGroup}>
                <KeyboardIcon className={styles.modalIcon} />
                <div>
                  <h2 id="split-shortcuts-title">Keyboard shortcuts</h2>
                  <p>
                    Press <kbd>?</kbd> or close this dialog to return.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={controller.closeShortcutsHelp}
              >
                Close
              </button>
            </div>
            <div className={styles.modalBody}>
              <div className={styles.shortcutRows}>
                {splitShortcutHelpItems.map((shortcut) => (
                  <div
                    key={`${shortcut.description}-${shortcut.keys.map((key) => key.key).join("-")}`}
                    className={styles.shortcutRow}
                  >
                    <span className={styles.shortcutKeys}>
                      {shortcut.keys.map((key, index) => (
                        <span
                          key={`${shortcut.description}-${key.key}-${index}`}
                        >
                          {index > 0 ? (shortcut.separator ?? null) : null}
                          <kbd>{key.label}</kbd>
                        </span>
                      ))}
                    </span>
                    <span className={styles.shortcutDescription}>
                      {shortcut.description}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {controller.shortcutConfirmation ? (
        <div
          className={styles.modalBackdrop}
          onClick={controller.cancelShortcutConfirmation}
        >
          <div
            className={styles.confirmDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="split-shortcut-confirmation-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <div className={styles.modalTitleGroup}>
                <PendingIcon className={styles.modalIcon} />
                <div>
                  <h2 id="split-shortcut-confirmation-title">
                    {confirmationTitle}
                  </h2>
                  <p>{confirmationMessage}</p>
                </div>
              </div>
            </div>
            <div className={styles.confirmActions}>
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={controller.cancelShortcutConfirmation}
              >
                Cancel
              </button>
              <button
                type="button"
                className={styles.primaryButton}
                autoFocus
                onClick={controller.confirmShortcutAction}
              >
                {confirmationButtonLabel}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {controller.notice ? (
        <div
          className={
            controller.notice.tone === "success"
              ? styles.toastSuccess
              : styles.toastError
          }
        >
          {controller.notice.message}
        </div>
      ) : null}
    </div>
  );
};
