import type { PDFDocumentProxy } from "pdfjs-dist";

import type { ApiError } from "../../api/client";

export type FitMode = "height" | "manual" | "width";

export type PdfState =
  | { status: "loading" | "missing" }
  | { message: string; status: "error" }
  | {
      document: PDFDocumentProxy;
      page: number;
      pageCount: number;
      status: "ready";
    };

export const ZOOM_STEP = 0.15;
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 3;
export const VIEWPORT_PADDING = 16;
export const THUMBNAIL_WIDTH = 84;

export const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

export const isApiError = (value: unknown): value is ApiError =>
  typeof value === "object" &&
  value !== null &&
  "code" in value &&
  "message" in value &&
  "status" in value;

export const isRenderCancellation = (value: unknown): boolean =>
  typeof value === "object" &&
  value !== null &&
  "name" in value &&
  value.name === "RenderingCancelledException";
