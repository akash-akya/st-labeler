import { useEffect, useRef } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";

import styles from "../../styles/ui.module.css";
import { isRenderCancellation, THUMBNAIL_WIDTH } from "./shared";

type PdfThumbnailProps = {
  document: PDFDocumentProxy;
  isActive: boolean;
  onSelect: () => void;
  pageNumber: number;
};

export const PdfThumbnail = ({
  document,
  isActive,
  onSelect,
  pageNumber,
}: PdfThumbnailProps) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        const page = await document.getPage(pageNumber);

        if (cancelled) {
          return;
        }

        const baseViewport = page.getViewport({
          scale: 1,
        });
        const scale = THUMBNAIL_WIDTH / baseViewport.width;
        const viewport = page.getViewport({
          scale,
        });
        const outputScale = window.devicePixelRatio || 1;
        const context = canvas.getContext("2d");

        if (!context) {
          return;
        }

        renderTaskRef.current?.cancel();

        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;

        const transform =
          outputScale === 1
            ? undefined
            : [outputScale, 0, 0, outputScale, 0, 0];

        const renderTask = page.render({
          canvas,
          canvasContext: context,
          transform,
          viewport,
        });

        renderTaskRef.current = renderTask;
        await renderTask.promise;
        renderTaskRef.current = null;
      } catch (error) {
        if (cancelled || isRenderCancellation(error)) {
          return;
        }

        console.error("[pdf-thumbnail:render]", {
          error,
          pageNumber,
        });
      }
    })();

    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel();
    };
  }, [document, pageNumber]);

  return (
    <button
      type="button"
      className={isActive ? styles.pageRailItemActive : styles.pageRailItem}
      onClick={onSelect}
    >
      <canvas ref={canvasRef} className={styles.pageThumbCanvas} />
      <span className={styles.pageRailLabel}>Page {pageNumber}</span>
    </button>
  );
};
