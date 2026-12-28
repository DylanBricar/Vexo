import { describe, expect, it } from "vitest";
import { mergeStreamMessages } from "@/lib/message-stream";
import type { Message } from "@/types";

const message = (id: number, extra: Partial<Message> = {}): Message => ({
  id,
  sender_id: 1,
  content: `Message ${id}`,
  media: null,
  media_type: null,
  is_read: false,
  created_at: "2026-08-05T15:20:00Z",
  reply_to: null,
  edited: false,
  ...extra,
});

describe("mergeStreamMessages", () => {
  it("conserve l'historique charge quand le flux rafraichit sa fenetre", () => {
    const current = [message(1), message(2), message(3)];
    const incoming = [message(2, { edited: true }), message(3), message(4)];
    const result = mergeStreamMessages(current, incoming, true);

    expect(result.map(({ id }) => id)).toEqual([1, 2, 3, 4]);
    expect(result[1].edited).toBe(true);
  });

  it("garde un envoi optimiste jusqu'a sa confirmation", () => {
    const optimistic = message(-1, { localOnly: true, pending: true });

    expect(
      mergeStreamMessages([message(2), optimistic], [message(2)], false),
    ).toEqual([message(2), optimistic]);
  });

  it("retire la copie locale lorsqu'un message confirme arrive", () => {
    const confirmed = message(3);
    const localCopy = message(3, { localOnly: true });

    expect(
      mergeStreamMessages(
        [message(2), localCopy],
        [message(2), confirmed],
        true,
      ),
    ).toEqual([message(2), confirmed]);
  });

  it("ne laisse aucun trou invisible après une longue absence", () => {
    const current = [message(1), message(2)];
    const incoming = [message(60), message(61)];

    expect(mergeStreamMessages(current, incoming, true)).toEqual(incoming);
  });

  it("retire les messages supprimés sur le serveur", () => {
    const current = [message(1), message(2), message(3, { localOnly: true })];
    const departureNotice = message(4, { media_type: "system" });

    expect(mergeStreamMessages(current, [departureNotice], false)).toEqual([
      departureNotice,
    ]);
    expect(mergeStreamMessages(current.slice(0, 2), [], false)).toEqual([]);
  });

  it("garde un envoi confirmé que le flux n'a pas encore vu", () => {
    const confirmed = message(5, { localOnly: true });

    expect(mergeStreamMessages([confirmed], [message(4)], false)).toEqual([
      message(4),
      confirmed,
    ]);
  });
});
