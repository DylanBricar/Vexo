import { PGlite } from "@electric-sql/pglite";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

type Query = { text: string; values: unknown[] };

const database = vi.hoisted(() => ({ current: null as unknown as PGlite }));

// The real SQL runs on an in-memory PostgreSQL instead of Neon.
vi.mock("@neondatabase/serverless", () => {
  const toQuery = (
    strings: TemplateStringsArray,
    ...values: unknown[]
  ): Query => ({
    text: strings.reduce((text, part, index) => `${text}$${index}${part}`),
    values,
  });
  const sql = async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const query = toQuery(strings, ...values);
    return (await database.current.query(query.text, query.values)).rows;
  };
  const transaction = (build: (query: typeof toQuery) => Query[]) =>
    database.current.transaction(async (client) => {
      const results: unknown[][] = [];
      for (const { text, values } of build(toQuery))
        results.push((await client.query(text, values)).rows);
      return results;
    });
  return { neon: () => Object.assign(sql, { transaction }), neonConfig: {} };
});

// Loading PostgreSQL and hashing passwords is slow on a busy machine.
vi.setConfig({ hookTimeout: 60_000, testTimeout: 30_000 });

const PASSWORDS = ["participant-numero-1", "participant-numero-2"] as const;

beforeAll(async () => {
  database.current = await PGlite.create();
  vi.stubEnv("DATABASE_URL", "postgresql://test:test@127.0.0.1:5432/test");
  vi.stubEnv("ENCRYPTION_KEY", "0123456789abcdef".repeat(4));
  vi.stubEnv("USER1_PASSWORD", PASSWORDS[0]);
  vi.stubEnv("USER2_PASSWORD", PASSWORDS[1]);
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await database.current.close();
});

describe("parcours réel sur PostgreSQL", () => {
  it("crée le schéma, puis ajoute les sessions révoquées à une base existante", async () => {
    await signIn(PASSWORDS[0]);
    await rows("DROP TABLE revoked_sessions");
    await rows("ALTER TABLE messages DROP COLUMN client_id");
    await rows("UPDATE users SET password = $1 WHERE id = 2", [PASSWORDS[1]]);
    await rows("DELETE FROM login_attempts");
    vi.resetModules();

    const { userId } = await signIn(PASSWORDS[1]);
    expect(userId).toBe(2);
    const [user] = await rows("SELECT password FROM users WHERE id = 2");
    expect(user?.password).toMatch(/^\$argon2id\$/);
    expect(await rows("SELECT * FROM revoked_sessions")).toEqual([]);
  });

  it("chiffre les messages et refuse de modifier un avis système", async () => {
    const { cookie } = await signIn(PASSWORDS[1]);
    const { PATCH, POST } = await import("@/app/api/messages/route");
    const body = { content: "Bonjour", clientId: "a".repeat(32) };
    const sent = await POST(call(cookie, "POST", body));
    const retried = await POST(call(cookie, "POST", body));
    expect(sent.status).toBe(201);
    expect((await retried.json()).message.id).toBe(
      (await sent.json()).message.id,
    );
    const notice = await POST(
      call(cookie, "POST", { content: "x", mediaType: "system" }),
    );
    const { message } = await notice.json();

    const [stored] = await rows("SELECT content FROM messages LIMIT 1");
    expect(stored?.content).not.toContain("Bonjour");
    const edit = { messageId: message.id, content: "Autre texte" };
    expect((await PATCH(call(cookie, "PATCH", edit))).status).toBe(404);
  });

  it("masque pour le second participant et supprime pour le premier", async () => {
    const second = await signIn(PASSWORDS[1]);
    const first = await signIn(PASSWORDS[0]);
    const { POST: clear } = await import("@/app/api/messages/clear/route");

    await clear(call(second.cookie, "POST", {}));
    expect(await visibleCount(second.cookie)).toBe(0);
    expect(await visibleCount(first.cookie)).toBe(2);
    await clear(call(first.cookie, "POST", {}));
    expect(await rows("SELECT * FROM messages")).toEqual([]);
  });

  it("rend un ancien cookie inutilisable sans fermer les autres sessions", async () => {
    await rows("DELETE FROM login_attempts");
    const phone = await signIn(PASSWORDS[0]);
    const laptop = await signIn(PASSWORDS[0]);
    const { POST: disconnect } = await import("@/app/api/disconnect/route");
    const { GET: stream } = await import("@/app/api/messages/stream/route");
    const open = await stream(call(phone.cookie, "GET"));
    const reader = open.body!.getReader();
    await reader.read();

    expect((await disconnect(call(phone.cookie, "POST", {}))).status).toBe(200);
    expect((await stream(call(phone.cookie, "GET"))).status).toBe(401);
    expect(await visibleCount(phone.cookie)).toBeNull();
    expect(await visibleCount(laptop.cookie)).toBe(1);
    while (!(await reader.read()).done);
  });

  it("limite les essais même entrecoupés de connexions réussies", async () => {
    await rows("DELETE FROM login_attempts");
    for (let attempt = 0; attempt < 5; attempt++)
      await signIn(attempt % 2 ? PASSWORDS[0] : "mauvais mot de passe");
    expect((await signIn(PASSWORDS[0])).status).toBe(429);
  });
});

async function rows(text: string, values: unknown[] = []) {
  return (await database.current.query<Record<string, unknown>>(text, values))
    .rows;
}

async function signIn(password: string) {
  const { POST } = await import("@/app/api/auth/route");
  const response = await POST(call("", "POST", { password }));
  const { userId } = await response.json();
  const cookie = response.headers.get("set-cookie")?.split(";")[0] ?? "";
  return { status: response.status, userId, cookie };
}

async function visibleCount(cookie: string): Promise<number | null> {
  const { GET } = await import("@/app/api/messages/route");
  const response = await GET(call(cookie, "GET"));
  return response.ok ? (await response.json()).messages.length : null;
}

function call(cookie: string, method: string, body?: unknown) {
  return new NextRequest("https://vexo.example/api", {
    method,
    headers: { cookie },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
