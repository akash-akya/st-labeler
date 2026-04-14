import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { JSDOM } from "jsdom";
import { Fragment, type ReactNode } from "react";

const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "http://localhost/",
});

globalThis.window = dom.window as unknown as typeof globalThis & Window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.Node = dom.window.Node;
globalThis.KeyboardEvent = dom.window.KeyboardEvent;
globalThis.MouseEvent = dom.window.MouseEvent;
globalThis.Event = dom.window.Event;
globalThis.navigator = dom.window.navigator;
(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

if (!globalThis.requestAnimationFrame) {
  globalThis.requestAnimationFrame = (callback: FrameRequestCallback) =>
    window.setTimeout(() => callback(performance.now()), 16);
}

const { cleanup, fireEvent, render, screen, waitFor } = await import(
  "@testing-library/react"
);

mock.module("./components/PdfPanel", () => ({
  PdfPanel: ({ caseId }: { caseId: string | null; title: string | null }) => (
    <div data-testid="pdf-panel">{caseId ?? "none"}</div>
  ),
}));

mock.module("./SplitsReviewApp", () => ({
  SplitsReviewApp: () => <div data-testid="splits-app" />,
}));

mock.module("react-virtuoso", () => ({
  Virtuoso: ({
    data,
    itemContent,
  }: {
    data: Array<unknown>;
    itemContent: (index: number, item: unknown) => ReactNode;
  }) => (
    <div>
      {data.map((item, index) => (
        <Fragment key={index}>{itemContent(index, item)}</Fragment>
      ))}
    </div>
  ),
}));

const { App } = await import("./App");

const sessionPayload = {
  cases: [
    {
      caseId: "case-1",
      expectedValue: "w2",
      humanReview: null,
      pdfAvailable: false,
      priority: "high",
      relabeling: {
        candidateShortlist: ["1099_int", "invoice"],
        counterevidence: null,
        proposedLabel: "1099_int",
        rationale: "interest income",
        reviewPriority: "high",
        verifierStatus: "needs_review",
      },
      sourceFileName: "document-1.pdf",
      status: "unverified",
      title: "document-1.pdf",
    },
    {
      caseId: "case-2",
      expectedValue: "1099_int",
      humanReview: {
        action: "approved",
        newValue: "1099_int",
        note: null,
        reviewedAt: "2026-04-08T10:00:00.000Z",
        reviewer: "alice",
      },
      pdfAvailable: false,
      priority: "low",
      relabeling: null,
      sourceFileName: "document-2.pdf",
      status: "human_verified",
      title: "document-2.pdf",
    },
  ],
  counts: {
    human_verified: 1,
    unverified: 1,
  },
  digest: "digest-1",
  labels: ["1099_int", "invoice", "w2"],
  name: "classification",
  reviewer: "alice",
  taskId: "classification",
};

let patchRequests: Array<{ body: Record<string, unknown>; url: string }> = [];

beforeEach(() => {
  patchRequests = [];

  globalThis.fetch = mock(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);

      if (url === "/api/manifest") {
        return new Response(JSON.stringify(sessionPayload), {
          headers: {
            "Content-Type": "application/json",
          },
        });
      }

      if (url === "/api/cases/case-1/pdf" || url === "/api/cases/case-2/pdf") {
        return new Response(
          JSON.stringify({
            error: {
              code: "not_found",
              message: "missing",
            },
          }),
          {
            headers: {
              "Content-Type": "application/json",
            },
            status: 404,
          },
        );
      }

      if (url.startsWith("/api/cases/") && init?.method === "PATCH") {
        const caseId = url.slice("/api/cases/".length);
        const payload = JSON.parse(String(init.body ?? "{}")) as {
          label?: string;
          note?: string;
        };
        const existingCase = sessionPayload.cases.find(
          (candidate) => candidate.caseId === caseId,
        );

        if (!existingCase) {
          throw new Error(`Unexpected PATCH case: ${caseId}`);
        }

        patchRequests.push({
          body: payload as Record<string, unknown>,
          url,
        });

        return new Response(
          JSON.stringify({
            case: {
              ...existingCase,
              expectedValue: payload.label ?? existingCase.expectedValue,
              humanReview: {
                action:
                  (payload.label ?? existingCase.expectedValue) ===
                  existingCase.expectedValue
                    ? "approved"
                    : "changed",
                newValue: payload.label ?? existingCase.expectedValue,
                note: payload.note ?? null,
                reviewedAt: "2026-04-08T12:00:00.000Z",
                reviewer: sessionPayload.reviewer,
              },
              status: "human_verified",
            },
            digest: `digest-${patchRequests.length + 1}`,
          }),
          {
            headers: {
              "Content-Type": "application/json",
            },
          },
        );
      }

      throw new Error(`Unexpected fetch: ${url}`);
    },
  ) as unknown as typeof fetch;
});

afterEach(() => {
  cleanup();
});

describe("App", () => {
  test("renders the queue from the manifest response", async () => {
    render(<App />);

    expect(await screen.findByText("document-1.pdf")).toBeTruthy();
    expect(screen.getByText("document-2.pdf")).toBeTruthy();
    expect(screen.getByText("Reviewer")).toBeTruthy();
    expect(screen.getByText("alice")).toBeTruthy();
  });

  test("filters the queue by label text", async () => {
    render(<App />);

    await screen.findByText("document-1.pdf");

    fireEvent.change(screen.getByPlaceholderText("Filter type"), {
      target: {
        value: "1099",
      },
    });

    await waitFor(() => {
      expect(screen.queryByText("document-1.pdf")).toBeNull();
    });
    expect(screen.getByText("document-2.pdf")).toBeTruthy();
  });

  test("filters the queue by case id and clears all filters", async () => {
    render(<App />);

    await screen.findByText("document-1.pdf");

    const caseIdField = screen.getByLabelText("Case ID");

    fireEvent.change(caseIdField, {
      target: {
        value: "CASE-2",
      },
    });

    await waitFor(() => {
      expect(screen.queryByText("document-1.pdf")).toBeNull();
    });
    expect(screen.getByText("document-2.pdf")).toBeTruthy();
    expect(screen.getByText("1 of 2")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Clear" }));

    await waitFor(() => {
      expect((caseIdField as HTMLInputElement).value).toBe("");
    });
    expect(screen.getByText("document-1.pdf")).toBeTruthy();
    expect(screen.getByText("document-2.pdf")).toBeTruthy();
    expect(screen.getByText("2 items")).toBeTruthy();
  });

  test("stages approval of the current type and saves it from the title bar", async () => {
    render(<App />);

    await screen.findByText("document-1.pdf");

    fireEvent.click(
      screen.getByRole("button", {
        name: "Mark current type approved",
      }),
    );

    await waitFor(() => {
      expect(
        (screen.getByRole("button", { name: "Save" }) as HTMLButtonElement)
          .disabled,
      ).toBe(false);
    });

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("1 review saved.")).toBeTruthy();
    expect(patchRequests[0]).toEqual({
      body: {
        label: "w2",
        loadedDigest: "digest-1",
      },
      url: "/api/cases/case-1",
    });
  });

  test("supports quick-picks and keyboard save flow", async () => {
    render(<App />);

    await screen.findByText("document-1.pdf");

    fireEvent.click(screen.getByText("1. 1099_int"));

    await waitFor(() => {
      expect(screen.getByDisplayValue("1099_int")).toBeTruthy();
    });

    fireEvent.keyDown(window, {
      key: "Enter",
    });

    expect(await screen.findByText("1 review saved.")).toBeTruthy();
  });

  test("disables re-approve until an already approved case becomes dirty", async () => {
    render(<App />);

    await screen.findByText("document-1.pdf");

    fireEvent.click(screen.getByText("document-2.pdf"));

    await waitFor(() => {
      expect(screen.getByDisplayValue("1099_int")).toBeTruthy();
    });

    expect(
      (
        screen.getByRole("button", {
          name: "Re-approve current type",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);

    fireEvent.change(screen.getByPlaceholderText("Optional reviewer note"), {
      target: {
        value: "reviewed again",
      },
    });

    await waitFor(() => {
      expect(
        (
          screen.getByRole("button", {
            name: "Re-approve current type",
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(false);
    });
  });

  test("preserves the current editor draft when switching cases", async () => {
    render(<App />);

    await screen.findByText("document-1.pdf");

    const noteField = screen.getByPlaceholderText("Optional reviewer note");

    fireEvent.change(noteField, {
      target: {
        value: "n",
      },
    });
    fireEvent.change(noteField, {
      target: {
        value: "needs",
      },
    });
    fireEvent.change(noteField, {
      target: {
        value: "needs follow up",
      },
    });

    expect(screen.getByDisplayValue("needs follow up")).toBeTruthy();

    fireEvent.click(screen.getByText("document-2.pdf"));
    await screen.findByDisplayValue("1099_int");

    fireEvent.click(screen.getByText("document-1.pdf"));

    await waitFor(() => {
      expect(screen.getByDisplayValue("needs follow up")).toBeTruthy();
    });
  });

  test("keeps review shortcuts active when focus is on buttons", async () => {
    render(<App />);

    await screen.findByText("document-1.pdf");

    const firstQueueButton = screen.getByRole("button", {
      name: /document-1\.pdf/i,
    });

    firstQueueButton.focus();
    expect(document.activeElement).toBe(firstQueueButton);

    fireEvent.keyDown(firstQueueButton, {
      key: "j",
    });

    await waitFor(() => {
      expect(screen.getByDisplayValue("1099_int")).toBeTruthy();
    });

    const secondQueueButton = screen.getByRole("button", {
      name: /document-2\.pdf/i,
    });

    secondQueueButton.focus();
    expect(document.activeElement).toBe(secondQueueButton);

    fireEvent.keyDown(secondQueueButton, {
      key: "k",
    });

    await waitFor(() => {
      expect(screen.getByDisplayValue("w2")).toBeTruthy();
    });
  });

  test("keeps Enter from saving when a button has focus", async () => {
    render(<App />);

    await screen.findByText("document-1.pdf");

    fireEvent.click(screen.getByText("1. 1099_int"));

    await waitFor(() => {
      expect(
        (screen.getByRole("button", { name: "Save" }) as HTMLButtonElement)
          .disabled,
      ).toBe(false);
    });

    const resetAllButton = screen.getByRole("button", {
      name: "Reset all",
    });

    resetAllButton.focus();
    expect(document.activeElement).toBe(resetAllButton);

    const event = new window.KeyboardEvent("keydown", {
      bubbles: true,
      cancelable: true,
      key: "Enter",
    });

    resetAllButton.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(patchRequests).toHaveLength(0);
  });

  test("disables editor controls while a save is in flight", async () => {
    let resolvePatch: (response: Response) => void = () => {
      throw new Error("Expected the PATCH request to be pending.");
    };

    globalThis.fetch = mock(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);

        if (url === "/api/manifest") {
          return new Response(JSON.stringify(sessionPayload), {
            headers: {
              "Content-Type": "application/json",
            },
          });
        }

        if (
          url === "/api/cases/case-1/pdf" ||
          url === "/api/cases/case-2/pdf"
        ) {
          return new Response(
            JSON.stringify({
              error: {
                code: "not_found",
                message: "missing",
              },
            }),
            {
              headers: {
                "Content-Type": "application/json",
              },
              status: 404,
            },
          );
        }

        if (url === "/api/cases/case-1" && init?.method === "PATCH") {
          return await new Promise<Response>((resolve) => {
            resolvePatch = resolve;
          });
        }

        throw new Error(`Unexpected fetch: ${url}`);
      },
    ) as unknown as typeof fetch;

    render(<App />);

    await screen.findByText("document-1.pdf");

    fireEvent.click(screen.getByText("1. 1099_int"));

    await waitFor(() => {
      expect(screen.getByDisplayValue("1099_int")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(
        (screen.getByDisplayValue("1099_int") as HTMLInputElement).disabled,
      ).toBe(true);
      expect(
        (
          screen.getByPlaceholderText(
            "Optional reviewer note",
          ) as HTMLTextAreaElement
        ).disabled,
      ).toBe(true);
      expect(
        (
          screen.getByRole("button", {
            name: "1. 1099_int",
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(true);
    });

    resolvePatch(
      new Response(
        JSON.stringify({
          case: {
            ...sessionPayload.cases[0],
            expectedValue: "1099_int",
            status: "human_verified",
          },
          digest: "digest-2",
        }),
        {
          headers: {
            "Content-Type": "application/json",
          },
        },
      ),
    );

    expect(await screen.findByText("1 review saved.")).toBeTruthy();
  });
});
