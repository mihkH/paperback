import { describe, expect, it } from 'vitest';
import { normalizeUrl, paperIdFromBytes, paperIdFromUrl } from './ids';

describe('ids', () => {
  it('normalizes urls', () => {
    expect(normalizeUrl('HTTPS://Www.Cell.com/cell/fulltext/X?utm_source=a#sec1')).toBe(
      'https://www.cell.com/cell/fulltext/X',
    );
    expect(normalizeUrl('https://a.com/')).toBe('https://a.com/');
    expect(normalizeUrl('https://a.com/p/?fbclid=1&gclid=2&q=1')).toBe('https://a.com/p?q=1');
  });
  it('gives the same id with and without tracking params', async () => {
    const a = await paperIdFromUrl('https://www.cell.com/x?utm_source=a');
    const b = await paperIdFromUrl('https://www.cell.com/x');
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{16}$/);
  });
  it('hashes bytes', async () => {
    const id = await paperIdFromBytes(new Uint8Array([1, 2, 3]).buffer);
    expect(id).toMatch(/^[0-9a-f]{16}$/);
  });
});
