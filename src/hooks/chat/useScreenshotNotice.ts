import { useCallback, useEffect, useRef } from "react";
import { JSON_HEADERS } from "@/hooks/chat/constants";

const NOTICE_COOLDOWN_MS = 10_000;
const MAC_CAPTURE_KEYS = ["3", "4", "5"];

type Options = {
  enabled: boolean;
  showError: (message: string) => void;
};

/** Reports likely captures only: leaving the tab proves nothing. */
export function useScreenshotNotice({ enabled, showError }: Options) {
  const lastNoticeRef = useRef(0);

  const reportCapture = useCallback(async () => {
    const now = Date.now();
    if (now - lastNoticeRef.current < NOTICE_COOLDOWN_MS) return;
    lastNoticeRef.current = now;
    try {
      const response = await fetch("/api/messages", {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          content: "capture détectée",
          mediaType: "system",
        }),
      });
      if (!response.ok) throw new Error("Signalement refusé");
    } catch {
      showError("Impossible de signaler la capture");
    }
  }, [showError]);

  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const isShortcut = event.metaKey && event.shiftKey;
      if (
        event.key === "PrintScreen" ||
        (isShortcut && (MAC_CAPTURE_KEYS.includes(key) || key === "s"))
      )
        void reportCapture();
    };
    const onContextMenu = (event: MouseEvent) => {
      if (
        event.target instanceof HTMLImageElement ||
        event.target instanceof HTMLVideoElement
      ) {
        event.preventDefault();
        void reportCapture();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("contextmenu", onContextMenu);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("contextmenu", onContextMenu);
    };
  }, [enabled, reportCapture]);
}
