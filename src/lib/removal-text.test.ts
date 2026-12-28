import { expect, it } from "vitest";
import { describeRemoval } from "./removal-text";

it.each(["message", "clear"] as const)(
  "annonce qui perd vraiment les messages (%s)",
  (kind) => {
    expect(describeRemoval(kind, true).effect).toContain("pour vous deux");
    expect(describeRemoval(kind, false).effect).toContain("L'autre personne");
    expect(describeRemoval(kind, false).title).toMatch(/^Masquer/);
  },
);

it("annonce une suppression complète pour le nettoyage de la base", () => {
  expect(describeRemoval("wipe", true).effect).toContain("Tous les messages");
});
