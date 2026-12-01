// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { isPublicIp, assertSafeUrl } from './safeUrl.js';

describe('isPublicIp', () => {
  it('allows public addresses', () => {
    expect(isPublicIp('8.8.8.8')).toBe(true);
    expect(isPublicIp('2606:4700:4700::1111')).toBe(true);
    expect(isPublicIp('::ffff:8.8.8.8')).toBe(true);
  });
  it.each([
    '0.1.2.3', '10.0.0.1', '100.64.0.1', '127.0.0.1', '169.254.169.254',
    '172.16.0.1', '172.31.255.255', '192.168.1.1', '224.0.0.1', '255.255.255.255',
    '::1', '::', 'fc00::1', 'fd12::1', 'fe80::1', '::ffff:192.168.1.1', '::ffff:7f00:1', 'not-an-ip',
  ])('blocks %s', (ip) => {
    expect(isPublicIp(ip)).toBe(false);
  });
  it('does not block 172.32.x', () => {
    expect(isPublicIp('172.32.0.1')).toBe(true);
  });
});

describe('assertSafeUrl', () => {
  const pub = async () => ['8.8.8.8'];
  it('rejects non-http schemes and garbage', async () => {
    await expect(assertSafeUrl('ftp://x', pub)).rejects.toMatchObject({ code: 'bad_url' });
    await expect(assertSafeUrl('nope', pub)).rejects.toMatchObject({ code: 'bad_url' });
  });
  it('rejects credentials in the URL', async () => {
    await expect(assertSafeUrl('http://u:p@example.com/', pub)).rejects.toMatchObject({ code: 'bad_url' });
  });
  it('blocks private DNS results, including mixed results', async () => {
    await expect(assertSafeUrl('http://a.test/', async () => ['10.0.0.5'])).rejects.toMatchObject({ code: 'blocked_address' });
    await expect(assertSafeUrl('http://a.test/', async () => ['8.8.8.8', '10.0.0.5'])).rejects.toMatchObject({ code: 'blocked_address' });
  });
  it('blocks empty DNS results', async () => {
    await expect(assertSafeUrl('http://a.test/', async () => [])).rejects.toMatchObject({ code: 'blocked_address' });
  });
  it('checks IP literals directly without DNS', async () => {
    const boom = async (): Promise<string[]> => {
      throw new Error('no dns');
    };
    await expect(assertSafeUrl('http://127.0.0.1/', boom)).rejects.toMatchObject({ code: 'blocked_address' });
    await expect(assertSafeUrl('http://[::1]/', boom)).rejects.toMatchObject({ code: 'blocked_address' });
    await expect(assertSafeUrl('http://8.8.8.8/', boom)).resolves.toBeInstanceOf(URL);
  });
  it('blocks localhost names', async () => {
    await expect(assertSafeUrl('http://localhost/', pub)).rejects.toMatchObject({ code: 'blocked_address' });
  });
  it('returns the URL for public hosts', async () => {
    const u = await assertSafeUrl('https://example.com/a.pdf', pub);
    expect(u.href).toBe('https://example.com/a.pdf');
  });
});
