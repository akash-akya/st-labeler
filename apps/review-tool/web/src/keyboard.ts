type ShortcutEvent = Pick<
  KeyboardEvent,
  "altKey" | "ctrlKey" | "metaKey" | "target"
>;

export const hasShortcutModifier = (
  event: Pick<KeyboardEvent, "altKey" | "ctrlKey" | "metaKey">,
): boolean => event.altKey || event.ctrlKey || event.metaKey;

const readTagName = (eventTarget: EventTarget | null): string | null =>
  eventTarget instanceof HTMLElement ? eventTarget.tagName.toLowerCase() : null;

export const isButtonKeyboardTarget = (
  eventTarget: EventTarget | null,
): boolean => readTagName(eventTarget) === "button";

export const isEditableKeyboardTarget = (
  eventTarget: EventTarget | null,
): boolean => {
  const tagName = readTagName(eventTarget);

  if (!tagName || !(eventTarget instanceof HTMLElement)) {
    return false;
  }

  return (
    eventTarget.isContentEditable ||
    tagName === "input" ||
    tagName === "select" ||
    tagName === "textarea"
  );
};

export const shouldIgnoreUnmodifiedGlobalShortcut = (
  event: ShortcutEvent,
): boolean =>
  hasShortcutModifier(event) || isEditableKeyboardTarget(event.target);
