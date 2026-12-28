import { useCallback, useEffect, useRef, useState } from "react";

const NOTICE_DURATION_MS = 6_000;

export function useNotice() {
  const [error, setError] = useState("");
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showError = useCallback((message: string) => {
    setError(message);
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => setError(""), NOTICE_DURATION_MS);
  }, []);

  /** Keeps the message until the next attempt, for form validation. */
  const holdError = useCallback((message: string) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setError(message);
  }, []);

  useEffect(
    () => () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    },
    [],
  );

  return { error, showError, holdError };
}
