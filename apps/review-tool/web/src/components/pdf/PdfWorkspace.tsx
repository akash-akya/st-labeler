import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import type { RenderTask } from "pdfjs-dist";

import styles from "../../styles/ui.module.css";
import { shouldIgnoreUnmodifiedGlobalShortcut } from "../../keyboard";
import { pdfShortcutKeys } from "../../shortcuts";
import { PdfPanelFrame } from "./PdfPanelFrame";
import { PdfThumbnail } from "./PdfThumbnail";
import { PdfToolbar } from "./PdfToolbar";
import {
  clamp,
  isRenderCancellation,
  MAX_ZOOM,
  MIN_ZOOM,
  type FitMode,
  type PdfState,
  VIEWPORT_PADDING,
  ZOOM_STEP,
} from "./shared";
import { usePdfDocument } from "./usePdfDocument";
import { usePdfViewportSize } from "./usePdfViewportSize";

type PdfWorkspaceBaseProps = {
  caseId: string;
  onPageChange?: (page: number) => void;
  page?: number;
  showPageRail?: boolean;
  title: string | null;
};

type PdfWorkspaceViewProps = PdfWorkspaceBaseProps & {
  pdfState: PdfState;
  setPdfState: Dispatch<SetStateAction<PdfState>>;
};

const PdfWorkspaceViewInner = ({
  caseId,
  onPageChange,
  page: controlledPage,
  pdfState,
  setPdfState,
  showPageRail = true,
  title,
}: PdfWorkspaceViewProps) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);
  const viewportSize = usePdfViewportSize(viewportRef);
  const [fitMode, setFitMode] = useState<FitMode>("height");
  const [manualZoom, setManualZoom] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [renderScale, setRenderScale] = useState(1);

  useEffect(() => {
    setFitMode("height");
    setManualZoom(1);
    setPageInput("1");
    setRenderScale(1);
  }, [caseId]);

  const activePage =
    pdfState.status === "ready"
      ? controlledPage === undefined
        ? pdfState.page
        : clamp(controlledPage, 1, pdfState.pageCount)
      : 1;

  useEffect(() => {
    if (pdfState.status !== "ready") {
      setPageInput("");
      return;
    }

    setPageInput(String(activePage));
  }, [activePage, pdfState.status]);

  useEffect(() => {
    if (pdfState.status !== "ready" || controlledPage === undefined) {
      return;
    }

    const nextPage = clamp(controlledPage, 1, pdfState.pageCount);

    if (pdfState.page === nextPage) {
      return;
    }

    setPdfState({
      ...pdfState,
      page: nextPage,
    });
  }, [controlledPage, pdfState, setPdfState]);

  const pageLabel = useMemo(() => {
    if (pdfState.status !== "ready") {
      return null;
    }

    return `Page ${activePage} / ${pdfState.pageCount}`;
  }, [activePage, pdfState]);

  const zoomLabel = useMemo(
    () => `${Math.round(renderScale * 100)}%`,
    [renderScale],
  );

  const setPage = (nextPage: number) => {
    if (pdfState.status !== "ready") {
      return;
    }

    const page = clamp(nextPage, 1, pdfState.pageCount);

    setPdfState({
      ...pdfState,
      page,
    });

    onPageChange?.(page);
    setPageInput(String(page));

    if (viewportRef.current) {
      viewportRef.current.scrollLeft = 0;
      viewportRef.current.scrollTop = 0;
    }
  };

  const setPageRelative = (delta: number) => {
    if (pdfState.status !== "ready") {
      return;
    }

    setPage(activePage + delta);
  };

  const setManualZoomFromCurrent = (nextZoom: number) => {
    setFitMode("manual");
    setManualZoom(clamp(nextZoom, MIN_ZOOM, MAX_ZOOM));
  };

  const adjustZoom = (delta: number) => {
    const baseZoom = fitMode === "manual" ? manualZoom : renderScale;
    setManualZoomFromCurrent(baseZoom + delta);
  };

  const commitPageInput = () => {
    if (pdfState.status !== "ready") {
      return;
    }

    const parsedPage = Number.parseInt(pageInput, 10);

    if (Number.isNaN(parsedPage)) {
      setPageInput(String(activePage));
      return;
    }

    setPage(parsedPage);
  };

  useEffect(() => {
    if (pdfState.status !== "ready") {
      return;
    }

    const canvas = canvasRef.current;
    const viewportElement = viewportRef.current;

    if (!canvas || !viewportElement) {
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        const page = await pdfState.document.getPage(activePage);

        if (cancelled) {
          return;
        }

        const baseViewport = page.getViewport({
          scale: 1,
        });
        const availableWidth = Math.max(
          320,
          viewportSize.width - VIEWPORT_PADDING,
        );
        const availableHeight = Math.max(
          320,
          viewportSize.height - VIEWPORT_PADDING,
        );
        const fitWidthScale = availableWidth / baseViewport.width;
        const fitHeightScale = availableHeight / baseViewport.height;
        const scale =
          fitMode === "width"
            ? clamp(fitWidthScale, MIN_ZOOM, MAX_ZOOM)
            : fitMode === "height"
              ? clamp(fitHeightScale, MIN_ZOOM, MAX_ZOOM)
              : clamp(manualZoom, MIN_ZOOM, MAX_ZOOM);
        const viewport = page.getViewport({
          scale,
        });
        const outputScale = window.devicePixelRatio || 1;
        const context = canvas.getContext("2d");

        if (!context) {
          setPdfState({
            message: "Canvas context is unavailable for PDF rendering.",
            status: "error",
          });
          return;
        }

        renderTaskRef.current?.cancel();

        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;
        canvas.style.background = "#ffffff";
        canvas.style.display = "block";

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
        setRenderScale(scale);

        console.info("[pdf-preview:rendered]", {
          caseId,
          height: canvas.height,
          page: activePage,
          width: canvas.width,
        });
      } catch (error) {
        if (cancelled || isRenderCancellation(error)) {
          return;
        }

        console.error("[pdf-preview:render]", error);
        setPdfState({
          message: "Failed to render PDF preview.",
          status: "error",
        });
      }
    })();

    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel();
    };
  }, [
    activePage,
    caseId,
    fitMode,
    manualZoom,
    pdfState,
    setPdfState,
    viewportSize,
  ]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        pdfState.status !== "ready" ||
        shouldIgnoreUnmodifiedGlobalShortcut(event)
      ) {
        return;
      }

      const normalizedKey =
        event.key.length === 1 ? event.key : event.key.toLowerCase();

      switch (normalizedKey) {
        case "arrowleft":
          if (controlledPage === undefined) {
            event.preventDefault();
            setPageRelative(-1);
          }
          break;
        case "arrowright":
          if (controlledPage === undefined) {
            event.preventDefault();
            setPageRelative(1);
          }
          break;
        case pdfShortcutKeys.scrollUp:
          event.preventDefault();
          viewportRef.current?.scrollBy({
            left: 0,
            top: -96,
          });
          break;
        case pdfShortcutKeys.scrollDown:
          event.preventDefault();
          viewportRef.current?.scrollBy({
            left: 0,
            top: 96,
          });
          break;
        case pdfShortcutKeys.zoomInPrimary:
        case pdfShortcutKeys.zoomInAlternate:
          event.preventDefault();
          adjustZoom(ZOOM_STEP);
          break;
        case pdfShortcutKeys.zoomOutPrimary:
        case pdfShortcutKeys.zoomOutAlternate:
          event.preventDefault();
          adjustZoom(-ZOOM_STEP);
          break;
        case pdfShortcutKeys.resetFit:
          event.preventDefault();
          setFitMode("height");
          break;
        case pdfShortcutKeys.fitWidth:
          event.preventDefault();
          setFitMode("width");
          break;
        case pdfShortcutKeys.fitHeight:
          event.preventDefault();
          setFitMode("height");
          break;
        default:
          break;
      }
    };

    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [activePage, controlledPage, fitMode, manualZoom, pdfState, renderScale]);

  const toolbar =
    pdfState.status === "ready" ? (
      <PdfToolbar
        fitMode={fitMode}
        onCommitPageInput={commitPageInput}
        onPageInputChange={setPageInput}
        onSetFitMode={setFitMode}
        onSetPageRelative={setPageRelative}
        onZoom={adjustZoom}
        page={activePage}
        pageCount={pdfState.pageCount}
        pageInput={pageInput}
        zoomLabel={zoomLabel}
      />
    ) : undefined;

  return (
    <PdfPanelFrame pageLabel={pageLabel} title={title} toolbar={toolbar}>
      <div
        className={`${styles.pdfWorkspace} ${showPageRail ? "" : styles.pdfWorkspaceNoRail}`}
      >
        {showPageRail && pdfState.status === "ready" ? (
          <aside className={styles.pageRail}>
            {Array.from({ length: pdfState.pageCount }, (_, index) => {
              const pageNumber = index + 1;

              return (
                <PdfThumbnail
                  key={pageNumber}
                  document={pdfState.document}
                  isActive={pageNumber === activePage}
                  onSelect={() => setPage(pageNumber)}
                  pageNumber={pageNumber}
                />
              );
            })}
          </aside>
        ) : null}

        <div ref={viewportRef} className={styles.pdfViewport}>
          {pdfState.status === "loading" ? (
            <div className={styles.emptyState}>Loading PDF preview…</div>
          ) : null}
          {pdfState.status === "missing" ? (
            <div className={styles.emptyState}>
              No PDF preview is available for this case.
            </div>
          ) : null}
          {pdfState.status === "error" ? (
            <div className={styles.emptyState}>{pdfState.message}</div>
          ) : null}
          {pdfState.status === "ready" ? (
            <div className={styles.pdfStage}>
              <canvas ref={canvasRef} className={styles.pdfCanvas} />
            </div>
          ) : null}
        </div>
      </div>
    </PdfPanelFrame>
  );
};

export const PdfWorkspaceView = memo(PdfWorkspaceViewInner);

export const PdfWorkspace = memo(
  ({
    caseId,
    onPageChange,
    page,
    showPageRail,
    title,
  }: PdfWorkspaceBaseProps) => {
    const [pdfState, setPdfState] = usePdfDocument(caseId);

    return (
      <PdfWorkspaceView
        caseId={caseId}
        onPageChange={onPageChange}
        page={page}
        pdfState={pdfState}
        setPdfState={setPdfState}
        showPageRail={showPageRail}
        title={title}
      />
    );
  },
);
