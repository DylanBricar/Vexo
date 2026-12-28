import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { ChatServer, complete } from "./chat-server";

const PIXEL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

test("supprimer demande confirmation et annonce l'effet réel", async ({
  page,
}) => {
  const server = new ChatServer(page);
  await server.open();
  const trigger = page.getByRole("button", {
    name: "Supprimer la conversation pour vous deux",
  });

  await trigger.click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("définitivement pour vous deux");
  await expect(dialog.getByRole("button", { name: "Annuler" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  expect(server.count("POST", "/api/messages/clear")).toBe(0);
  await expect(page.getByText("Bonjour")).toBeVisible();

  await trigger.click();
  server.rows = [];
  await dialog.getByRole("button", { name: "Tout supprimer" }).click();
  await expect(page.getByText("Aucun message")).toBeVisible();
  expect(server.count("POST", "/api/messages/clear")).toBe(1);
});

test("le second participant ne fait que masquer pour lui", async ({ page }) => {
  const server = new ChatServer(page, 2);
  await server.open();

  await expect(
    page.getByRole("button", { name: "Nettoyer la base de données" }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Masquer la conversation pour toi" })
    .click();
  await expect(page.getByRole("alertdialog")).toContainText(
    "L'autre personne les verra toujours",
  );
});

test("un envoi refusé garde les deux textes et peut être relancé", async ({
  page,
}) => {
  const server = new ChatServer(page);
  let releaseFailure = () => {};
  const failure = new Promise<void>((resolve) => (releaseFailure = resolve));
  server.onSend = async (route) => {
    await failure;
    await route.fulfill({ status: 500, json: { error: "Serveur occupé" } });
  };
  await server.open();

  const composer = page.getByPlaceholder("Message...");
  await composer.fill("Premier texte");
  await composer.press("Enter");
  await composer.fill("Deuxième texte");
  releaseFailure();

  const alert = page.getByRole("article").getByRole("alert");
  await expect(alert).toContainText("Serveur occupé");
  await expect(page.getByText("Premier texte")).toBeVisible();
  await expect(composer).toHaveValue("Deuxième texte");

  server.onSend = (route) => server.accept(route);
  await alert.getByRole("button", { name: "Réessayer" }).click();
  await expect(alert).toHaveCount(0);
  await expect(page.getByText("Premier texte")).toHaveCount(1);
});

test("annuler une réponse ou une modification rend le brouillon", async ({
  page,
}) => {
  const server = new ChatServer(page);
  server.rows.push({ id: 2, sender_id: 1, content: "Mon message" });
  await server.open();
  const composer = page.locator("#message-composer");
  await composer.fill("Brouillon");

  const mine = page.getByRole("article").filter({ hasText: "Mon message" });
  await mine.hover();
  await mine.getByRole("button", { name: "Répondre" }).click();
  await page.getByRole("button", { name: "Annuler la réponse" }).click();
  await expect(composer).toHaveValue("Brouillon");

  await mine.hover();
  await mine.getByRole("button", { name: "Modifier" }).click();
  await expect(composer).toHaveValue("Mon message");
  await page.getByRole("button", { name: "Annuler la modification" }).click();
  await expect(composer).toHaveValue("Brouillon");
});

test("un nouveau message ne déplace pas la lecture en cours", async ({
  page,
}) => {
  const server = new ChatServer(page);
  server.rows = Array.from({ length: 40 }, (_, index) => ({
    id: index + 1,
    sender_id: 2,
    content: `Message ${index + 1}`,
  }));
  await server.open();
  const viewport = page.locator("[data-slot='scroll-area-viewport']");
  await expect(page.getByText("Message 40", { exact: true })).toBeInViewport();
  await viewport.evaluate((element) => element.scrollTo({ top: 0 }));
  await expect(page.getByText("Message 1", { exact: true })).toBeInViewport();

  server.rows.push({ id: 41, sender_id: 2, content: "Dernière nouvelle" });
  const jump = page.getByRole("button", { name: "Nouveaux messages" });
  await expect(jump).toBeVisible();
  expect(await viewport.evaluate((element) => element.scrollTop)).toBe(0);
  await jump.click();
  await expect(
    page.getByText("Dernière nouvelle", { exact: true }),
  ).toBeInViewport();
  await expect(jump).toBeHidden();
});

test("la photo décodée après coup garde la fin de la liste visible", async ({
  page,
}) => {
  const server = new ChatServer(page);
  server.rows = Array.from({ length: 30 }, (_, index) => ({
    id: index + 1,
    sender_id: 2,
    content: `Message ${index + 1}`,
  }));
  await server.open();
  const last = page.getByText("Message 30", { exact: true });
  await expect(last).toBeInViewport();
  await page.setViewportSize({ width: 1280, height: 420 });
  await expect(last).toBeInViewport();
  await page.getByRole("log").evaluate((log) => {
    (log.children[3] as HTMLElement).style.minHeight = "500px";
  });
  await expect(last).toBeInViewport();
});

test("charger l'historique ne déplace pas la lecture et finit vraiment", async ({
  page,
}) => {
  const server = new ChatServer(page);
  const all = Array.from({ length: 60 }, (_, index) => ({
    id: index + 1,
    sender_id: 2,
    content: `Message ${index + 1}`,
  }));
  server.rows = all.slice(10);
  server.hasMore = true;
  await server.open();
  await page.route("**/api/messages?before=11", (route) =>
    route.fulfill({
      json: { messages: all.slice(0, 10).map(complete), hasMore: false },
    }),
  );
  const viewport = page.locator("[data-slot='scroll-area-viewport']");
  await viewport.evaluate((element) => element.scrollTo({ top: 0 }));
  const more = page.getByRole("button", { name: /messages précédents/ });
  await more.click();
  await expect(page.getByText("Message 11", { exact: true })).toBeInViewport();
  await expect(more).toHaveCount(0);
  const reconnections = server.count("GET", "/api/messages/stream");
  await expect
    .poll(() => server.count("GET", "/api/messages/stream"))
    .toBeGreaterThan(reconnections);
  await expect(more).toHaveCount(0);
  await expect(page.getByText("Message 1", { exact: true })).toHaveCount(1);
});

test.describe("grand écran tactile", () => {
  test.use({ hasTouch: true, isMobile: true });

  test("les actions restent visibles", async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await new ChatServer(page).open();
    const opacity = await page
      .getByRole("button", { name: "Répondre" })
      .evaluate((button) => getComputedStyle(button.parentElement!).opacity);
    expect(opacity).toBe("1");
  });
});

test("les messages supprimés ailleurs disparaissent aussi ici", async ({
  page,
}) => {
  const server = new ChatServer(page);
  await server.open();
  server.rows = [
    {
      id: 9,
      sender_id: 2,
      content: "Camille a quitté la conversation",
      media_type: "system",
    },
  ];

  await expect(
    page.getByText("Camille a quitté la conversation"),
  ).toBeVisible();
  await expect(page.getByText("Bonjour")).toHaveCount(0);
});

test("une base injoignable est annoncée puis la présence revient", async ({
  page,
}) => {
  const server = new ChatServer(page);
  await server.open();
  await expect(page.getByText("Camille en ligne")).toBeVisible();
  server.isAvailable = false;
  await expect(page.getByText(/Connexion perdue/)).toBeVisible();
  server.isAvailable = true;
  await expect(page.getByText("Camille en ligne")).toBeVisible();
});

test("un média en échec se recharge et changer d'onglet n'accuse personne", async ({
  page,
}) => {
  const server = new ChatServer(page, 2);
  server.rows = [
    {
      id: 1,
      sender_id: 1,
      content: null,
      has_media: true,
      media_type: "image",
    },
  ];
  let isMediaBroken = true;
  await server.open();
  await page.route("**/api/messages/media*", (route) =>
    isMediaBroken
      ? route.fulfill({ status: 500, json: { error: "Échec" } })
      : route.fulfill({ json: { media: PIXEL } }),
  );
  await page.reload();
  await page.getByPlaceholder("Mot de passe").fill("correct-password");
  await page.getByRole("button", { name: "Entrer" }).click();

  await expect(page.getByText("Média indisponible")).toBeVisible();
  isMediaBroken = false;
  await page.getByRole("button", { name: "Réessayer" }).click();
  await page.getByRole("button", { name: "Agrandir l'image" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      value: "hidden",
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(200);
  expect(server.count("POST", "/api/messages")).toBe(0);
});

test("un mot de passe refusé rend le champ prêt à corriger", async ({
  page,
}) => {
  await page.route("**/api/auth", (route) =>
    route.fulfill({ status: 401, json: { error: "Mot de passe incorrect" } }),
  );
  await page.goto("/");
  const field = page.getByPlaceholder("Mot de passe");
  await field.fill("mauvais");
  await page.getByRole("button", { name: "Entrer" }).click();
  await expect(page.locator("#login-error")).toHaveText(
    "Mot de passe incorrect",
  );
  await expect(field).toBeFocused();
});

test("le thème suit le système puis le choix enregistré", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const html = page.locator("html");
  await expect(html).not.toHaveClass(/dark/);
  await page.getByRole("button", { name: "Activer le mode sombre" }).click();
  await expect(html).toHaveClass(/dark/);
  await page.reload();
  await expect(html).toHaveClass(/dark/);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`téléphone, thème ${colorScheme} : lisible, sans bouton sur le texte`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.setViewportSize({ width: 360, height: 740 });
    const server = new ChatServer(page);
    server.rows = [
      { id: 1, sender_id: 2, content: "Un message assez long ".repeat(4) },
      { id: 2, sender_id: 1, content: "Ok", is_read: true, reply_to: 1 },
      { id: 3, sender_id: 2, content: "Court", reply_to: 2 },
      { id: 4, sender_id: 2, content: "Avis", media_type: "system" },
    ];
    server.onSend = (route) =>
      route.fulfill({ status: 500, json: { error: "Serveur occupé" } });
    await server.open();
    await page.getByPlaceholder("Message...").fill("Raté");
    await page.getByRole("button", { name: "Envoyer le message" }).click();
    await expect(page.getByText("Serveur occupé")).toBeVisible();

    const covered = await page.getByRole("article").evaluateAll(
      (rows) =>
        rows.flatMap((row) => {
          const text = row
            .querySelector("p.text-base")
            ?.getBoundingClientRect();
          return [...row.querySelectorAll("button")].filter((button) => {
            const box = button.getBoundingClientRect();
            return (
              text &&
              box.left < text.right &&
              box.right > text.left &&
              box.top < text.bottom &&
              box.bottom > text.top
            );
          });
        }).length,
    );
    expect(covered).toBe(0);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    await page.getByRole("button", { name: "Nettoyer la base" }).click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
}
