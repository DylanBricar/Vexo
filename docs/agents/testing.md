# Testing

- Vitest: co-located `*.test.ts` files in `src/` (API routes for auth,
  messages and stream; crypto, session, message format, stream and
  validation). Run `npm test`, coverage with `npm run test:coverage`.
- `src/app/api/conversation-routes.test.ts` covers disconnect, clear, wipe,
  presence and media.
- Playwright: `tests/e2e/conversation.spec.ts` covers removal confirmation,
  failed sends, drafts, scroll, outages and both themes on a phone;
  `tests/e2e/chat.spec.ts` covers the immediately available
  sign-in field, optimistic send with a slowed API, the full date, the mobile
  viewport and automatable WCAG checks. Browser tests use simulated routes
  from the harness, never the real database.
- CI (`.github/workflows/quality.yml`): npm 12.0.2, `npm ci`, format check,
  lint, typecheck, coverage, build, then Playwright.
- Tests use isolated data and no real connection. Local checks, CI, the
  Vercel deployment and an observed sign-in are separate evidence.
