import type { SplitsReviewCase } from "../api/contracts";
import {
  compactCaseHash,
  copyCaseIdFromClick,
  copyCaseIdFromSelection,
} from "../caseId";
import { CaseQueuePanel } from "../components/CaseQueuePanel";
import { CopyIcon, StatusIcon } from "../components/icons";
import styles from "../styles/ui.module.css";
import { getStatusMeta } from "../status";

type SplitQueuePanelProps = {
  caseIdQuery: string;
  cases: SplitsReviewCase[];
  clearFilters: () => void;
  dirtyCaseIds: string[];
  fileQuery: string;
  labelQuery: string;
  onCaseIdQueryChange: (value: string) => void;
  onFileQueryChange: (value: string) => void;
  onLabelQueryChange: (value: string) => void;
  onSelectCase: (caseId: string) => void;
  onStatusChange: (value: string) => void;
  selectedCaseId: string | null;
  status: string;
  statuses: string[];
  totalCaseCount: number;
};

const SplitQueueRow = ({
  isDirty,
  isSelected,
  onSelect,
  reviewCase,
}: {
  isDirty: boolean;
  isSelected: boolean;
  onSelect: () => void;
  reviewCase: SplitsReviewCase;
}) => {
  const statusMeta = getStatusMeta(reviewCase.status);

  return (
    <button
      className={isSelected ? styles.queueItemSelected : styles.queueItem}
      type="button"
      onClick={onSelect}
    >
      <div className={styles.queueItemHeader}>
        <strong className={styles.queueItemTitle} title={reviewCase.title}>
          {reviewCase.title}
        </strong>
        <span
          className={styles.statusBadge}
          data-status={reviewCase.status}
          title={statusMeta.title}
        >
          <StatusIcon
            className={styles.statusIcon}
            status={reviewCase.status}
          />
          <span className={styles.statusText}>{statusMeta.label}</span>
        </span>
      </div>
      <div className={styles.queueItemMetaWrap}>
        <div className={styles.queueItemMeta}>
          <span className={styles.metaTag}>{reviewCase.pageCount} pages</span>
          <span className={styles.metaTag}>{reviewCase.splitCount} splits</span>
          <span className={styles.metaTag}>
            {reviewCase.untypedSplitCount} untyped
          </span>
        </div>
        <div className={styles.queueItemMeta}>
          <code
            className={`${styles.metaTag} ${styles.hashTag}`}
            onClick={(event) =>
              copyCaseIdFromClick(event, reviewCase.caseId, {
                stopPropagation: true,
              })
            }
            onCopy={(event) =>
              copyCaseIdFromSelection(event, reviewCase.caseId)
            }
            title={`Copy full case id: ${reviewCase.caseId}`}
          >
            <CopyIcon className={styles.metaIcon} />
            <span>{compactCaseHash(reviewCase.caseId)}</span>
          </code>
        </div>
      </div>
      {isDirty ? <span className={styles.dirtyMark}>Unsaved</span> : null}
    </button>
  );
};

export const SplitQueuePanel = ({
  caseIdQuery,
  cases,
  clearFilters,
  dirtyCaseIds,
  fileQuery,
  labelQuery,
  onCaseIdQueryChange,
  onFileQueryChange,
  onLabelQueryChange,
  onSelectCase,
  onStatusChange,
  selectedCaseId,
  status,
  statuses,
  totalCaseCount,
}: SplitQueuePanelProps) => {
  return (
    <CaseQueuePanel
      caseIdQuery={caseIdQuery}
      cases={cases}
      clearFilters={clearFilters}
      dirtyCaseIds={dirtyCaseIds}
      fileQuery={fileQuery}
      labelQuery={labelQuery}
      onCaseIdQueryChange={onCaseIdQueryChange}
      onFileQueryChange={onFileQueryChange}
      onLabelQueryChange={onLabelQueryChange}
      onSelectCase={onSelectCase}
      onStatusChange={onStatusChange}
      renderRow={(props) => <SplitQueueRow {...props} />}
      selectedCaseId={selectedCaseId}
      status={status}
      statuses={statuses}
      totalCaseCount={totalCaseCount}
    />
  );
};
