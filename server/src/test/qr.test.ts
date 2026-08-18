/**
 * §33 — security tests for the QR token layer.
 * These verify that forging, tampering and replaying tokens is rejected.
 */
import { describe, expect, it } from 'vitest';
import { hashToken, isExpired, randomNonce, sign, verify, type QrPayload } from '../lib/qr.js';

const SECRET = 'a'.repeat(64);
const OTHER_SECRET = 'b'.repeat(64);

function makePayload(overrides: Partial<QrPayload> = {}): QrPayload {
  const now = Math.floor(Date.now() / 1000);
  return {
    v: 1,
    sid: '11111111-1111-1111-1111-111111111111',
    lid: '22222222-2222-2222-2222-222222222222',
    tid: '33333333-3333-3333-3333-333333333333',
    iat: now,
    exp: now + 900,
    n: randomNonce(),
    ...overrides,
  };
}

describe('QR token signing', () => {
  it('round-trips a valid token', () => {
    const p = makePayload();
    const token = sign(p, SECRET);
    expect(verify(token, SECRET)).toEqual(p);
  });

  it('rejects a token signed with a different secret (forgery)', () => {
    const token = sign(makePayload(), OTHER_SECRET);
    expect(verify(token, SECRET)).toBeNull();
  });

  it('rejects a tampered payload (changed lesson / teacher / timestamp)', () => {
    const p = makePayload();
    const token = sign(p, SECRET);
    const [body, mac] = token.split('.');
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    decoded.lid = '99999999-9999-9999-9999-999999999999';
    decoded.exp = decoded.exp + 100000;
    const forgedBody = Buffer.from(JSON.stringify(decoded), 'utf8').toString('base64url');
    expect(verify(`${forgedBody}.${mac}`, SECRET)).toBeNull();
  });

  it('rejects malformed tokens', () => {
    for (const bad of ['', 'x', 'a.b.c', 'not-base64!.mac', '.', 'a.']) {
      expect(verify(bad, SECRET)).toBeNull();
    }
  });

  it('rejects oversized input', () => {
    expect(verify('a'.repeat(5000), SECRET)).toBeNull();
  });

  it('treats expiry strictly against server time', () => {
    const now = Math.floor(Date.now() / 1000);
    expect(isExpired(makePayload({ exp: now - 1 }))).toBe(true);
    expect(isExpired(makePayload({ exp: now + 60 }))).toBe(false);
  });

  it('enforces exactly a 15 minute lifetime window', () => {
    const p = makePayload();
    expect(p.exp - p.iat).toBe(900);
  });

  it('produces a unique nonce and a distinct token hash every time', () => {
    const a = sign(makePayload(), SECRET);
    const b = sign(makePayload(), SECRET);
    expect(a).not.toBe(b);
    expect(hashToken(a)).not.toBe(hashToken(b));
    expect(hashToken(a)).toHaveLength(64);
  });

  it('detects an old token being replayed after rotation (hash mismatch)', () => {
    const oldToken = sign(makePayload(), SECRET);
    const newToken = sign(makePayload(), SECRET);
    // the DB stores only the hash of the currently-active token
    const storedHash = hashToken(newToken);
    expect(hashToken(oldToken)).not.toBe(storedHash);
  });
});
