import { useEffect, useState, type RefObject } from "react";

export const usePdfViewportSize = (
  viewportRef: RefObject<HTMLDivElement | null>,
) => {
  const [viewportSize, setViewportSize] = useState({
    height: 700,
    width: 900,
  });

  useEffect(() => {
    const element = viewportRef.current;

    if (!element || typeof ResizeObserver === "undefined") {
      return;
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];

      if (!entry) {
        return;
      }

      setViewportSize({
        height: entry.contentRect.height,
        width: entry.contentRect.width,
      });
    });

    observer.observe(element);
    setViewportSize({
      height: element.clientHeight,
      width: element.clientWidth,
    });

    return () => {
      observer.disconnect();
    };
  }, [viewportRef]);

  return viewportSize;
};
