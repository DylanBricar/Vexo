import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import { useAutoScroll } from "@/hooks/chat/useAutoScroll";
import { mergeStreamMessages } from "@/lib/message-stream";
import type { Message } from "@/types";

const HIGHLIGHT_DURATION_MS = 3_000;

type Options = {
  sessionVersionRef: RefObject<number>;
  showError: (message: string) => void;
  userId: number | null;
};

export function useMessages({ sessionVersionRef, showError, userId }: Options) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMsgIds, setNewMsgIds] = useState<Set<number>>(() => new Set());
  const [moreOnServer, setMoreOnServer] = useState(false);
  const [firstMessageId, setFirstMessageId] = useState<number | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const knownIdsRef = useRef<Set<number>>(new Set());
  const mediaCacheRef = useRef<Map<number, string>>(new Map());
  const mediaFetchingRef = useRef<Set<number>>(new Set());
  const highlightTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(
    new Set(),
  );
  const { hasUnseen, bindMessagesEnd, keepPosition, jumpToEnd } = useAutoScroll(
    messages,
    userId,
  );

  useEffect(() => {
    const timers = highlightTimersRef.current;
    return () => {
      for (const timer of timers) clearTimeout(timer);
    };
  }, []);

  const updateMessage = useCallback((id: number, change: Partial<Message>) => {
    setMessages((current) =>
      current.map((message) =>
        message.id === id ? { ...message, ...change } : message,
      ),
    );
  }, []);

  const fetchMedia = useCallback(
    async (messageId: number) => {
      if (
        mediaCacheRef.current.has(messageId) ||
        mediaFetchingRef.current.has(messageId)
      )
        return;
      const sessionVersion = sessionVersionRef.current;
      mediaFetchingRef.current.add(messageId);
      try {
        const response = await fetch(`/api/messages/media?id=${messageId}`);
        if (!response.ok) throw new Error("Média indisponible");
        const data = (await response.json()) as { media?: unknown };
        if (typeof data.media !== "string") throw new Error("Média invalide");
        if (sessionVersion !== sessionVersionRef.current) return;
        mediaCacheRef.current.set(messageId, data.media);
        updateMessage(messageId, { media: data.media, mediaFailed: false });
      } catch {
        if (sessionVersion === sessionVersionRef.current)
          updateMessage(messageId, { mediaFailed: true });
      } finally {
        if (sessionVersion === sessionVersionRef.current)
          mediaFetchingRef.current.delete(messageId);
      }
    },
    [sessionVersionRef, updateMessage],
  );

  const retryMedia = useCallback(
    (messageId: number) => {
      updateMessage(messageId, { mediaFailed: false });
      void fetchMedia(messageId);
    },
    [fetchMedia, updateMessage],
  );

  const highlight = useCallback((messageIds: Set<number>) => {
    if (messageIds.size === 0) return;
    setNewMsgIds((current) => new Set([...current, ...messageIds]));
    const timer = setTimeout(() => {
      setNewMsgIds(
        (current) => new Set([...current].filter((id) => !messageIds.has(id))),
      );
      highlightTimersRef.current.delete(timer);
    }, HIGHLIGHT_DURATION_MS);
    highlightTimersRef.current.add(timer);
  }, []);

  const receiveMessages = useCallback(
    (incoming: Message[], more: boolean) => {
      const knownIds = knownIdsRef.current;
      const oldestKnownId = Math.min(...knownIds);
      const highlighted = new Set(
        incoming
          .filter(
            ({ id, sender_id }) =>
              id > oldestKnownId && !knownIds.has(id) && sender_id !== userId,
          )
          .map(({ id }) => id),
      );
      const processed = incoming.map((message) => {
        const media = mediaCacheRef.current.get(message.id);
        return media ? { ...message, media } : message;
      });

      setMessages((current) => mergeStreamMessages(current, processed, more));
      setMoreOnServer(more);
      knownIdsRef.current = new Set(incoming.map(({ id }) => id));
      highlight(highlighted);
      for (const message of processed)
        if (message.has_media && !message.media) void fetchMedia(message.id);
    },
    [fetchMedia, highlight, userId],
  );

  const loadMore = useCallback(async () => {
    const oldest = messages.find((message) => message.id > 0);
    if (!userId || loadingMore || !oldest) return;
    const sessionVersion = sessionVersionRef.current;
    setLoadingMore(true);
    try {
      const response = await fetch(`/api/messages?before=${oldest.id}`);
      if (!response.ok) throw new Error("Chargement refusé");
      const data = (await response.json()) as {
        messages?: Message[];
        hasMore?: boolean;
      };
      if (sessionVersion !== sessionVersionRef.current) return;
      const older = Array.isArray(data.messages) ? data.messages : [];
      for (const { id } of older) knownIdsRef.current.add(id);
      keepPosition(() =>
        setMessages((current) => {
          const currentIds = new Set(current.map((message) => message.id));
          return [...older.filter(({ id }) => !currentIds.has(id)), ...current];
        }),
      );
      if (!data.hasMore) setFirstMessageId(older[0]?.id ?? oldest.id);
      for (const message of older)
        if (message.has_media) void fetchMedia(message.id);
    } catch {
      if (sessionVersion === sessionVersionRef.current)
        showError("Impossible de charger les messages précédents. Réessaie.");
    } finally {
      if (sessionVersion === sessionVersionRef.current) setLoadingMore(false);
    }
  }, [
    fetchMedia,
    keepPosition,
    loadingMore,
    messages,
    sessionVersionRef,
    showError,
    userId,
  ]);

  const confirmSent = useCallback(
    (temporaryId: number, confirmed: Message, media: string | null) => {
      if (media) mediaCacheRef.current.set(confirmed.id, media);
      knownIdsRef.current.add(confirmed.id);
      setMessages((current) => {
        const others = current.filter(({ id }) => id !== temporaryId);
        if (others.some(({ id }) => id === confirmed.id)) return others;
        return [...others, { ...confirmed, media, localOnly: true }];
      });
    },
    [],
  );

  const forgetMedia = useCallback((messageId: number) => {
    mediaCacheRef.current.delete(messageId);
  }, []);

  const clearMessages = useCallback(() => {
    mediaCacheRef.current.clear();
    mediaFetchingRef.current.clear();
    knownIdsRef.current.clear();
    setMessages([]);
    setMoreOnServer(false);
    setFirstMessageId(null);
    setLoadingMore(false);
    jumpToEnd();
  }, [jumpToEnd]);

  // The stream only knows its own window, not the history already loaded here.
  const hasMore = moreOnServer && messages[0]?.id !== firstMessageId;
  const messageById = useMemo(
    () => new Map(messages.map((message) => [message.id, message])),
    [messages],
  );

  return {
    messages,
    messageById,
    newMsgIds,
    hasMore,
    loadingMore,
    hasUnseen,
    setMessages,
    updateMessage,
    receiveMessages,
    loadMore,
    retryMedia,
    confirmSent,
    forgetMedia,
    clearMessages,
    bindMessagesEnd,
    jumpToEnd,
  };
}

export type MessageStore = ReturnType<typeof useMessages>;
