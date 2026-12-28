# Vexo

Private two-person chat: text and media are encrypted (AES-256-GCM) before
storage, and an SSE stream syncs messages, read state, presence and typing.
Next.js 16 App Router, React 19, strict TypeScript, Tailwind CSS 4 with Base UI
primitives, Neon PostgreSQL. Node.js 24, npm 12.0.2. Private project of the
repository owner, deployed on Vercel.

## Commands

| Task                       | Command                                      |
| -------------------------- | -------------------------------------------- |
| Install                    | `npm ci`                                     |
| Dev server                 | `npm run dev`                                |
| Format check               | `npm run format:check`                       |
| Lint / type-check          | `npm run lint`, `npm run typecheck`          |
| Unit and integration tests | `npm test` (Vitest), `npm run test:coverage` |
| Browser tests (Playwright) | `npm run test:e2e`                           |
| Production build           | `npm run build`                              |
| Dependency audit           | `npm audit`                                  |

Run all of them before committing an application change.

## Critical rules

- A push to `main` triggers the production Vercel deployment. After a push,
  verify the deployment status, the production alias and the SHA actually
  served, and the sign-in journey, before claiming success.
- For sign-in, session, message access, retention or streaming changes, apply
  `security-review`: verify conversation ownership on normal API and SSE
  routes, refusal without writes, and normal delivery with isolated fixtures.
- Keep private conversations out of public indexing, logs and release
  artifacts; do not add sitemaps, structured data or SEO content.
- Never change `ENCRYPTION_KEY` without a controlled rotation, and never
  publish it: old messages would become unreadable and sessions invalid.
- The first sign-in initializes or migrates the schema: never exercise it
  against the real database during cleanup or tests.
- Do not silently change the ephemeral deletion behavior.
- Parameterized Neon tagged templates for every SQL query; validate input at
  API boundaries; never expose session tokens to client JavaScript or URLs.
- Use conventional commits.

## Where to look

| Topic                       | File                                                                         | Read when                          |
| --------------------------- | ---------------------------------------------------------------------------- | ---------------------------------- |
| Shared engineering baseline | [docs/agents/engineering-standards.md](docs/agents/engineering-standards.md) | Any code change                    |
| Architecture and UI rules   | [docs/agents/architecture.md](docs/agents/architecture.md)                   | Chat UI, hooks, API routes, schema |
| Security boundaries         | [docs/agents/security.md](docs/agents/security.md)                           | Auth, sessions, CSP, SQL, crypto   |
| Testing                     | [docs/agents/testing.md](docs/agents/testing.md)                             | Writing or running tests           |
| Operations and delivery     | [docs/agents/operations.md](docs/agents/operations.md)                       | Env, deployment, database          |
| Known debt                  | [docs/agents/known-debt.md](docs/agents/known-debt.md)                       | Before refactors or adding tests   |
| Human overview and setup    | [README.md](README.md)                                                       | Local setup                        |

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
