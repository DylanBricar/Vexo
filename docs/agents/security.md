# Security

- Sessions: signed tokens (`src/lib/crypto.ts`) in an HttpOnly cookie
  (`vexo_session`, `src/lib/session.ts`). Never expose them to client
  JavaScript or query strings.
- Mutations require `isTrustedMutation` (same-origin check) and an
  authenticated user; message access is limited to the conversation's two
  users on normal API and SSE routes. `/api/wipe` is restricted to user 1.
- Login attempts are rate limited in PostgreSQL (`login_attempts`).
- Every SQL query uses parameterized Neon tagged templates.
- Validate request input at API boundaries (`message-validation.ts`,
  `request-body.ts`).
- The page CSP uses a per-request nonce and `strict-dynamic`
  (`src/proxy.ts`); inline styles require updating that design.
- Every response sends a no-index `X-Robots-Tag`; `robots.txt` refuses known
  AI training crawlers. Keep conversations out of indexing, logs and
  artifacts.
- `ENCRYPTION_KEY` is exactly 64 hex characters; rotation needs a controlled
  procedure. `USER1_PASSWORD`/`USER2_PASSWORD` (12+ characters) are only used
  when the users are first created. Secrets live in Vercel environment
  variables and a local `.env.local`, never in Git or logs.
- Use `security-review` for sign-in, session, access, retention or streaming
  changes, with isolated fixtures.
