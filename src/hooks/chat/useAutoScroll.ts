import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Message } from "@/types";

const NEAR_BOTTOM_PX = 80;
const VIEWPORT_SELECTOR = "[data-slot='scroll-area-viewport']";

/** Follows new messages, unless the reader scrolled up to older ones. */
export function useAutoScroll(messages: Message[], userId: number | null) {
  const [hasUnseen, setHasUnseen] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);
  const isHeldRef = useRef(false);
  const newestIdRef = useRef(0);
  const lastIdRef = useRef(0);

  const scrollToEnd = useCallback(
    () => endRef.current?.scrollIntoView({ behavior: "instant" }),
    [],
  );

  const bindMessagesEnd = useCallback(
    (element: HTMLDivElement | null) => {
      endRef.current = element;
      isNearBottomRef.current = true;
      const viewport = element?.closest<HTMLElement>(VIEWPORT_SELECTOR);
      if (!viewport || !element?.parentElement) return;
      const onScroll = () => {
        const { clientHeight, scrollHeight, scrollTop } = viewport;
        isNearBottomRef.current =
          scrollHeight - scrollTop - clientHeight < NEAR_BOTTOM_PX;
        if (isNearBottomRef.current) setHasUnseen(false);
      };
      // A decoded image, the phone keyboard or a taller composer also move the
      // end of the list, without any new message.
      const resizeObserver = new ResizeObserver(() => {
        if (isNearBottomRef.current && !isHeldRef.current) scrollToEnd();
      });
      resizeObserver.observe(viewport);
      resizeObserver.observe(element.parentElement);
      viewport.addEventListener("scroll", onScroll, { passive: true });
      return () => {
        endRef.current = null;
        resizeObserver.disconnect();
        viewport.removeEventListener("scroll", onScroll);
      };
    },
    [scrollToEnd],
  );

  useEffect(() => {
    const last = messages.at(-1);
    const isOwnSend = Boolean(last?.pending) && last?.id !== lastIdRef.current;
    // Unsent messages stay last with a negative id: only stored ones count.
    const newest = messages.findLast(({ id }) => id > 0);
    const isLater = newest !== undefined && newest.id > newestIdRef.current;
    lastIdRef.current = last?.id ?? 0;
    newestIdRef.current = Math.max(newestIdRef.current, newest?.id ?? 0);
    if (isHeldRef.current) return;

    if (isNearBottomRef.current || isOwnSend) {
      scrollToEnd();
      const frame = requestAnimationFrame(scrollToEnd);
      return () => cancelAnimationFrame(frame);
    }
    if (isLater && newest.sender_id !== userId) {
      const frame = requestAnimationFrame(() => setHasUnseen(true));
      return () => cancelAnimationFrame(frame);
    }
  }, [messages, scrollToEnd, userId]);

  /** Runs an update that inserts older messages without moving the reader. */
  const keepPosition = useCallback((insertAbove: () => void) => {
    const viewport = endRef.current?.closest<HTMLElement>(VIEWPORT_SELECTOR);
    const previousHeight = viewport?.scrollHeight ?? 0;
    const previousTop = viewport?.scrollTop ?? 0;
    isHeldRef.current = true;
    flushSync(insertAbove);
    if (viewport) {
      const growth = viewport.scrollHeight - previousHeight;
      viewport.scrollTop = previousTop + growth;
      if (growth > 0) isNearBottomRef.current = false;
    }
    isHeldRef.current = false;
  }, []);

  const jumpToEnd = useCallback(() => {
    isNearBottomRef.current = true;
    setHasUnseen(false);
    scrollToEnd();
  }, [scrollToEnd]);

  return { hasUnseen, bindMessagesEnd, keepPosition, jumpToEnd };
}
