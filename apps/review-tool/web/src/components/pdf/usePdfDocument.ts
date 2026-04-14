import { useEffect, useState } from "react";
import {
  GlobalWorkerOptions,
  getDocument,
  type PDFDocumentProxy,
} from "pdfjs-dist";

import { fetchPdf } from "../../api/client";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { isApiError, type PdfState } from "./shared";

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export const usePdfDocument = (caseId: string) => {
  const [pdfState, setPdfState] = useState<PdfState>({
    status: "loading",
  });

  useEffect(() => {
    let cancelled = false;
    let activeDocument: PDFDocumentProxy | null = null;

    setPdfState({
      status: "loading",
    });

    void (async () => {
      try {
        const bytes = await fetchPdf(caseId);
        const pdfDocument = await getDocument({
          data: new Uint8Array(bytes),
        }).promise;

        if (cancelled) {
          await pdfDocument.destroy();
          return;
        }

        activeDocument = pdfDocument;
        setPdfState({
          document: pdfDocument,
          page: 1,
          pageCount: pdfDocument.numPages,
          status: "ready",
        });
      } catch (error) {
        if (cancelled) {
          return;
        }

        if (isApiError(error) && error.status === 404) {
          setPdfState({
            status: "missing",
          });
          return;
        }

        console.error("[pdf-preview:load]", error);
        setPdfState({
          message: isApiError(error)
            ? error.message
            : "Failed to load PDF preview.",
          status: "error",
        });
      }
    })();

    return () => {
      cancelled = true;

      if (activeDocument) {
        void activeDocument.destroy();
      }
    };
  }, [caseId]);

  return [pdfState, setPdfState] as const;
};
