import { useEffect, useState } from "react";

import type { ReviewSession } from "./api/contracts";
import { fetchManifest, type ApiError } from "./api/client";
import { ClassificationReviewApp } from "./ClassificationReviewApp";
import { SplitsReviewApp } from "./SplitsReviewApp";
import styles from "./styles/ui.module.css";

const isApiError = (value: unknown): value is ApiError =>
  typeof value === "object" &&
  value !== null &&
  "code" in value &&
  "message" in value &&
  "status" in value;

export const App = () => {
  const [session, setSession] = useState<ReviewSession | null>(null);
  const [status, setStatus] = useState<"error" | "loading" | "ready">(
    "loading",
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      setStatus("loading");
      setErrorMessage(null);

      try {
        const nextSession = await fetchManifest();

        if (cancelled) {
          return;
        }

        setSession(nextSession);
        setStatus("ready");
      } catch (error) {
        if (cancelled) {
          return;
        }

        setErrorMessage(
          isApiError(error)
            ? error.message
            : "Failed to load the review session.",
        );
        setStatus("error");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  if (status === "error") {
    return (
      <main className={styles.centerState}>
        <p>{errorMessage ?? "Failed to load the review session."}</p>
        <button
          type="button"
          className={styles.primaryButton}
          onClick={() => window.location.reload()}
        >
          Retry
        </button>
      </main>
    );
  }

  if (status === "loading" || !session) {
    return (
      <main className={styles.centerState}>
        <p>Loading review session…</p>
      </main>
    );
  }

  switch (session.taskId) {
    case "classification":
      return <ClassificationReviewApp initialSession={session} />;
    case "splits":
      return <SplitsReviewApp initialSession={session} />;
    default:
      return (
        <main className={styles.centerState}>
          <p>Unsupported review task.</p>
        </main>
      );
  }
};
