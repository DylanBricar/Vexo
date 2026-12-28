import { useCallback, useState, type RefObject } from "react";
import { JSON_HEADERS } from "@/hooks/chat/constants";
import type { MessageStore } from "@/hooks/chat/useMessages";
import type { Message } from "@/types";

export type Removal =
  { kind: "message"; messageId: number } | { kind: "clear" } | { kind: "wipe" };

type Options = {
  sessionVersionRef: RefObject<number>;
  showError: (message: string) => void;
  store: MessageStore;
};

async function requestRemoval(removal: Removal): Promise<void> {
  const response =
    removal.kind === "message"
      ? await fetch("/api/messages", {
          method: "DELETE",
          headers: JSON_HEADERS,
          body: JSON.stringify({ messageId: removal.messageId }),
        })
      : await fetch(
          removal.kind === "clear" ? "/api/messages/clear" : "/api/wipe",
          { method: "POST", headers: JSON_HEADERS, body: "{}" },
        );
  // Already gone, for instance deleted from another device: same result.
  if (removal.kind === "message" && response.status === 404) return;
  if (!response.ok) throw new Error("Suppression refusée");
}

/** Every removal is final, so each one waits for an explicit confirmation. */
export function useRemoval({ sessionVersionRef, showError, store }: Options) {
  const [removal, setRemoval] = useState<Removal | null>(null);
  const [removing, setRemoving] = useState(false);
  const { clearMessages, forgetMedia, setMessages } = store;

  const cancelRemoval = useCallback(() => setRemoval(null), []);

  const discardFailed = useCallback(
    (message: Message) =>
      setMessages((current) => current.filter(({ id }) => id !== message.id)),
    [setMessages],
  );

  const confirmRemoval = useCallback(async () => {
    if (!removal || removing) return;
    const sessionVersion = sessionVersionRef.current;
    setRemoving(true);
    try {
      await requestRemoval(removal);
      if (sessionVersion !== sessionVersionRef.current) return;
      if (removal.kind === "message") {
        forgetMedia(removal.messageId);
        setMessages((current) =>
          current.filter(({ id }) => id !== removal.messageId),
        );
      } else clearMessages();
    } catch {
      if (sessionVersion === sessionVersionRef.current)
        showError("La suppression n'a pas pu être confirmée. Réessaie.");
    } finally {
      setRemoving(false);
      setRemoval(null);
    }
  }, [
    clearMessages,
    forgetMedia,
    removal,
    removing,
    sessionVersionRef,
    setMessages,
    showError,
  ]);

  return {
    removal,
    removing,
    askRemoval: setRemoval as (removal: Removal) => void,
    cancelRemoval,
    confirmRemoval,
    discardFailed,
  };
}
