import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";

const cryptoMocks = vi.hoisted(() => ({
  generateToken: vi.fn((userId: number) => `${userId}:token`),
  verifyToken: vi.fn((token: string) => ({
    userId: token.startsWith("2:") ? 2 : 1,
    sessionId: "session-id",
  })),
}));

const isSessionRevoked = vi.hoisted(() => vi.fn());

vi.mock("@/lib/crypto", () => cryptoMocks);
vi.mock("@/lib/session-store", () => ({ isSessionRevoked }));

import {
  clearSessionCookie,
  getAuthenticatedUserId,
  isTrustedMutation,
  setSessionCookie,
} from "./session";

describe("session", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isSessionRevoked.mockResolvedValue(false);
  });

  it("refuse une session déjà fermée", async () => {
    isSessionRevoked.mockResolvedValue(true);
    const request = new NextRequest("https://vexo.example/api/messages", {
      headers: { cookie: "vexo_session=1%3Acookie" },
    });

    await expect(getAuthenticatedUserId(request)).resolves.toBeNull();
    expect(isSessionRevoked).toHaveBeenCalledWith("session-id");
  });

  it("préfère le cookie HttpOnly au header Bearer", async () => {
    const request = new NextRequest("https://vexo.example/api/messages", {
      headers: {
        authorization: "Bearer 1:header",
        cookie: "vexo_session=2%3Acookie",
      },
    });

    await expect(getAuthenticatedUserId(request)).resolves.toBe(2);
    expect(cryptoMocks.verifyToken).toHaveBeenCalledWith("2:cookie");
  });

  it("refuse les tokens Bearer et les requêtes anonymes", async () => {
    await expect(
      getAuthenticatedUserId(
        new NextRequest("https://vexo.example", {
          headers: { authorization: "Bearer 1:header" },
        }),
      ),
    ).resolves.toBeNull();
    await expect(
      getAuthenticatedUserId(new NextRequest("https://vexo.example")),
    ).resolves.toBeNull();
  });

  it("pose puis efface un cookie de session strict", () => {
    const response = NextResponse.json({ ok: true });
    setSessionCookie(response, 1);
    expect(response.headers.get("set-cookie")).toMatch(
      /HttpOnly.*SameSite=Strict/i,
    );

    const logoutResponse = NextResponse.json({ ok: true });
    clearSessionCookie(logoutResponse);
    expect(logoutResponse.headers.get("set-cookie")).toMatch(/Max-Age=0/i);
  });

  it("refuse les mutations cross-site ou avec une origine différente", () => {
    expect(
      isTrustedMutation(
        new NextRequest("https://vexo.example/api/messages", {
          headers: { "sec-fetch-site": "cross-site" },
        }),
      ),
    ).toBe(false);
    expect(
      isTrustedMutation(
        new NextRequest("https://vexo.example/api/messages", {
          headers: { origin: "https://evil.example" },
        }),
      ),
    ).toBe(false);
    expect(
      isTrustedMutation(
        new NextRequest("https://vexo.example/api/messages", {
          headers: { origin: "https://vexo.example" },
        }),
      ),
    ).toBe(true);
    expect(
      isTrustedMutation(new NextRequest("https://vexo.example/api/messages")),
    ).toBe(true);
  });
});
