import type { Message } from "@/types";

/**
 * The stream sends the latest window of messages. `hasMore` tells whether older
 * ones still exist: without it, any older message kept here was deleted. After
 * a long absence the window no longer touches the loaded messages: they are
 * dropped rather than shown with an invisible gap, and can be loaded again.
 */
export function mergeStreamMessages(
  current: Message[],
  incoming: Message[],
  hasMore: boolean,
): Message[] {
  const incomingIds = new Set(incoming.map((message) => message.id));
  const oldestIncomingId = incoming[0]?.id;
  const touchesHistory = current.some(
    (message) => !message.localOnly && incomingIds.has(message.id),
  );
  const loadedHistory =
    oldestIncomingId === undefined || !hasMore || !touchesHistory
      ? []
      : current.filter(
          (message) =>
            message.id > 0 &&
            message.id < oldestIncomingId &&
            !incomingIds.has(message.id) &&
            !message.localOnly,
        );
  const newestIncomingId = incoming.at(-1)?.id ?? 0;
  const localOnly = current.filter(
    (message) =>
      message.localOnly &&
      !incomingIds.has(message.id) &&
      (message.id < 0 || message.id > newestIncomingId),
  );

  return [...loadedHistory, ...incoming, ...localOnly];
}
