import { useCallback, useRef, useState, type RefObject } from "react";
import { JSON_HEADERS } from "@/hooks/chat/constants";
import type { Draft } from "@/hooks/chat/useDraft";
import type { MessageStore } from "@/hooks/chat/useMessages";
import type { Message } from "@/types";

type Options = {
  draft: Draft;
  sessionVersionRef: RefObject<number>;
  showError: (message: string) => void;
  stopTyping: () => void;
  store: MessageStore;
  userId: number | null;
};

/** Unlike randomUUID, also available on a plain HTTP development address. */
function createClientId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

class SendError extends Error {}

async function postMessage(message: Message): Promise<Message> {
  const response = await fetch("/api/messages", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({
      content: message.content,
      media: message.media,
      mediaType: message.media_type,
      replyTo: message.reply_to,
      clientId: message.clientId,
    }),
  });
  const data = (await response.json()) as { error?: string; message?: Message };
  if (!response.ok || !data.message)
    throw new SendError(data.error || "Envoi refusé");
  return data.message;
}

export function useSending({
  draft,
  sessionVersionRef,
  showError,
  stopTyping,
  store,
  userId,
}: Options) {
  const [savingEdit, setSavingEdit] = useState(false);
  const temporaryIdRef = useRef(-1);
  const { clearDraft, editingMsg, finishEdit, newMessage } = draft;
  const { mediaPreview, mediaType, replyTo } = draft;
  const { confirmSent, setMessages, updateMessage } = store;

  /** A failed message stays in the conversation, with its text and media. */
  const deliver = useCallback(
    async (message: Message) => {
      const sessionVersion = sessionVersionRef.current;
      try {
        const confirmed = await postMessage(message);
        if (sessionVersion === sessionVersionRef.current)
          confirmSent(message.id, confirmed, message.media);
      } catch (error) {
        if (sessionVersion === sessionVersionRef.current)
          updateMessage(message.id, {
            pending: false,
            failure:
              error instanceof SendError ? error.message : "Envoi non confirmé",
          });
      }
    },
    [confirmSent, sessionVersionRef, updateMessage],
  );

  const saveEdit = useCallback(
    async (message: Message) => {
      const content = newMessage.trim();
      if (!content || savingEdit) return;
      const sessionVersion = sessionVersionRef.current;
      setSavingEdit(true);
      try {
        const response = await fetch("/api/messages", {
          method: "PATCH",
          headers: JSON_HEADERS,
          body: JSON.stringify({ messageId: message.id, content }),
        });
        if (!response.ok) throw new Error("Modification refusée");
        if (sessionVersion !== sessionVersionRef.current) return;
        updateMessage(message.id, { content, edited: true });
        finishEdit();
      } catch {
        if (sessionVersion === sessionVersionRef.current)
          showError("La modification n'a pas été enregistrée. Réessaie.");
      } finally {
        setSavingEdit(false);
      }
    },
    [
      finishEdit,
      newMessage,
      savingEdit,
      sessionVersionRef,
      showError,
      updateMessage,
    ],
  );

  const sendMessage = useCallback(async () => {
    if (!userId) return;
    if (editingMsg) {
      await saveEdit(editingMsg);
      return;
    }
    const content = newMessage.trim();
    if (!content && !mediaPreview) return;
    const message: Message = {
      id: temporaryIdRef.current--,
      sender_id: userId,
      content: content || null,
      media: mediaPreview,
      has_media: Boolean(mediaPreview),
      media_type: mediaType,
      is_read: false,
      created_at: new Date().toISOString(),
      reply_to: replyTo?.id ?? null,
      edited: false,
      pending: true,
      localOnly: true,
      clientId: createClientId(),
    };
    setMessages((current) => [...current, message]);
    clearDraft();
    stopTyping();
    await deliver(message);
  }, [
    clearDraft,
    deliver,
    editingMsg,
    mediaPreview,
    mediaType,
    newMessage,
    replyTo,
    saveEdit,
    setMessages,
    stopTyping,
    userId,
  ]);

  const retryMessage = useCallback(
    (message: Message) => {
      updateMessage(message.id, { pending: true, failure: undefined });
      void deliver(message);
    },
    [deliver, updateMessage],
  );

  return { savingEdit, sendMessage, retryMessage };
}
