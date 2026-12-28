import sql from "@/lib/db";

export async function isSessionRevoked(sessionId: string): Promise<boolean> {
  const rows = await sql`
    SELECT 1 FROM revoked_sessions WHERE session_id = ${sessionId}
  `;
  return rows.length > 0;
}

/** A session lives 24 hours, so its revocation can be forgotten afterwards. */
export async function revokeSession(sessionId: string): Promise<void> {
  await sql`DELETE FROM revoked_sessions WHERE expires_at <= NOW()`;
  await sql`
    INSERT INTO revoked_sessions (session_id, expires_at)
    VALUES (${sessionId}, NOW() + INTERVAL '25 hours')
    ON CONFLICT (session_id) DO NOTHING
  `;
}
