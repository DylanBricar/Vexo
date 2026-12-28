import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as disconnect } from "./disconnect/route";
import { POST as clear } from "./messages/clear/route";
import { GET as readMedia } from "./messages/media/route";
import { POST as updatePresence } from "./presence/route";
import { POST as wipe } from "./wipe/route";

const mocks = vi.hoisted(() => ({
  sql: vi.fn(),
  decryptOrNull: vi.fn(),
  verifyToken: vi.fn(),
  isSessionRevoked: vi.fn(),
  revokeSession: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  default: Object.assign(mocks.sql, {
    transaction: (build: (query: typeof mocks.sql) => Promise<unknown>[]) =>
      Promise.all(build(mocks.sql)),
  }),
}));
vi.mock("@/lib/crypto", () => ({
  decryptOrNull: mocks.decryptOrNull,
  encrypt: (value: string) => `encrypted:${value}`,
  generateToken: vi.fn(),
  verifyToken: mocks.verifyToken,
}));
vi.mock("@/lib/session-store", () => ({
  isSessionRevoked: mocks.isSessionRevoked,
  revokeSession: mocks.revokeSession,
}));

const ORIGIN = "https://vexo.example";
const mutations = [
  ["disconnect", disconnect, 401],
  ["messages/clear", clear, 401],
  ["presence", updatePresence, 401],
  ["wipe", wipe, 403],
] as const;

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  mocks.sql.mockReset().mockResolvedValue([]);
  mocks.decryptOrNull.mockReset().mockImplementation((value) => value);
  mocks.isSessionRevoked.mockReset().mockResolvedValue(false);
  mocks.revokeSession.mockReset().mockResolvedValue(undefined);
  signInAs(1);
});

describe.each(mutations)("POST /api/%s", (path, handler, refusal) => {
  it("refuse une origine tierce sans rien écrire", async () => {
    const response = await handler(
      post(path, {}, { origin: "https://evil.example" }),
    );
    expect(response.status).toBe(403);
    expect(mocks.sql).not.toHaveBeenCalled();
  });

  it("refuse une session absente ou révoquée sans rien écrire", async () => {
    mocks.isSessionRevoked.mockResolvedValue(true);
    expect((await handler(post(path, {}))).status).toBe(refusal);
    mocks.verifyToken.mockReturnValue(null);
    expect((await handler(post(path, {}))).status).toBe(refusal);
    expect(mocks.sql).not.toHaveBeenCalled();
    expect(mocks.revokeSession).not.toHaveBeenCalled();
  });

  it("masque les erreurs internes", async () => {
    mocks.sql.mockRejectedValue(new Error("secret de la base"));
    const response = await handler(
      post(path, { isTyping: false, isTabVisible: true }),
    );
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("secret");
  });
});

describe("effet des routes de conversation", () => {
  it("ferme la session et supprime les messages lus au départ", async () => {
    mocks.sql.mockResolvedValue([{ label: "Utilisateur 1" }]);
    const response = await disconnect(post("disconnect", {}));

    expect(response.status).toBe(200);
    expect(mocks.revokeSession).toHaveBeenCalledWith("session-1");
    expect(response.headers.get("set-cookie")).toMatch(/Max-Age=0/i);
    expect(statements()).toContainEqual(
      expect.stringMatching(/DELETE FROM messages WHERE is_read = TRUE/),
    );
  });

  it("supprime tout pour le premier participant et masque pour le second", async () => {
    await clear(post("messages/clear", {}));
    expect(statements()).toEqual(["DELETE FROM messages"]);

    mocks.sql.mockClear();
    signInAs(2);
    await clear(post("messages/clear", {}));
    expect(statements()).toHaveLength(1);
    expect(statements()[0]).toMatch(/^INSERT INTO message_hidden_for/);
  });

  it("réserve le nettoyage complet au premier participant", async () => {
    signInAs(2);
    expect((await wipe(post("wipe", {}))).status).toBe(403);
    expect(mocks.sql).not.toHaveBeenCalled();
    signInAs(1);
    expect((await wipe(post("wipe", {}))).status).toBe(200);
    expect(statements()[0]).toBe("DELETE FROM messages");
  });

  it("n'accepte qu'une présence bien formée", async () => {
    const invalid = post("presence", { isTyping: "oui", isTabVisible: true });
    expect((await updatePresence(invalid)).status).toBe(400);
    expect(mocks.sql).not.toHaveBeenCalled();

    const valid = post("presence", { isTyping: true, isTabVisible: true });
    expect((await updatePresence(valid)).status).toBe(200);
    expect(mocks.sql).toHaveBeenCalledTimes(1);
  });
});

describe("GET /api/messages/media", () => {
  it.each(["", "0", "-1", "1.5", "abc"])(
    "refuse l'identifiant « %s »",
    async (id) => {
      expect((await readMedia(media(id))).status).toBe(400);
      expect(mocks.sql).not.toHaveBeenCalled();
    },
  );

  it("renvoie le média visible et signale un média absent ou illisible", async () => {
    mocks.sql.mockResolvedValue([{ media: "data:image/png;base64,aGk=" }]);
    const response = await readMedia(media("7"));
    await expect(response.json()).resolves.toEqual({
      media: "data:image/png;base64,aGk=",
    });

    mocks.decryptOrNull.mockImplementation(() => {
      throw new Error("authentification impossible");
    });
    expect((await readMedia(media("7"))).status).toBe(500);

    mocks.sql.mockResolvedValue([]);
    expect((await readMedia(media("7"))).status).toBe(404);
  });

  it("refuse une session absente", async () => {
    mocks.verifyToken.mockReturnValue(null);
    expect((await readMedia(media("7"))).status).toBe(401);
    expect(mocks.sql).not.toHaveBeenCalled();
  });
});

function signInAs(userId: number) {
  mocks.verifyToken.mockReturnValue({ userId, sessionId: `session-${userId}` });
}

function statements(): string[] {
  return mocks.sql.mock.calls.map(([strings]) =>
    (strings as string[]).join("?").replace(/\s+/g, " ").trim(),
  );
}

function post(
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
) {
  return new NextRequest(`${ORIGIN}/api/${path}`, {
    method: "POST",
    headers: { cookie: "vexo_session=token", ...headers },
    body: JSON.stringify(body),
  });
}

function media(id: string) {
  return new NextRequest(`${ORIGIN}/api/messages/media?id=${id}`, {
    headers: { cookie: "vexo_session=token" },
  });
}
