import type { ReactNode } from "react";

import styles from "../../styles/ui.module.css";

type PdfPanelFrameProps = {
  children: ReactNode;
  title: string | null;
  toolbar?: ReactNode;
  pageLabel?: string | null;
};

export const PdfPanelFrame = ({
  children,
  title,
  toolbar,
  pageLabel,
}: PdfPanelFrameProps) => (
  <section className={styles.panel}>
    <div className={`${styles.panelHeader} ${styles.pdfHeader}`}>
      <div className={styles.pdfHeaderTitle}>
        <h2>{title ?? "Preview"}</h2>
        {pageLabel ? (
          <span className={styles.panelMeta}>{pageLabel}</span>
        ) : null}
      </div>
      {toolbar ?? null}
    </div>

    {children}
  </section>
);
