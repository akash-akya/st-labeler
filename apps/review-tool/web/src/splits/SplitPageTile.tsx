import { useEffect, useRef, type DragEvent } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";

import styles from "../styles/ui.module.css";
import { isRenderCancellation } from "../components/pdf/shared";

type SplitPageTileProps = {
  document: PDFDocumentProxy | null;
  isFocused: boolean;
  isSelected: boolean;
  onClick: (extend: boolean) => void;
  onDragEnd: () => void;
  onDragStart: (event: DragEvent<HTMLButtonElement>) => void;
  pageNumber: number;
  thumbnailBoxHeight: number;
  thumbnailBoxWidth: number;
};

export const SplitPageTile = ({
  document,
  isFocused,
  isSelected,
  onClick,
  onDragEnd,
  onDragStart,
  pageNumber,
  thumbnailBoxHeight,
  thumbnailBoxWidth,
}: SplitPageTileProps) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas || !document) {
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        const page = await document.getPage(pageNumber);

        if (cancelled) {
          return;
        }

        const baseViewport = page.getViewport({ scale: 1 });
        const scale = Math.min(
          thumbnailBoxWidth / baseViewport.width,
          thumbnailBoxHeight / baseViewport.height,
        );
        const viewport = page.getViewport({ scale });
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
        canvas.style.background = "#ffffff";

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

        console.error("[split-page-tile:render]", { error, pageNumber });
      }
    })();

    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel();
    };
  }, [document, pageNumber, thumbnailBoxHeight, thumbnailBoxWidth]);

  return (
    <button
      type="button"
      draggable
      className={`${styles.splitPageTile} ${isSelected ? styles.splitPageTileSelected : ""} ${isFocused ? styles.splitPageTileFocused : ""}`}
      onClick={(event) => onClick(event.shiftKey)}
      onDragEnd={onDragEnd}
      onDragStart={onDragStart}
    >
      <div
        className={styles.splitPageThumbShell}
        style={{
          height: `${thumbnailBoxHeight}px`,
          width: `${thumbnailBoxWidth}px`,
        }}
      >
        {document ? (
          <canvas
            ref={canvasRef}
            className={styles.splitPageThumb}
            style={{
              maxHeight: `${thumbnailBoxHeight}px`,
              maxWidth: `${thumbnailBoxWidth}px`,
            }}
          />
        ) : (
          <div className={styles.splitPageThumbPlaceholder}>p{pageNumber}</div>
        )}
      </div>
      <span className={styles.splitPageLabel}>p{pageNumber}</span>
    </button>
  );
};
