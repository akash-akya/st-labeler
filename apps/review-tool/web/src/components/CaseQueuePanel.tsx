import { type ChangeEvent, type ReactNode } from "react";
import { Virtuoso } from "react-virtuoso";

import styles from "../styles/ui.module.css";
import { getStatusMeta } from "../status";

type QueueCase = {
  caseId: string;
};

type CaseQueuePanelProps<CaseSummary extends QueueCase> = {
  caseIdQuery: string;
  cases: CaseSummary[];
  clearFilters: () => void;
  dirtyCaseIds: string[];
  emptyMessage?: string;
  fileQuery: string;
  labelQuery: string;
  onCaseIdQueryChange: (value: string) => void;
  onFileQueryChange: (value: string) => void;
  onLabelQueryChange: (value: string) => void;
  onSelectCase: (caseId: string) => void;
  onStatusChange: (value: string) => void;
  renderRow: (props: {
    isDirty: boolean;
    isSelected: boolean;
    onSelect: () => void;
    reviewCase: CaseSummary;
  }) => ReactNode;
  selectedCaseId: string | null;
  status: string;
  statuses: string[];
  totalCaseCount: number;
};

const readValue = (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
  event.currentTarget.value;

export const CaseQueuePanel = <CaseSummary extends QueueCase>({
  caseIdQuery,
  cases,
  clearFilters,
  dirtyCaseIds,
  emptyMessage = "No cases match the current filters.",
  fileQuery,
  labelQuery,
  onCaseIdQueryChange,
  onFileQueryChange,
  onLabelQueryChange,
  onSelectCase,
  onStatusChange,
  renderRow,
  selectedCaseId,
  status,
  statuses,
  totalCaseCount,
}: CaseQueuePanelProps<CaseSummary>) => {
  const dirtyCaseIdSet = new Set(dirtyCaseIds);
  const activeFilterCount = [
    status !== "all",
    labelQuery.trim().length > 0,
    fileQuery.trim().length > 0,
    caseIdQuery.trim().length > 0,
  ].filter(Boolean).length;
  const hasActiveFilters = activeFilterCount > 0;
  const resultsLabel = hasActiveFilters
    ? `${cases.length} of ${totalCaseCount}`
    : `${totalCaseCount} item${totalCaseCount === 1 ? "" : "s"}`;

  return (
    <aside className={styles.panel}>
      <div className={styles.panelHeader}>
        <h2>Dataset</h2>
      </div>

      <div className={styles.filtersSection}>
        <div className={styles.filterHeaderRow}>
          <div className={styles.filterHeaderMeta}>
            <span className={styles.sectionLabel}>Filters</span>
            {hasActiveFilters ? (
              <span className={styles.filterCountBadge}>
                {activeFilterCount} active
              </span>
            ) : null}
          </div>
          <button
            className={styles.tertiaryButton}
            disabled={!hasActiveFilters}
            type="button"
            onClick={clearFilters}
          >
            Clear
          </button>
        </div>
        <div className={styles.filterGrid}>
          <label className={styles.field}>
            <span>Status</span>
            <select
              value={status}
              onChange={(event) => onStatusChange(readValue(event))}
            >
              <option value="all">All statuses</option>
              {statuses.map((statusValue) => (
                <option key={statusValue} value={statusValue}>
                  {getStatusMeta(statusValue).label}
                </option>
              ))}
            </select>
          </label>

          <label className={styles.field}>
            <span>Type</span>
            <input
              placeholder="Filter type"
              value={labelQuery}
              onChange={(event) => onLabelQueryChange(readValue(event))}
            />
          </label>

          <label className={styles.field}>
            <span>Filename</span>
            <input
              placeholder="Filter filename"
              value={fileQuery}
              onChange={(event) => onFileQueryChange(readValue(event))}
            />
          </label>

          <label className={styles.field}>
            <span>Case ID</span>
            <input
              placeholder="Filter case id"
              value={caseIdQuery}
              onChange={(event) => onCaseIdQueryChange(readValue(event))}
            />
          </label>
        </div>
      </div>

      <div className={styles.listSection}>
        <div className={`${styles.sectionLabelRow} ${styles.resultsHeaderRow}`}>
          <span className={styles.sectionLabel}>Results</span>
          <span className={styles.sectionMetaText}>{resultsLabel}</span>
        </div>

        <div className={styles.queueList} role="list">
          {cases.length === 0 ? (
            <div className={styles.emptyState}>{emptyMessage}</div>
          ) : (
            <Virtuoso
              className={styles.queueViewport}
              computeItemKey={(_, reviewCase) => reviewCase.caseId}
              data={cases}
              itemContent={(_, reviewCase) =>
                renderRow({
                  isDirty: dirtyCaseIdSet.has(reviewCase.caseId),
                  isSelected: reviewCase.caseId === selectedCaseId,
                  onSelect: () => onSelectCase(reviewCase.caseId),
                  reviewCase,
                })
              }
            />
          )}
        </div>
      </div>
    </aside>
  );
};
