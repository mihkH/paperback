// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { createRateLimiter } from './rateLimit.js';

describe('createRateLimiter', () => {
  it('allows 30 hits, rejects the 31st, allows again after the window', () => {
    let t = 1000;
    const rl = createRateLimiter(30, 60_000, () => t);
    for (let i = 0; i < 30; i++) expect(rl.hit('a')).toBe(true);
    expect(rl.hit('a')).toBe(false);
    expect(rl.hit('b')).toBe(true);
    t += 60_000;
    expect(rl.hit('a')).toBe(true);
  });
});
