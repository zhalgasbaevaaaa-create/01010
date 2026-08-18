/**
 * §14-§16 — Secure QR payloads.
 *
 * The QR contains NO student information. It carries only:
 *   v | sessionId | lessonId | teacherId | issuedAt | expiresAt | nonce | signature
 * The signature is an HMAC-SHA256 over the payload using a server-only secret.
 * The backend additionally checks the session row (status + expiry) using
 * SERVER time, so a forged or replayed payload cannot be accepted.
 */
import { createHmac, randomBytes, timingSafeEqual, createHash } from 'node:crypto';

export interface QrPayload {
  v: number;
  sid: string; // attendance session id
  lid: string; // lesson id
  tid: string; // teacher id
  iat: number; // issued at (unix seconds, server clock)
  exp: number; // expires at (unix seconds, server clock)
  n: string; // random nonce
}

function b64url(buf: Buffer): string {
  return buf.toString('base64url');
}

export function randomNonce(bytes = 32): string {
  return b64url(randomBytes(bytes));
}

export function sign(payload: QrPayload, secret: string): string {
  const body = b64url(Buffer.from(JSON.stringify(payload), 'utf8'));
  const mac = createHmac('sha256', secret).update(body).digest();
  return `${body}.${b64url(mac)}`;
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function verify(token: string, secret: string): QrPayload | null {
  if (typeof token !== 'string' || token.length > 4096) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, mac] = parts;
  if (!/^[A-Za-z0-9_-]+$/.test(body) || !/^[A-Za-z0-9_-]+$/.test(mac)) return null;

  const expected = createHmac('sha256', secret).update(body).digest();
  let given: Buffer;
  try {
    given = Buffer.from(mac, 'base64url');
  } catch {
    return null;
  }
  if (given.length !== expected.length) return null;
  if (!timingSafeEqual(given, expected)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as QrPayload;
    if (
      parsed.v !== 1 ||
      typeof parsed.sid !== 'string' ||
      typeof parsed.lid !== 'string' ||
      typeof parsed.tid !== 'string' ||
      typeof parsed.iat !== 'number' ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.n !== 'string'
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/** Expiry check based purely on server time — never a client clock (§15). */
export function isExpired(payload: QrPayload, nowMs = Date.now()): boolean {
  return payload.exp * 1000 <= nowMs;
}
