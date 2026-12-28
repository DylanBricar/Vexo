import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { JSON_HEADERS } from "@/hooks/chat/constants";
import type { Message } from "@/types";

const TYPING_IDLE_MS = 1_500;
const PRESENCE_HEARTBEAT_MS = 10_000;
const STREAM_RETRY_INITIAL_MS = 2_000;
const STREAM_RETRY_MAX_MS = 30_000;
/** The server closes each stream regularly: one failure is not an outage. */
const FAILURES_BEFORE_OUTAGE = 2;

const OFFLINE = { otherOnline: false, otherTyping: false, otherLabel: "" };

type Options = {
  onExpired: () => void;
  receiveMessages: (messages: Message[], hasMore: boolean) => void;
  sessionVersionRef: RefObject<number>;
  showError: (message: string) => void;
  stopActivityRef: RefObject<(() => void) | null>;
  userId: number | null;
};

/** Real-time side of the chat: message stream, presence and typing. */
export function useChatSync({
  onExpired,
  receiveMessages,
  sessionVersionRef,
  showError,
  stopActivityRef,
  userId,
}: Options) {
  const [presence, setPresence] = useState(OFFLINE);
  const [connectionLost, setConnectionLost] = useState(false);
  const typingActiveRef = useRef(false);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const postPresence = useCallback(
    (isTyping: boolean, isTabVisible = true) => {
      const stopActivity = stopActivityRef.current;
      if (
        !userId ||
        !stopActivity ||
        (isTabVisible && document.visibilityState !== "visible")
      )
        return;
      const sessionVersion = sessionVersionRef.current;
      void fetch("/api/presence", {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ isTyping, isTabVisible }),
        keepalive: !isTabVisible,
      })
        .then((response) => {
          if (
            response.status === 401 &&
            stopActivity === stopActivityRef.current &&
            sessionVersion === sessionVersionRef.current
          )
            onExpired();
        })
        // The next heartbeat retries; the stream reports a lasting outage.
        .catch(() => undefined);
    },
    [onExpired, sessionVersionRef, stopActivityRef, userId],
  );

  useEffect(() => {
    if (!userId) return;
    let eventSource: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    let heartbeatTimer: ReturnType<typeof setInterval> | undefined;
    let reconnectDelay = STREAM_RETRY_INITIAL_MS;
    let failures = 0;

    const connect = () => {
      if (document.visibilityState !== "visible") return;
      const source = new EventSource("/api/messages/stream");
      eventSource = source;
      const listen = (
        name: string,
        handle: (data: Record<string, unknown>) => void,
        failure: string,
      ) =>
        source.addEventListener(name, (event) => {
          if (eventSource !== source) return;
          try {
            handle(JSON.parse(event.data) as Record<string, unknown>);
          } catch {
            showError(failure);
          }
        });

      source.onopen = () => {
        reconnectDelay = STREAM_RETRY_INITIAL_MS;
      };
      listen(
        "messages",
        (data) => {
          if (!Array.isArray(data.messages)) return;
          receiveMessages(data.messages as Message[], Boolean(data.hasMore));
        },
        "Le flux de messages a envoyé une réponse invalide",
      );
      listen(
        "presence",
        (data) => {
          failures = 0;
          setConnectionLost(false);
          setPresence({
            otherOnline: Boolean(data.otherOnline),
            otherTyping: Boolean(data.otherTyping),
            otherLabel:
              typeof data.otherLabel === "string" ? data.otherLabel : "",
          });
        },
        "Le statut de présence est invalide",
      );
      listen("unavailable", () => setConnectionLost(true), "");
      source.onerror = () => {
        if (eventSource !== source) return;
        source.close();
        eventSource = null;
        if (document.visibilityState !== "visible") return;
        failures++;
        if (failures >= FAILURES_BEFORE_OUTAGE) setConnectionLost(true);
        reconnectTimer = setTimeout(connect, reconnectDelay);
        reconnectDelay = Math.min(reconnectDelay * 2, STREAM_RETRY_MAX_MS);
      };
    };

    const stopSync = () => {
      clearTimeout(reconnectTimer);
      clearInterval(heartbeatTimer);
      clearTimeout(typingTimeoutRef.current ?? undefined);
      heartbeatTimer = undefined;
      typingActiveRef.current = false;
      eventSource?.close();
      eventSource = null;
    };

    const syncVisibility = () => {
      if (document.visibilityState !== "visible") {
        if (heartbeatTimer !== undefined) postPresence(false, false);
        stopSync();
      } else if (heartbeatTimer === undefined) {
        reconnectDelay = STREAM_RETRY_INITIAL_MS;
        const heartbeat = () => postPresence(typingActiveRef.current);
        heartbeat();
        connect();
        heartbeatTimer = setInterval(heartbeat, PRESENCE_HEARTBEAT_MS);
      }
    };

    const stopActivity = () => {
      document.removeEventListener("visibilitychange", syncVisibility);
      stopSync();
      if (stopActivityRef.current === stopActivity)
        stopActivityRef.current = null;
    };
    stopActivityRef.current = stopActivity;
    document.addEventListener("visibilitychange", syncVisibility);
    syncVisibility();
    return () => {
      stopActivity();
      setPresence(OFFLINE);
      setConnectionLost(false);
    };
  }, [postPresence, receiveMessages, showError, stopActivityRef, userId]);

  const stopTyping = useCallback(() => {
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    if (!typingActiveRef.current) return;
    typingActiveRef.current = false;
    postPresence(false);
  }, [postPresence]);

  const notifyTyping = useCallback(() => {
    if (!typingActiveRef.current) {
      typingActiveRef.current = true;
      postPresence(true);
    }
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(stopTyping, TYPING_IDLE_MS);
  }, [postPresence, stopTyping]);

  return { ...presence, connectionLost, notifyTyping, stopTyping };
}
