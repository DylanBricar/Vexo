import { expect, type Page, type Route } from "@playwright/test";

type Row = {
  id: number;
  sender_id: number;
  content: string | null;
  has_media?: boolean;
  media_type?: string | null;
  is_read?: boolean;
  reply_to?: number | null;
  edited?: boolean;
};

/** Simulated API: the tests never reach a real database. */
export class ChatServer {
  rows: Row[] = [{ id: 1, sender_id: 2, content: "Bonjour" }];
  hasMore = false;
  isAvailable = true;
  readonly calls: { method: string; path: string; body: unknown }[] = [];
  onSend: (route: Route) => Promise<void> = (route) => this.accept(route);

  constructor(
    private readonly page: Page,
    private readonly userId = 1,
  ) {}

  async open() {
    const { page } = this;
    await page.route("**/api/**", (route) => this.answer(route));
    await page.goto("/");
    await page.getByPlaceholder("Mot de passe").fill("correct-password");
    await page.getByRole("button", { name: "Entrer" }).click();
    await expect(page.getByPlaceholder("Message...")).toBeVisible();
    await expect(page.getByRole("article").first()).toBeVisible();
  }

  count(method: string, path: string) {
    return this.calls.filter(
      (call) => call.method === method && call.path === path,
    ).length;
  }

  accept(route: Route) {
    const { content } = route.request().postDataJSON();
    const row = { id: this.rows.length + 1, sender_id: this.userId, content };
    this.rows = [...this.rows, row];
    return route.fulfill({ status: 201, json: { message: complete(row) } });
  }

  private async answer(route: Route) {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    this.calls.push({ method, path, body: request.postData() });
    if (path === "/api/auth")
      return route.fulfill({
        json: { userId: this.userId, label: `Utilisateur ${this.userId}` },
      });
    if (path === "/api/messages/stream")
      return route.fulfill({
        contentType: "text/event-stream",
        body: this.isAvailable
          ? event("messages", {
              messages: this.rows.map(complete),
              hasMore: this.hasMore,
            }) +
            event("presence", {
              otherOnline: true,
              otherTyping: false,
              otherLabel: "Camille",
            })
          : event("unavailable", {}),
      });
    if (path === "/api/messages" && method === "POST")
      return this.onSend(route);
    return route.fulfill({ json: { ok: true } });
  }
}

function event(name: string, data: unknown) {
  return `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
}

export function complete(row: Row) {
  return {
    media: null,
    media_type: null,
    is_read: false,
    created_at: "2026-08-05T13:20:00Z",
    reply_to: null,
    edited: false,
    ...row,
  };
}
