type ShortcutKey = {
  key: string;
  label: string;
};

export type ShortcutHelpItem = {
  description: string;
  keys: readonly ShortcutKey[];
  separator?: string;
};

const shortcutKey = (key: string, label = key): ShortcutKey => ({
  key,
  label,
});

export const reviewModifierShortcutKeys = {
  save: "s",
} as const;

export const splitReviewShortcutKeys = {
  approveCurrentCase: "a",
  clearFocusedSplitType: "backspace",
  focusSplitTypeField: "t",
  mergeNextSplit: "]",
  mergePreviousSplit: "[",
  movePageFocusNext: "arrowright",
  movePageFocusPrevious: "arrowleft",
  nextCase: "j",
  previousCase: "k",
  resetCurrentDraft: "escape",
  saveAllDraftsWithConfirmation: "enter",
  showShortcutHelp: "?",
  splitSelection: "s",
} as const;

export const pdfShortcutKeys = {
  fitHeight: "h",
  fitWidth: "w",
  resetFit: "0",
  scrollDown: "arrowdown",
  scrollUp: "arrowup",
  zoomInAlternate: "=",
  zoomInPrimary: "+",
  zoomOutAlternate: "_",
  zoomOutPrimary: "-",
} as const;

export const splitShortcutHelpItems: readonly ShortcutHelpItem[] = [
  {
    description: "show or hide shortcut help",
    keys: [shortcutKey(splitReviewShortcutKeys.showShortcutHelp)],
  },
  {
    description: "next case",
    keys: [shortcutKey(splitReviewShortcutKeys.nextCase)],
  },
  {
    description: "previous case",
    keys: [shortcutKey(splitReviewShortcutKeys.previousCase)],
  },
  {
    description: "merge previous split",
    keys: [shortcutKey(splitReviewShortcutKeys.mergePreviousSplit)],
  },
  {
    description: "merge next split",
    keys: [shortcutKey(splitReviewShortcutKeys.mergeNextSplit)],
  },
  {
    description: "move page focus",
    keys: [
      shortcutKey(splitReviewShortcutKeys.movePageFocusPrevious, "←"),
      shortcutKey(splitReviewShortcutKeys.movePageFocusNext, "→"),
    ],
    separator: "/",
  },
  {
    description: "extend selection",
    keys: [
      shortcutKey("Shift"),
      shortcutKey(splitReviewShortcutKeys.movePageFocusPrevious, "←"),
      shortcutKey(splitReviewShortcutKeys.movePageFocusNext, "→"),
    ],
    separator: " + ",
  },
  {
    description: "split selection",
    keys: [shortcutKey(splitReviewShortcutKeys.splitSelection)],
  },
  {
    description: "open split type picker",
    keys: [shortcutKey(splitReviewShortcutKeys.focusSplitTypeField)],
  },
  {
    description: "clear focused split type",
    keys: [
      shortcutKey(splitReviewShortcutKeys.clearFocusedSplitType, "Backspace"),
    ],
  },
  {
    description: "approve current case",
    keys: [shortcutKey(splitReviewShortcutKeys.approveCurrentCase)],
  },
  {
    description: "reset current draft (with confirmation)",
    keys: [shortcutKey(splitReviewShortcutKeys.resetCurrentDraft, "Esc")],
  },
  {
    description: "save all drafts (with confirmation)",
    keys: [
      shortcutKey(
        splitReviewShortcutKeys.saveAllDraftsWithConfirmation,
        "Enter",
      ),
    ],
  },
  {
    description: "save all drafts",
    keys: [
      shortcutKey("Ctrl/Cmd"),
      shortcutKey(reviewModifierShortcutKeys.save, "S"),
    ],
    separator: " + ",
  },
  {
    description: "scroll PDF",
    keys: [
      shortcutKey(pdfShortcutKeys.scrollUp, "↑"),
      shortcutKey(pdfShortcutKeys.scrollDown, "↓"),
    ],
    separator: "/",
  },
  {
    description: "zoom PDF",
    keys: [
      shortcutKey(pdfShortcutKeys.zoomInPrimary),
      shortcutKey(pdfShortcutKeys.zoomOutPrimary),
    ],
    separator: "/",
  },
  {
    description: "fit PDF width / height / reset fit",
    keys: [
      shortcutKey(pdfShortcutKeys.fitWidth),
      shortcutKey(pdfShortcutKeys.fitHeight),
      shortcutKey(pdfShortcutKeys.resetFit),
    ],
    separator: "/",
  },
];
