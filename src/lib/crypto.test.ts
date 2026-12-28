import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const VALID_KEY = "0123456789abcdef".repeat(4);
const originalKey = process.env.ENCRYPTION_KEY;

beforeEach(() => {
  vi.resetModules();
  process.env.ENCRYPTION_KEY = VALID_KEY;
});

afterEach(() => {
  vi.restoreAllMocks();
  if (originalKey === undefined) delete process.env.ENCRYPTION_KEY;
  else process.env.ENCRYPTION_KEY = originalKey;
});

describe("crypto", () => {
  it("chiffre avec authentification et déchiffre le contenu", async () => {
    const { decrypt, encrypt } = await import("./crypto");
    const encrypted = encrypt("message privé");
    const tampered = `${encrypted.slice(0, -1)}${encrypted.endsWith("0") ? "1" : "0"}`;

    expect(encrypted).not.toContain("message privé");
    expect(decrypt(encrypted)).toBe("message privé");
    expect(() => decrypt(tampered)).toThrow();
  });

  it("signe, vérifie et expire une session", async () => {
    const now = 1_800_000_000_000;
    vi.spyOn(Date, "now").mockReturnValue(now);
    const { generateToken, verifyToken } = await import("./crypto");
    const token = generateToken(2);
    const tampered = `${token.slice(0, -1)}${token.endsWith("0") ? "1" : "0"}`;

    expect(verifyToken(token)?.userId).toBe(2);
    expect(verifyToken(tampered)).toBeNull();
    vi.spyOn(Date, "now").mockReturnValue(now + 24 * 60 * 60 * 1_000 + 1);
    expect(verifyToken(token)).toBeNull();
  });

  it("rejette les jetons mal formés et les horodatages futurs", async () => {
    const now = 1_800_000_000_000;
    vi.spyOn(Date, "now").mockReturnValue(now);
    const { generateToken, verifyToken } = await import("./crypto");

    expect(verifyToken("invalide")).toBeNull();
    expect(verifyToken("2:123:pas-une-signature")).toBeNull();
    vi.spyOn(Date, "now").mockReturnValue(now - 60_001);
    expect(verifyToken(generateToken(2))?.userId).toBe(2);
    vi.spyOn(Date, "now").mockReturnValue(now);
    const futureToken = generateToken(2);
    vi.spyOn(Date, "now").mockReturnValue(now - 60_001);
    expect(verifyToken(futureToken)).toBeNull();
  });

  it("préserve les anciennes valeurs en clair pendant la migration", async () => {
    const { decryptOrNull, encryptOrNull } = await import("./crypto");

    expect(encryptOrNull(null)).toBeNull();
    expect(decryptOrNull(null)).toBeNull();
    expect(decryptOrNull("ancienne valeur")).toBe("ancienne valeur");
    expect(decryptOrNull("data:image/png;base64,aGVsbG8=")).toBe(
      "data:image/png;base64,aGVsbG8=",
    );
    expect(decryptOrNull(encryptOrNull("nouvelle valeur"))).toBe(
      "nouvelle valeur",
    );
  });

  it("donne un identifiant propre à chaque session", async () => {
    const { generateToken, verifyToken } = await import("./crypto");
    const first = verifyToken(generateToken(1));
    const second = verifyToken(generateToken(1));

    expect(first?.sessionId).toMatch(/^[0-9a-f]{32}$/);
    expect(first?.sessionId).not.toBe(second?.sessionId);
  });

  it("ne signe pas les sessions avec la clé des messages", async () => {
    const { verifyToken } = await import("./crypto");
    const payload = `1:${Date.now()}:${"a".repeat(32)}`;
    const signature = createHmac("sha256", Buffer.from(VALID_KEY, "hex"))
      .update(payload)
      .digest("hex");

    expect(verifyToken(`${payload}:${signature}`)).toBeNull();
  });

  it("n'affiche jamais le texte chiffré d'un message altéré", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const { decryptContent, decryptOrNull, encrypt, UNREADABLE_CONTENT } =
      await import("./crypto");
    const encrypted = encrypt("message privé");
    const tampered = `${encrypted.slice(0, -1)}${encrypted.endsWith("0") ? "1" : "0"}`;

    expect(decryptContent(tampered)).toBe(UNREADABLE_CONTENT);
    expect(() => decryptOrNull(tampered)).toThrow();
    expect(decryptContent("12:30:45")).toBe("12:30:45");
    expect(decryptContent(encrypted)).toBe("message privé");
    expect(consoleError).toHaveBeenCalledTimes(1);
  });

  it("valide la clé seulement au premier usage", async () => {
    process.env.ENCRYPTION_KEY = "clé-invalide";
    const cryptoModule = await import("./crypto");

    expect(() => cryptoModule.encrypt("message")).toThrow(/64 caractères/);
  });
});
