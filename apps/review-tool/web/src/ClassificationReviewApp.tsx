import type { ClassificationReviewSession } from "./api/contracts";
import {
  CheckIcon,
  PendingIcon,
  ReviewIcon,
  StatusIcon,
} from "./components/icons";
import { PdfPanel } from "./components/PdfPanel";
import { QueuePanel } from "./components/QueuePanel";
import { ReviewPanel } from "./components/ReviewPanel";
import { useReviewController } from "./controller/useReviewController";
import styles from "./styles/ui.module.css";
import { getStatusMeta } from "./status";

export const ClassificationReviewApp = ({
  initialSession,
}: {
  initialSession: ClassificationReviewSession;
}) => {
  const controller = useReviewController(initialSession);

  return (
    <div className={styles.appShell}>
      <header
        className={`${styles.topBar} ${controller.hasDirty ? styles.topBarDirty : ""}`}
      >
        <div className={styles.brandBlock}>
          <span className={styles.titleIconBadge}>
            <ReviewIcon className={styles.titleIcon} />
          </span>
          <h1>Classification Review</h1>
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
            <QueuePanel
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
              statuses={controller.statuses}
              status={controller.status}
              totalCaseCount={controller.totalCaseCount}
            />

            <PdfPanel
              caseId={controller.selectedCase?.caseId ?? null}
              title={
                controller.selectedCase?.sourceFileName ??
                controller.selectedCase?.title ??
                null
              }
            />

            <ReviewPanel
              canMarkCurrentTypeApproved={controller.canMarkCurrentTypeApproved}
              canMoveNext={controller.canMoveNext}
              canMovePrevious={controller.canMovePrevious}
              draftLabel={controller.draftLabel}
              draftNote={controller.draftNote}
              isSaving={controller.isSaving}
              labels={controller.labels}
              markCurrentTypeApprovedLabel={
                controller.markCurrentTypeApprovedLabel
              }
              onDraftLabelChange={controller.updateDraftLabel}
              onDraftNoteChange={controller.updateDraftNote}
              onMarkCurrentTypeApproved={controller.markCurrentTypeApproved}
              onNext={() => controller.moveSelection(1)}
              onPrevious={() => controller.moveSelection(-1)}
              onQuickPick={controller.applyQuickPick}
              selectedCase={controller.selectedCase}
            />
          </main>
        )}
      </div>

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
