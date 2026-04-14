import { memo } from "react";

import styles from "../styles/ui.module.css";
import { PdfPanelFrame } from "./pdf/PdfPanelFrame";
import { PdfWorkspace } from "./pdf/PdfWorkspace";

type PdfPanelProps = {
  caseId: string | null;
  onPageChange?: (page: number) => void;
  page?: number;
  title: string | null;
};

const PdfPanelInner = ({
  caseId,
  onPageChange,
  page,
  title,
}: PdfPanelProps) => {
  if (!caseId) {
    return (
      <PdfPanelFrame title={title}>
        <div className={styles.emptyState}>Select a case to view its PDF.</div>
      </PdfPanelFrame>
    );
  }

  return (
    <PdfWorkspace
      caseId={caseId}
      onPageChange={onPageChange}
      page={page}
      title={title}
    />
  );
};

export const PdfPanel = memo(PdfPanelInner);
