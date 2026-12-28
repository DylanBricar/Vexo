import type { NextRequest, NextResponse } from "next/server";
import { generateToken, verifyToken, type SessionToken } from "@/lib/crypto";
import { isSessionRevoked } from "@/lib/session-store";

export const SESSION_COOKIE_NAME = "vexo_session";
const SESSION_MAX_AGE_SECONDS = 24 * 60 * 60;

export async function getAuthenticatedSession(
  request: NextRequest,
): Promise<SessionToken | null> {
  const cookieToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = cookieToken ? verifyToken(cookieToken) : null;
  if (!session || (await isSessionRevoked(session.sessionId))) return null;
  return session;
}

export async function getAuthenticatedUserId(
  request: NextRequest,
): Promise<number | null> {
  return (await getAuthenticatedSession(request))?.userId ?? null;
}

export function setSessionCookie(response: NextResponse, userId: number): void {
  response.cookies.set(SESSION_COOKIE_NAME, generateToken(userId), {
    httpOnly: true,
    maxAge: SESSION_MAX_AGE_SECONDS,
    path: "/",
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    maxAge: 0,
    path: "/",
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
  });
}

export function isTrustedMutation(request: NextRequest): boolean {
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;

  const origin = request.headers.get("origin");
  if (!origin) return true;

  try {
    return new URL(origin).origin === request.nextUrl.origin;
  } catch {
    return false;
  }
}
