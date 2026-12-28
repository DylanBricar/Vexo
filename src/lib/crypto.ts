import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  createHmac,
  hkdfSync,
  timingSafeEqual,
} from "crypto";

const ALGORITHM = "aes-256-gcm";
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CLOCK_SKEW_MS = 60_000;
const SIGNING_KEY_CONTEXT = "vexo/session-signing/v1";
const TOKEN_PATTERN = /^((\d{1,16}):(\d{1,16}):([0-9a-f]{32})):([0-9a-f]{64})$/;
const ENCRYPTED_PATTERN = /^[0-9a-f]{24}:[0-9a-f]{32}:[0-9a-f]*$/;
export const UNREADABLE_CONTENT = "Message illisible";
let cachedKey: Buffer | null = null;
let cachedSigningKey: Buffer | null = null;

function getEncryptionKey(): Buffer {
  if (cachedKey) return cachedKey;
  const configuredKey = process.env.ENCRYPTION_KEY;
  if (!configuredKey || !/^[0-9a-f]{64}$/i.test(configuredKey)) {
    throw new Error(
      "ENCRYPTION_KEY doit contenir exactement 64 caractères hexadécimaux",
    );
  }
  cachedKey = Buffer.from(configuredKey, "hex");
  return cachedKey;
}

// Derived so that a leaked signing key never exposes stored messages.
function getSigningKey(): Buffer {
  cachedSigningKey ??= Buffer.from(
    hkdfSync("sha256", getEncryptionKey(), "", SIGNING_KEY_CONTEXT, 32),
  );
  return cachedSigningKey;
}

export function encrypt(text: string): string {
  const key = getEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(text, "utf8", "hex");
  encrypted += cipher.final("hex");
  const authTag = cipher.getAuthTag().toString("hex");
  return `${iv.toString("hex")}:${authTag}:${encrypted}`;
}

export function decrypt(data: string): string {
  const key = getEncryptionKey();
  const [ivHex, authTagHex, ciphertext] = data.split(":");
  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(authTagHex, "hex");
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  let decrypted = decipher.update(ciphertext, "hex", "utf8");
  decrypted += decipher.final("utf8");
  return decrypted;
}

export type SessionToken = { userId: number; sessionId: string };

export function generateToken(userId: number): string {
  const sessionId = randomBytes(16).toString("hex");
  const payload = `${userId}:${Date.now()}:${sessionId}`;
  return `${payload}:${sign(payload)}`;
}

export function verifyToken(token: string): SessionToken | null {
  const match = TOKEN_PATTERN.exec(token);
  if (!match) return null;
  const [, payload, userIdText, issuedAtText, sessionId, signature] = match;
  const isAuthentic = timingSafeEqual(
    Buffer.from(signature, "hex"),
    Buffer.from(sign(payload), "hex"),
  );
  if (!isAuthentic) return null;

  const userId = Number(userIdText);
  if (!Number.isSafeInteger(userId) || userId <= 0) return null;
  const issuedAt = Number(issuedAtText);
  const age = Date.now() - issuedAt;
  if (
    !Number.isSafeInteger(issuedAt) ||
    age > TOKEN_TTL_MS ||
    age < -MAX_CLOCK_SKEW_MS
  )
    return null;
  return { userId, sessionId };
}

function sign(payload: string): string {
  return createHmac("sha256", getSigningKey()).update(payload).digest("hex");
}

export function encryptOrNull(text: string | null): string | null {
  if (!text) return null;
  return encrypt(text);
}

/**
 * Legacy rows stored before encryption are returned as they are. A value that
 * looks encrypted but cannot be authenticated throws instead of leaking its
 * ciphertext to the reader.
 */
export function decryptOrNull(data: string | null): string | null {
  if (!data) return null;
  return ENCRYPTED_PATTERN.test(data) ? decrypt(data) : data;
}

export function decryptContent(data: string | null): string | null {
  try {
    return decryptOrNull(data);
  } catch (error) {
    console.error("Échec du déchiffrement d'un message", error);
    return UNREADABLE_CONTENT;
  }
}
