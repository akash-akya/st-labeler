import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { JSDOM } from "jsdom";
import type { ReactNode } from "react";

const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "http://localhost/",
});

globalThis.window = dom.window as unknown as typeof globalThis & Window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.HTMLCanvasElement = dom.window.HTMLCanvasElement;
globalThis.Node = dom.window.Node;
globalThis.KeyboardEvent = dom.window.KeyboardEvent;
globalThis.Event = dom.window.Event;
globalThis.navigator = dom.window.navigator;
(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

if (!globalThis.requestAnimationFrame) {
  globalThis.requestAnimationFrame = (callback: FrameRequestCallback) =>
    window.setTimeout(() => callback(performance.now()), 16);
}

Object.defineProperty(window, "devicePixelRatio", {
  configurable: true,
  value: 1,
});

Object.defineProperty(globalThis.HTMLCanvasElement.prototype, "getContext", {
  configurable: true,
  value: mock(() => ({}) as CanvasRenderingContext2D),
});

const fakePage = {
  getViewport: ({ scale }: { scale: number }) => ({
    height: 1200 * scale,
    width: 900 * scale,
  }),
  render: mock(() => ({
    cancel: mock(() => undefined),
    promise: Promise.resolve(),
  })),
};

const fakeDocument = {
  getPage: mock(async () => fakePage),
};

const setPdfState = mock(() => undefined);
const viewportSize = {
  height: 1400,
  width: 1000,
};
const originalConsoleInfo = console.info;

mock.module("./PdfPanelFrame", () => ({
  PdfPanelFrame: ({
    children,
    title,
    toolbar,
  }: {
    children: ReactNode;
    title: string | null;
    toolbar?: ReactNode;
  }) => (
    <section>
      <h2>{title ?? "Preview"}</h2>
      {toolbar ?? null}
      {children}
    </section>
  ),
}));

mock.module("./PdfThumbnail", () => ({
  PdfThumbnail: () => <div data-testid="pdf-thumbnail" />,
}));

mock.module("./PdfToolbar", () => ({
  PdfToolbar: ({ fitMode }: { fitMode: string }) => (
    <div data-testid="pdf-toolbar">{fitMode}</div>
  ),
}));

mock.module("./usePdfDocument", () => ({
  usePdfDocument: () =>
    [
      {
        document: fakeDocument,
        page: 1,
        pageCount: 3,
        status: "ready",
      },
      setPdfState,
    ] as const,
}));

mock.module("./usePdfViewportSize", () => ({
  usePdfViewportSize: () => viewportSize,
}));

const { act, cleanup, render, waitFor } = await import(
  "@testing-library/react"
);
const { PdfWorkspace } = await import("./PdfWorkspace");

beforeEach(() => {
  console.info = mock(() => undefined) as typeof console.info;
  setPdfState.mockClear();
  fakeDocument.getPage.mockClear();
  fakePage.render.mockClear();
});

afterEach(() => {
  console.info = originalConsoleInfo;
  cleanup();
});

describe("PdfWorkspace", () => {
  test("uses w as the fit-width shortcut without modifiers", async () => {
    const view = render(
      <PdfWorkspace caseId="case-1" title="document-1.pdf" />,
    );

    await waitFor(() => {
      expect(fakePage.render).toHaveBeenCalled();
    });
    expect(view.getByTestId("pdf-toolbar").textContent).toBe("height");

    const event = new window.KeyboardEvent("keydown", {
      bubbles: true,
      cancelable: true,
      key: "w",
    });

    await act(async () => {
      window.dispatchEvent(event);
    });

    expect(event.defaultPrevented).toBe(true);
    expect(view.getByTestId("pdf-toolbar").textContent).toBe("width");
  });

  test("does not hijack browser close-tab shortcuts", async () => {
    const view = render(
      <PdfWorkspace caseId="case-1" title="document-1.pdf" />,
    );

    await waitFor(() => {
      expect(fakePage.render).toHaveBeenCalled();
    });
    expect(view.getByTestId("pdf-toolbar").textContent).toBe("height");

    const ctrlEvent = new window.KeyboardEvent("keydown", {
      bubbles: true,
      cancelable: true,
      ctrlKey: true,
      key: "w",
    });

    await act(async () => {
      window.dispatchEvent(ctrlEvent);
    });

    expect(ctrlEvent.defaultPrevented).toBe(false);
    expect(view.getByTestId("pdf-toolbar").textContent).toBe("height");

    const metaEvent = new window.KeyboardEvent("keydown", {
      bubbles: true,
      cancelable: true,
      key: "w",
      metaKey: true,
    });

    await act(async () => {
      window.dispatchEvent(metaEvent);
    });

    expect(metaEvent.defaultPrevented).toBe(false);
    expect(view.getByTestId("pdf-toolbar").textContent).toBe("height");
  });
});
