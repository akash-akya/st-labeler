import {
  ChevronLeftIcon,
  ChevronRightIcon,
  FitHeightIcon,
  FitWidthIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from "../icons";
import styles from "../../styles/ui.module.css";
import type { FitMode } from "./shared";

type PdfToolbarProps = {
  fitMode: FitMode;
  onCommitPageInput: () => void;
  onPageInputChange: (value: string) => void;
  onSetFitMode: (nextMode: Exclude<FitMode, "manual">) => void;
  onSetPageRelative: (delta: number) => void;
  onZoom: (delta: number) => void;
  page: number;
  pageCount: number;
  pageInput: string;
  zoomLabel: string;
};

export const PdfToolbar = ({
  fitMode,
  onCommitPageInput,
  onPageInputChange,
  onSetFitMode,
  onSetPageRelative,
  onZoom,
  page,
  pageCount,
  pageInput,
  zoomLabel,
}: PdfToolbarProps) => (
  <div className={styles.pdfToolbar}>
    <div className={styles.pdfToolbarGroup}>
      <button
        type="button"
        className={
          fitMode === "height"
            ? styles.tertiaryButtonActive
            : styles.tertiaryButton
        }
        onClick={() => onSetFitMode("height")}
        title="Match height"
      >
        <FitHeightIcon className={styles.buttonIcon} />
        <span>Height</span>
      </button>
      <button
        type="button"
        className={
          fitMode === "width"
            ? styles.tertiaryButtonActive
            : styles.tertiaryButton
        }
        onClick={() => onSetFitMode("width")}
        title="Match width"
      >
        <FitWidthIcon className={styles.buttonIcon} />
        <span>Width</span>
      </button>
    </div>

    <div className={styles.pdfToolbarGroup}>
      <button
        type="button"
        className={`${styles.tertiaryButton} ${styles.iconButton}`}
        onClick={() => onZoom(-0.15)}
        title="Zoom out"
      >
        <ZoomOutIcon className={styles.buttonIcon} />
        <span className={styles.visuallyHidden}>Zoom out</span>
      </button>
      <span className={styles.zoomBadge}>{zoomLabel}</span>
      <button
        type="button"
        className={`${styles.tertiaryButton} ${styles.iconButton}`}
        onClick={() => onZoom(0.15)}
        title="Zoom in"
      >
        <ZoomInIcon className={styles.buttonIcon} />
        <span className={styles.visuallyHidden}>Zoom in</span>
      </button>
    </div>

    <div className={styles.pdfToolbarGroup}>
      <button
        type="button"
        className={`${styles.tertiaryButton} ${styles.iconButton}`}
        disabled={page <= 1}
        onClick={() => onSetPageRelative(-1)}
        title="Previous page"
      >
        <ChevronLeftIcon className={styles.buttonIcon} />
        <span className={styles.visuallyHidden}>Previous page</span>
      </button>
      <label className={styles.pageField}>
        <span className={styles.visuallyHidden}>Page number</span>
        <input
          inputMode="numeric"
          value={pageInput}
          onBlur={onCommitPageInput}
          onChange={(event) =>
            onPageInputChange(event.currentTarget.value.replace(/\D+/g, ""))
          }
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              onCommitPageInput();
            }
          }}
        />
      </label>
      <span className={styles.pageCount}>/ {pageCount}</span>
      <button
        type="button"
        className={`${styles.tertiaryButton} ${styles.iconButton}`}
        disabled={page >= pageCount}
        onClick={() => onSetPageRelative(1)}
        title="Next page"
      >
        <ChevronRightIcon className={styles.buttonIcon} />
        <span className={styles.visuallyHidden}>Next page</span>
      </button>
    </div>
  </div>
);
