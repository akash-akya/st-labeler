import { describe, expect, test } from "bun:test";

import type { ClassificationReviewSession as SessionResponse } from "../api/contracts";
import { filterCases, initialModel, reducer } from "./model";

const session: SessionResponse = {
  cases: [
    {
      caseId: "case-1",
      expectedValue: "w2",
      humanReview: null,
      pdfAvailable: false,
      priority: "high",
      relabeling: null,
      sourceFileName: "document-1.pdf",
      status: "unverified",
      title: "document-1.pdf",
    },
  ],
  counts: {
    unverified: 1,
  },
  digest: "digest-1",
  labels: ["1099_int", "w2"],
  name: "classification",
  reviewer: "alice",
  taskId: "classification",
};

describe("reducer", () => {
  test("tracks approval of the current label as a dirty draft", () => {
    const loaded = reducer(initialModel, {
      session,
      type: "loadSucceeded",
    });
    const approved = reducer(loaded, {
      caseId: "case-1",
      patch: {
        approveCurrent: true,
      },
      type: "draftChanged",
    });

    expect(approved.drafts["case-1"]).toEqual({
      approveCurrent: true,
      label: "w2",
      note: "",
    });
  });

  test("rebases edits made after save started onto the saved case", () => {
    const loaded = reducer(initialModel, {
      session,
      type: "loadSucceeded",
    });
    const withRelabel = reducer(loaded, {
      caseId: "case-1",
      patch: {
        label: "1099_int",
      },
      type: "draftChanged",
    });
    const saving = reducer(withRelabel, {
      type: "saveStarted",
    });
    const editedDuringSave = reducer(saving, {
      caseId: "case-1",
      patch: {
        note: "follow up note",
      },
      type: "draftChanged",
    });
    const saved = reducer(editedDuringSave, {
      digest: "digest-2",
      savedDraft: {
        approveCurrent: false,
        label: "1099_int",
        note: "",
      },
      type: "saveCaseSucceeded",
      updatedCase: {
        ...session.cases[0]!,
        expectedValue: "1099_int",
        status: "human_verified",
      },
    });

    expect(saved.session?.digest).toBe("digest-2");
    expect(saved.session?.cases[0]?.expectedValue).toBe("1099_int");
    expect(saved.drafts["case-1"]).toEqual({
      approveCurrent: false,
      label: "1099_int",
      note: "follow up note",
    });
  });

  test("clears the saved draft when nothing changed during the request", () => {
    const loaded = reducer(initialModel, {
      session,
      type: "loadSucceeded",
    });
    const dirty = reducer(loaded, {
      caseId: "case-1",
      patch: {
        label: "1099_int",
      },
      type: "draftChanged",
    });
    const saved = reducer(dirty, {
      digest: "digest-2",
      savedDraft: {
        approveCurrent: false,
        label: "1099_int",
        note: "",
      },
      type: "saveCaseSucceeded",
      updatedCase: {
        ...session.cases[0]!,
        expectedValue: "1099_int",
        status: "human_verified",
      },
    });

    expect(saved.drafts["case-1"]).toBeUndefined();
  });

  test("clears every filter field at once", () => {
    const withFilters = {
      ...initialModel,
      filters: {
        caseIdQuery: "case-1",
        fileQuery: "document",
        labelQuery: "w2",
        status: "unverified",
      },
    };

    const cleared = reducer(withFilters, {
      type: "clearFilters",
    });

    expect(cleared.filters).toEqual({
      caseIdQuery: "",
      fileQuery: "",
      labelQuery: "",
      status: "all",
    });
  });
});

describe("filterCases", () => {
  test("matches case ids with case-insensitive substring search", () => {
    const filtered = filterCases(
      [
        session.cases[0]!,
        {
          ...session.cases[0]!,
          caseId: "batch-CASE-2",
          sourceFileName: "document-2.pdf",
          title: "document-2.pdf",
        },
      ],
      {
        caseIdQuery: "case-2",
        fileQuery: "",
        labelQuery: "",
        status: "all",
      },
    );

    expect(filtered).toEqual([
      expect.objectContaining({
        caseId: "batch-CASE-2",
      }),
    ]);
  });
});
