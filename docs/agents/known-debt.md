# Known debt

## Oversized files

| Lines | File                   |
| ----: | ---------------------- |
|   847 | `src/hooks/useChat.ts` |

Split along responsibilities (sending, stream, presence) when touched.

## Areas without tests

- API routes `disconnect`, `wipe`, `presence`, `messages/clear` and
  `messages/media`.
- `src/lib/db.ts` schema initialization and `src/lib/rate-limit.ts`.
- `useChat.ts` is exercised only through Playwright.

## Delete candidates

None pending.
