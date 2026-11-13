import { describe, expect, it } from 'vitest';
import { estimateCost, TTS_USD_PER_1K_CHARS } from './costEstimate';

describe('estimateCost', () => {
  it('prices 40,000 characters at 60 cents', () => {
    expect(TTS_USD_PER_1K_CHARS).toBe(0.015);
    expect(estimateCost(40000)).toBeCloseTo(0.6, 10);
  });
});
