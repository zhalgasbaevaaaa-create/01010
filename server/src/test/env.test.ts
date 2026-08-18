import { describe, expect, it } from 'vitest';
import { QR_TTL_SECONDS } from '../env.js';

describe('environment constants', () => {
  it('QR lifetime is exactly 15 minutes', () => {
    expect(QR_TTL_SECONDS).toBe(900);
  });
});
