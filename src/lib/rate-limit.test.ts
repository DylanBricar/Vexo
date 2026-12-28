import { beforeEach, expect, it, vi } from "vitest";
import { checkLoginRateLimit } from "./rate-limit";

const sql = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ default: sql }));

beforeEach(() => sql.mockReset());

it("accepte cinq tentatives puis indique le délai d'attente", async () => {
  sql.mockResolvedValue([{ attempt_count: 5, retry_after: 30 }]);
  await expect(checkLoginRateLimit("198.51.100.7")).resolves.toEqual({
    allowed: true,
  });
  sql.mockResolvedValue([{ attempt_count: 6, retry_after: 30 }]);
  await expect(checkLoginRateLimit("198.51.100.7")).resolves.toEqual({
    allowed: false,
    retryAfter: 30,
  });
});

it("refuse par défaut si la base ne répond pas de compteur", async () => {
  sql.mockResolvedValue([]);
  await expect(checkLoginRateLimit("198.51.100.7")).resolves.toEqual({
    allowed: false,
    retryAfter: 60,
  });
});

it("ne transmet jamais l'adresse en clair à la base", async () => {
  sql.mockResolvedValue([{ attempt_count: 1, retry_after: 60 }]);
  await checkLoginRateLimit("198.51.100.7");
  expect(JSON.stringify(sql.mock.calls)).not.toContain("198.51.100.7");
});
