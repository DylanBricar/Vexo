# Architecture

| Path                               | Role                                                                            |
| ---------------------------------- | ------------------------------------------------------------------------------- |
| `src/app/page.tsx`                 | Client entry point                                                              |
| `src/components/chat/`             | Login, header, message list, composer, chat screen                              |
| `src/components/ui/`               | Base UI primitives (button, card, input, scroll area)                           |
| `src/hooks/useChat.ts`             | Session and composition of the hooks below                                      |
| `src/hooks/chat/`                  | Stream and presence, messages, draft, sending, removal, scroll, theme, notices  |
| `src/lib/session-store.ts`         | Revoked sessions                                                                |
| `src/app/api/auth/`                | Sign-in and HttpOnly session cookie                                             |
| `src/app/api/messages/`            | History, send, edit and hide; `media/` and `clear/` subroutes                   |
| `src/app/api/messages/stream/`     | SSE stream without concurrent polling (`supportsCancellation` in `vercel.json`) |
| `src/app/api/presence/`            | Presence and typing                                                             |
| `src/app/api/disconnect/`, `wipe/` | Leave the conversation (ephemeral deletion); user-1-only message wipe           |
| `src/lib/db.ts`                    | Neon connection and idempotent schema initialization/migration                  |
| `src/lib/crypto.ts`                | AES-256-GCM encryption and signed session tokens                                |
| `src/lib/session.ts`               | Cookie authentication and same-origin mutation checks                           |
| `src/lib/rate-limit.ts`            | Login attempt limits stored in PostgreSQL, consistent across Vercel instances   |
| `src/lib/message-*.ts`             | Message formatting, validation and stream helpers                               |
| `src/proxy.ts`                     | Per-request nonce and strict CSP for pages                                      |

## Behavior to preserve

- Optimistic sends and non-overlapping SSE polling.
- Read messages are deleted when a participant leaves the conversation
  (existing ephemeral policy). Do not change it silently.
- Every removal is confirmed. User 1 deletes for both people, user 2 only hides
  for themselves: `src/lib/removal-text.ts` must match the server behavior.
- A failed send stays in the conversation with its text and media. `client_id`
  makes a retry return the stored message instead of a duplicate.
- New messages scroll the list only when the reader is already at the bottom.
- The sign-in field is available immediately; the UI stays focused on the
  conversation.
- Message timestamps are deterministic Belgian dates formatted through
  `src/lib/message-format.ts`.
- Mobile controls are at least 24 by 24 CSS pixels; browser zoom stays
  enabled.
- No inline styles without updating the strict CSP design.
