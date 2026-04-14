import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";

import type { ReviewedSplit, SplitsReviewCase } from "../api/contracts";
import { PdfWorkspaceView } from "../components/pdf/PdfWorkspace";
import { usePdfDocument } from "../components/pdf/usePdfDocument";
import styles from "../styles/ui.module.css";
import { SplitPageTile } from "./SplitPageTile";

type SplitWorkspaceProps = {
  canDropIntoNextSplit: boolean;
  canDropIntoPreviousSplit: boolean;
  caseId: string | null;
  focusedPage: number;
  onCreateSplitFromSelection: () => void;
  onDropIntoNextSplit: () => void;
  onDropIntoPreviousSplit: () => void;
  onSelectPage: (pageNumber: number, extend: boolean) => void;
  onSelectSplit: (splitIndex: number) => void;
  onSetFocusedPage: (pageNumber: number) => void;
  onStartDragPage: (pageNumber: number) => void;
  selectedCase: SplitsReviewCase | null;
  selection: { first: number; last: number };
  splits: ReviewedSplit[];
};

const DEFAULT_RIBBON_HEIGHT = 150;
const MIN_RIBBON_HEIGHT = 108;
const MIN_PDF_HEIGHT = 220;
const RESIZE_HANDLE_HEIGHT = 10;

const SplitWorkspaceReady = ({
  canDropIntoNextSplit,
  canDropIntoPreviousSplit,
  caseId,
  focusedPage,
  onCreateSplitFromSelection,
  onDropIntoNextSplit,
  onDropIntoPreviousSplit,
  onSelectPage,
  onSelectSplit,
  onSetFocusedPage,
  onStartDragPage,
  selectedCase,
  selection,
  splits,
}: SplitWorkspaceProps & {
  caseId: string;
  selectedCase: SplitsReviewCase;
}) => {
  const [dragActive, setDragActive] = useState(false);
  const [hoveredDropTarget, setHoveredDropTarget] = useState<string | null>(
    null,
  );
  const [isResizingRibbon, setIsResizingRibbon] = useState(false);
  const [ribbonHeight, setRibbonHeight] = useState(DEFAULT_RIBBON_HEIGHT);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const resizeStateRef = useRef<{
    startHeight: number;
    startY: number;
  } | null>(null);
  const [pdfState, setPdfState] = usePdfDocument(caseId);
  const pdfDocument = pdfState.status === "ready" ? pdfState.document : null;

  const selectionSummary = useMemo(
    () =>
      selection.first === selection.last
        ? `Page ${selection.first} selected`
        : `Pages ${selection.first}–${selection.last} selected`,
    [selection],
  );

  const onAllowDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  };

  const isInternalDragTransition = (event: DragEvent<HTMLElement>) => {
    const relatedTarget = event.relatedTarget;

    return relatedTarget instanceof Node
      ? event.currentTarget.contains(relatedTarget)
      : false;
  };

  const thumbnailBoxHeight = Math.max(
    72,
    Math.min(136, Math.round(ribbonHeight - 78)),
  );
  const thumbnailBoxWidth = Math.max(52, Math.round(thumbnailBoxHeight * 0.72));
  const previousDropLast = selection.first - 1;
  const nextDropFirst = selection.last + 1;

  useEffect(() => {
    const clampRibbonHeight = () => {
      const workspace = workspaceRef.current;

      if (!workspace) {
        return;
      }

      const totalHeight = workspace.getBoundingClientRect().height;
      const maxRibbonHeight = Math.max(
        MIN_RIBBON_HEIGHT,
        totalHeight - MIN_PDF_HEIGHT - RESIZE_HANDLE_HEIGHT,
      );

      setRibbonHeight((current) =>
        Math.max(MIN_RIBBON_HEIGHT, Math.min(current, maxRibbonHeight)),
      );
    };

    clampRibbonHeight();
    window.addEventListener("resize", clampRibbonHeight);

    return () => {
      window.removeEventListener("resize", clampRibbonHeight);
    };
  }, []);

  useEffect(() => {
    if (!isResizingRibbon) {
      return;
    }

    const onMouseMove = (event: MouseEvent) => {
      const resizeState = resizeStateRef.current;
      const workspace = workspaceRef.current;

      if (!resizeState || !workspace) {
        return;
      }

      const totalHeight = workspace.getBoundingClientRect().height;
      const maxRibbonHeight = Math.max(
        MIN_RIBBON_HEIGHT,
        totalHeight - MIN_PDF_HEIGHT - RESIZE_HANDLE_HEIGHT,
      );
      const nextRibbonHeight = Math.max(
        MIN_RIBBON_HEIGHT,
        Math.min(
          resizeState.startHeight + (event.clientY - resizeState.startY),
          maxRibbonHeight,
        ),
      );

      setRibbonHeight(nextRibbonHeight);
    };

    const onMouseUp = () => {
      setIsResizingRibbon(false);
      resizeStateRef.current = null;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };

    document.body.style.cursor = "row-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);

    return () => {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [isResizingRibbon]);

  const startRibbonResize = (event: ReactMouseEvent<HTMLDivElement>) => {
    resizeStateRef.current = {
      startHeight: ribbonHeight,
      startY: event.clientY,
    };
    setIsResizingRibbon(true);
  };

  return (
    <section className={styles.panel}>
      <div className={`${styles.panelHeader} ${styles.splitWorkspaceHeader}`}>
        <div className={styles.splitWorkspaceTitleBlock}>
          <h2>Split Workspace</h2>
          <span className={styles.panelMeta}>{selectionSummary}</span>
        </div>
        <div
          className={`${styles.splitCreateDropZone} ${dragActive ? styles.splitCreateDropZoneActive : ""} ${hoveredDropTarget === "create" ? styles.splitCreateDropZoneHovered : ""}`}
          onDragEnter={() => {
            setHoveredDropTarget("create");
          }}
          onDragLeave={(event) => {
            if (isInternalDragTransition(event)) {
              return;
            }

            if (hoveredDropTarget === "create") {
              setHoveredDropTarget(null);
            }
          }}
          onDragOver={onAllowDrop}
          onDrop={(event) => {
            event.preventDefault();
            setDragActive(false);
            setHoveredDropTarget(null);
            onCreateSplitFromSelection();
          }}
        >
          {dragActive
            ? "Drop here to create a new split"
            : "Drag selected pages here to create a split"}
        </div>
      </div>

      <div
        ref={workspaceRef}
        className={styles.splitWorkspace}
        style={{
          gridTemplateRows: `${ribbonHeight}px ${RESIZE_HANDLE_HEIGHT}px minmax(0, 1fr)`,
        }}
      >
        <div className={styles.splitRibbonScroll}>
          <div className={styles.splitRibbon}>
            {splits.map((split, index) => {
              const isPreviousTarget =
                canDropIntoPreviousSplit &&
                split.pageRange.last === previousDropLast;
              const isNextTarget =
                canDropIntoNextSplit && split.pageRange.first === nextDropFirst;
              const isCurrentSplit =
                focusedPage >= split.pageRange.first &&
                focusedPage <= split.pageRange.last;

              const dropTargetKey = isPreviousTarget
                ? `previous-${index}`
                : isNextTarget
                  ? `next-${index}`
                  : null;
              const isHoveredDropTarget =
                dropTargetKey !== null && hoveredDropTarget === dropTargetKey;

              return (
                <section
                  key={`${split.pageRange.first}-${split.pageRange.last}-${index}`}
                  className={`${styles.splitCard} ${isCurrentSplit ? styles.splitCardCurrent : ""} ${dragActive && dropTargetKey ? styles.splitCardDropTarget : ""} ${isHoveredDropTarget ? styles.splitCardDropTargetHovered : ""}`}
                  onDragEnter={
                    dropTargetKey
                      ? () => {
                          setHoveredDropTarget(dropTargetKey);
                        }
                      : undefined
                  }
                  onDragLeave={
                    dropTargetKey
                      ? (event) => {
                          if (isInternalDragTransition(event)) {
                            return;
                          }

                          if (isHoveredDropTarget) {
                            setHoveredDropTarget(null);
                          }
                        }
                      : undefined
                  }
                  onDragOver={dropTargetKey ? onAllowDrop : undefined}
                  onDrop={(event) => {
                    event.preventDefault();
                    setDragActive(false);
                    setHoveredDropTarget(null);
                    if (isPreviousTarget) {
                      onDropIntoPreviousSplit();
                    } else if (isNextTarget) {
                      onDropIntoNextSplit();
                    }
                  }}
                >
                  <button
                    type="button"
                    className={styles.splitCardHeader}
                    onClick={() => onSelectSplit(index)}
                  >
                    <span className={styles.splitCardRange}>
                      {split.pageRange.first === split.pageRange.last
                        ? `p${split.pageRange.first}`
                        : `p${split.pageRange.first}-${split.pageRange.last}`}
                    </span>
                    <span
                      className={`${styles.splitTypePill} ${split.finalDocumentTypeId === null ? styles.splitTypePillUntyped : ""}`}
                    >
                      {split.finalDocumentTypeId ?? "Untyped"}
                    </span>
                  </button>

                  <div className={styles.splitCardPages}>
                    {Array.from(
                      {
                        length:
                          split.pageRange.last - split.pageRange.first + 1,
                      },
                      (_, offset) => split.pageRange.first + offset,
                    ).map((pageNumber) => (
                      <SplitPageTile
                        key={pageNumber}
                        document={pdfDocument}
                        isFocused={pageNumber === focusedPage}
                        isSelected={
                          pageNumber >= selection.first &&
                          pageNumber <= selection.last
                        }
                        onClick={(extend) => onSelectPage(pageNumber, extend)}
                        onDragEnd={() => {
                          setDragActive(false);
                          setHoveredDropTarget(null);
                        }}
                        onDragStart={(event) => {
                          setDragActive(true);
                          setHoveredDropTarget(null);
                          event.dataTransfer.effectAllowed = "move";
                          event.dataTransfer.setData(
                            "text/plain",
                            String(pageNumber),
                          );
                          onStartDragPage(pageNumber);
                        }}
                        pageNumber={pageNumber}
                        thumbnailBoxHeight={thumbnailBoxHeight}
                        thumbnailBoxWidth={thumbnailBoxWidth}
                      />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        </div>

        <div
          className={`${styles.splitWorkspaceResizeHandle} ${isResizingRibbon ? styles.splitWorkspaceResizeHandleActive : ""}`}
          onMouseDown={startRibbonResize}
          role="separator"
          aria-label="Resize split ribbon"
          aria-orientation="horizontal"
        />

        <div className={styles.splitPdfShell}>
          <PdfWorkspaceView
            caseId={selectedCase.caseId}
            onPageChange={onSetFocusedPage}
            page={focusedPage}
            pdfState={pdfState}
            setPdfState={setPdfState}
            showPageRail={false}
            title={selectedCase.sourceFileName ?? selectedCase.title}
          />
        </div>
      </div>
    </section>
  );
};

export const SplitWorkspace = (props: SplitWorkspaceProps) => {
  if (!props.selectedCase || !props.caseId) {
    return (
      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <h2>Workspace</h2>
        </div>
        <div className={styles.emptyState}>
          Pick a case from the queue to review it.
        </div>
      </section>
    );
  }

  return (
    <SplitWorkspaceReady
      {...props}
      caseId={props.caseId}
      selectedCase={props.selectedCase}
    />
  );
};
