import type { ClipboardEvent, MouseEvent } from "react";

export const compactCaseHash = (caseId: string): string => caseId.slice(-8);

export const copyCaseId = async (caseId: string): Promise<void> => {
  if (!navigator.clipboard) {
    return;
  }

  await navigator.clipboard.writeText(caseId).catch(() => {});
};

export const copyCaseIdFromClick = (
  event: MouseEvent<HTMLElement>,
  caseId: string,
  options?: {
    stopPropagation?: boolean;
  },
): void => {
  event.preventDefault();

  if (options?.stopPropagation) {
    event.stopPropagation();
  }

  void copyCaseId(caseId);
};

export const copyCaseIdFromSelection = (
  event: ClipboardEvent<HTMLElement>,
  caseId: string,
): void => {
  event.preventDefault();
  event.clipboardData.setData("text/plain", caseId);
};
