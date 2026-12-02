# Operations

- Work on `main`. A push to `main` deploys production on Vercel; check the
  deployment status, production alias, served SHA and the browser sign-in
  journey after each push.
- Environment: copy `.env.example` to `.env.local` (`DATABASE_URL`,
  `ENCRYPTION_KEY`, `USER1_PASSWORD`, `USER2_PASSWORD`). Production values live
  in Vercel environment variables.
- Schema initialization and idempotent migrations run on the first sign-in
  attempt (`src/lib/db.ts`). Do not trigger it against the real database
  without authorization.
- `/api/wipe` deletes all messages; never call it against production as a
  check.
- Dependabot (`.github/dependabot.yml`) proposes npm updates; keep TypeScript
  and ESLint versions compatible with typescript-eslint and the Next.js
  plugins' peer ranges.
