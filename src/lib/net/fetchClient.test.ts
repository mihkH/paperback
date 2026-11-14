import { afterEach, describe, expect, it, vi } from 'vitest';
import { FetchError, fetchImageObjectUrl, fetchViaProxy } from './fetchClient';

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

afterEach(() => vi.unstubAllGlobals());

describe('fetchViaProxy', () => {
  it('calls /api/fetch with encoded url and access code header', async () => {
    const f = vi.fn().mockResolvedValue(
      new Response(new Uint8Array([1, 2, 3]), {
        status: 200,
        headers: { 'Content-Type': 'text/html', 'X-Final-Url': 'https://b.example/final' },
      }),
    );
    vi.stubGlobal('fetch', f);
    const r = await fetchViaProxy('https://a.example/p?x=1&y=2', 'abc');
    expect(f).toHaveBeenCalledTimes(1);
    const [u, init] = f.mock.calls[0];
    expect(u).toBe(`/api/fetch?url=${encodeURIComponent('https://a.example/p?x=1&y=2')}`);
    expect(init.headers['X-Access-Code']).toBe('abc');
    expect(r.contentType).toBe('text/html');
    expect(r.finalUrl).toBe('https://b.example/final');
    expect(new Uint8Array(r.bytes)).toEqual(new Uint8Array([1, 2, 3]));
  });

  it('defaults finalUrl to the requested url', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('x', { headers: { 'Content-Type': 'text/html' } })));
    expect((await fetchViaProxy('https://a.example/', 'c')).finalUrl).toBe('https://a.example/');
  });

  it('maps 401 JSON to unauthorized', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(401, { error: 'unauthorized' })));
    await expect(fetchViaProxy('https://a.example/', 'bad')).rejects.toMatchObject({ code: 'unauthorized' });
  });

  it('maps upstream_status with upstream status', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(502, { error: 'upstream_status' }, { 'X-Upstream-Status': '403' })));
    const err = await fetchViaProxy('https://a.example/', 'c').catch((e) => e);
    expect(err).toBeInstanceOf(FetchError);
    expect(err.code).toBe('upstream_status');
    expect(err.upstreamStatus).toBe(403);
  });

  it('falls back on status when body is not JSON', async () => {
    const cases: [number, string][] = [
      [401, 'unauthorized'],
      [413, 'too_large'],
      [429, 'rate_limited'],
      [504, 'timeout'],
      [500, 'network'],
      [502, 'network'],
      [503, 'network'],
    ];
    for (const [status, code] of cases) {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('oops', { status })));
      await expect(fetchViaProxy('https://a.example/', 'c')).rejects.toMatchObject({ code });
    }
  });

  it('maps a rejected fetch to network', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    await expect(fetchViaProxy('https://a.example/', 'c')).rejects.toMatchObject({ code: 'network' });
  });
});

describe('fetchImageObjectUrl', () => {
  it('returns an object url for images', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(new Uint8Array([1]), { headers: { 'Content-Type': 'image/png' } })));
    const create = vi.fn().mockReturnValue('blob:x');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: create }));
    expect(await fetchImageObjectUrl('https://a.example/i.png', 'c')).toBe('blob:x');
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('rejects non-image content', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('x', { headers: { 'Content-Type': 'text/html' } })));
    await expect(fetchImageObjectUrl('https://a.example/', 'c')).rejects.toMatchObject({ code: 'unsupported_type' });
  });
});
