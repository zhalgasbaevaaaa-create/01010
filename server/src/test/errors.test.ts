import { describe, expect, it } from 'vitest';
import { AppError, Errors } from '../lib/errors.js';

describe('error contract', () => {
  it('maps error codes to the correct HTTP statuses', () => {
    expect(Errors.unauthenticated().status).toBe(401);
    expect(Errors.notAuthorized().status).toBe(403);
    expect(Errors.duplicate().status).toBe(409);
    expect(Errors.validation().status).toBe(422);
    expect(Errors.rateLimited().status).toBe(429);
  });

  it('never carries internal details in the public message', () => {
    const e = new AppError('QR_INVALID', 400);
    expect(e.message).toBe('QR_INVALID');
    expect(e.message).not.toMatch(/sql|stack|secret|token=/i);
  });

  it('exposes only stable machine codes', () => {
    const codes = Object.values(Errors).map((f) => f().code);
    for (const c of codes) expect(c).toMatch(/^[A-Z_]+$/);
  });
});
