import { afterEach, describe, expect, mock, test } from "bun:test";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "http://localhost/",
});

globalThis.window = dom.window as unknown as typeof globalThis & Window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.HTMLButtonElement = dom.window.HTMLButtonElement;
globalThis.HTMLInputElement = dom.window.HTMLInputElement;
globalThis.Node = dom.window.Node;
globalThis.KeyboardEvent = dom.window.KeyboardEvent;
globalThis.MouseEvent = dom.window.MouseEvent;
globalThis.Event = dom.window.Event;
globalThis.navigator = dom.window.navigator;
(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const { cleanup, fireEvent, render } = await import("@testing-library/react");

const { SplitTypePickerDialog } = await import("./SplitTypePickerDialog");

afterEach(() => {
  cleanup();
});

describe("SplitTypePickerDialog", () => {
  test("keeps the current legacy type selected by default", () => {
    const view = render(
      <SplitTypePickerDialog
        currentSplit={{
          finalDocumentTypeId: "uncategorized",
          pageRange: { first: 1, last: 3 },
        }}
        isOpen
        labels={["invoice", "w2"]}
        onClose={() => undefined}
        onSelectType={() => undefined}
      />,
    );

    expect(view.getByText(/Focused split p1-3/i)).toBeTruthy();
    expect(
      view
        .getByText("uncategorized")
        .closest('[role="option"]')
        ?.getAttribute("aria-selected"),
    ).toBe("true");
  });

  test("filters by substring and cycles the highlighted selection with Tab", () => {
    const onClose = mock(() => undefined);
    const onSelectType = mock(() => undefined);

    const view = render(
      <SplitTypePickerDialog
        currentSplit={{
          finalDocumentTypeId: null,
          pageRange: { first: 8, last: 8 },
        }}
        isOpen
        labels={["alpha_tax", "beta_tax", "w2"]}
        onClose={onClose}
        onSelectType={onSelectType}
      />,
    );

    const searchInput = view.getByPlaceholderText("Filter types");

    fireEvent.change(searchInput, {
      target: {
        value: "tax",
      },
    });

    expect(view.queryByRole("option", { name: "Untyped" })).toBeNull();
    expect(
      view
        .getByRole("option", { name: "alpha_tax" })
        .getAttribute("aria-selected"),
    ).toBe("true");

    fireEvent.keyDown(searchInput, {
      key: "Tab",
    });

    expect(
      view
        .getByRole("option", { name: "beta_tax" })
        .getAttribute("aria-selected"),
    ).toBe("true");

    fireEvent.keyDown(searchInput, {
      key: "Enter",
    });

    expect(onSelectType).toHaveBeenCalledWith("beta_tax");
    expect(onClose).toHaveBeenCalled();
  });

  test("does not apply the highlighted type from the close button", () => {
    const onClose = mock(() => undefined);
    const onSelectType = mock(() => undefined);

    const view = render(
      <SplitTypePickerDialog
        currentSplit={{
          finalDocumentTypeId: "invoice",
          pageRange: { first: 10, last: 12 },
        }}
        isOpen
        labels={["invoice", "w2"]}
        onClose={onClose}
        onSelectType={onSelectType}
      />,
    );

    const closeButton = view.getByRole("button", { name: "Close" });
    closeButton.focus();

    fireEvent.keyDown(closeButton, {
      bubbles: true,
      key: "Enter",
    });

    expect(onSelectType).not.toHaveBeenCalled();
  });

  test("supports clearing the split type to untyped", () => {
    const onClose = mock(() => undefined);
    const onSelectType = mock(() => undefined);

    const view = render(
      <SplitTypePickerDialog
        currentSplit={{
          finalDocumentTypeId: "invoice",
          pageRange: { first: 10, last: 12 },
        }}
        isOpen
        labels={["invoice", "w2"]}
        onClose={onClose}
        onSelectType={onSelectType}
      />,
    );

    fireEvent.click(view.getByText("Untyped").closest('[role="option"]')!);

    expect(onSelectType).toHaveBeenCalledWith(null);
    expect(onClose).toHaveBeenCalled();
  });
});
