// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { handleFetch as handler } from './handler.js';

const lookup = async () => ['8.8.8.8'];
const env = { ACCESS_CODES: 'good, other' };
const req = (url: string, code?: string) =>
  new Request(`https://app.test/api/fetch?url=${encodeURIComponent(url)}`, {
    headers: code !== undefined ? { 'X-Access-Code': code } : {},
  });
const html = () =>
  new Response('<html></html>', { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });

describe('/api/fetch', () => {
  it('401 without or with a wrong code, and when ACCESS_CODES is unset or empty', async () => {
    const f = vi.fn();
    expect((await handler(req('http://a.test/'), { fetch: f, lookup, env })).status).toBe(401);
    expect((await handler(req('http://a.test/', 'bad'), { fetch: f, lookup, env })).status).toBe(401);
    expect((await handler(req('http://a.test/', ''), { fetch: f, lookup, env: { ACCESS_CODES: '' } })).status).toBe(401);
    expect((await handler(req('http://a.test/', 'x'), { fetch: f, lookup, env: {} })).status).toBe(401);
    expect(f).not.toHaveBeenCalled();
    const res = await handler(req('http://a.test/'), { fetch: f, lookup, env });
    expect(await res.json()).toEqual({ error: 'unauthorized' });
  });

  it('200 with passthrough content type, X-Final-Url, no-store, and honest request headers', async () => {
    const f = vi.fn<typeof fetch>(async () => html());
    const res = await handler(req('http://a.test/p', 'good'), { fetch: f, lookup, env });
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Final-Url')).toBe('http://a.test/p');
    expect(res.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.text()).toBe('<html></html>');
    const init = f.mock.calls[0][1] as RequestInit;
    expect(init.redirect).toBe('manual');
    const h = new Headers(init.headers);
    expect(h.get('User-Agent')).toBe('Paperback/1.0');
    expect(h.get('Cookie')).toBeNull();
    expect(h.get('X-Access-Code')).toBeNull();
  });

  it('400 on missing or bad url', async () => {
    const f = vi.fn();
    const r1 = await handler(new Request('https://app.test/api/fetch', { headers: { 'X-Access-Code': 'good' } }), { fetch: f, lookup, env });
    expect(r1.status).toBe(400);
    expect((await handler(req('ftp://x', 'good'), { fetch: f, lookup, env })).status).toBe(400);
  });

  it('403 for a private target and for a redirect to loopback', async () => {
    const f = vi.fn(async () => new Response(null, { status: 302, headers: { Location: 'http://127.0.0.1/' } }));
    const res = await handler(req('http://a.test/', 'good'), { fetch: f, lookup, env });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'blocked_address' });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('follows relative redirects and reports the final URL', async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 301, headers: { Location: '/b' } }))
      .mockResolvedValueOnce(html());
    const res = await handler(req('http://a.test/a', 'good'), { fetch: f, lookup, env });
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Final-Url')).toBe('http://a.test/b');
  });

  it('502 for redirect without Location, and for more than 5 redirects', async () => {
    const f1 = vi.fn(async () => new Response(null, { status: 302 }));
    const r1 = await handler(req('http://a.test/', 'good'), { fetch: f1, lookup, env });
    expect(r1.status).toBe(502);
    expect(await r1.json()).toEqual({ error: 'upstream_status' });
    const f2 = vi.fn(async () => new Response(null, { status: 302, headers: { Location: 'http://a.test/x' } }));
    const r2 = await handler(req('http://a.test/', 'good'), { fetch: f2, lookup, env });
    expect(r2.status).toBe(502);
    expect(r2.headers.get('X-Upstream-Status')).toBe('302');
    expect(f2).toHaveBeenCalledTimes(6);
  });

  it('415 for application/zip or missing type, accepts pdf, images and xhtml', async () => {
    const mk = (t: string) => vi.fn(async () => new Response('x', { headers: { 'Content-Type': t } }));
    expect((await handler(req('http://a.test/', 'good'), { fetch: mk('application/zip'), lookup, env })).status).toBe(415);
    const none = vi.fn(async () => {
      const r = new Response('x');
      r.headers.delete('Content-Type');
      return r;
    });
    expect((await handler(req('http://a.test/', 'good'), { fetch: none, lookup, env })).status).toBe(415);
    expect((await handler(req('http://a.test/', 'good'), { fetch: mk('application/pdf'), lookup, env })).status).toBe(200);
    expect((await handler(req('http://a.test/', 'good'), { fetch: mk('image/png'), lookup, env })).status).toBe(200);
    expect((await handler(req('http://a.test/', 'good'), { fetch: mk('Application/XHTML+xml; charset=utf-8'), lookup, env })).status).toBe(200);
  });

  it('streams the body through instead of buffering it', async () => {
    let pulls = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(c) {
        pulls++;
        if (pulls <= 3) c.enqueue(new Uint8Array([pulls]));
        else c.close();
      },
    });
    const f = vi.fn(async () => new Response(body, { headers: { 'Content-Type': 'application/pdf' } }));
    const res = await handler(req('http://a.test/', 'good'), { fetch: f, lookup, env });
    expect(res.status).toBe(200);
    // Returned before the upstream body was drained.
    expect(pulls).toBeLessThan(4);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
  });

  it('a stream without Content-Length that passes 30 MB errors mid-stream and cancels upstream', async () => {
    const chunk = new Uint8Array(1024 * 1024);
    const cancel = vi.fn();
    // Endless upstream: only the 30 MB cap ends it.
    const body = new ReadableStream<Uint8Array>({ pull: (c) => c.enqueue(chunk), cancel });
    const f = vi.fn(async () => new Response(body, { headers: { 'Content-Type': 'application/pdf' } }));
    const res = await handler(req('http://a.test/', 'good'), { fetch: f, lookup, env });
    expect(res.status).toBe(200); // headers are already sent once streaming starts
    await expect(res.arrayBuffer()).rejects.toThrow();
    await vi.waitFor(() => expect(cancel).toHaveBeenCalled());
  });

  it('413 early on an oversized Content-Length', async () => {
    const f = vi.fn(async () =>
      new Response('x', { headers: { 'Content-Type': 'application/pdf', 'Content-Length': String(31 * 1024 * 1024) } }),
    );
    expect((await handler(req('http://a.test/', 'good'), { fetch: f, lookup, env })).status).toBe(413);
  });

  it('502 with X-Upstream-Status for upstream errors', async () => {
    const f = vi.fn(async () => new Response('no', { status: 403 }));
    const res = await handler(req('http://a.test/', 'good'), { fetch: f, lookup, env });
    expect(res.status).toBe(502);
    expect(res.headers.get('X-Upstream-Status')).toBe('403');
    expect(await res.json()).toEqual({ error: 'upstream_status' });
  });

  it('504 on timeout and 502 on network failure', async () => {
    const t = vi.fn(async () => {
      throw new DOMException('t', 'TimeoutError');
    });
    expect((await handler(req('http://a.test/', 'good'), { fetch: t, lookup, env })).status).toBe(504);
    const n = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    const res = await handler(req('http://a.test/', 'good'), { fetch: n, lookup, env });
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'network' });
  });

  it('429 after 30 requests per code, checked after auth and before URL validation', async () => {
    const e = { ACCESS_CODES: 'ratecode' };
    const f = vi.fn(async () => html());
    for (let i = 0; i < 30; i++) {
      expect((await handler(req('http://a.test/', 'ratecode'), { fetch: f, lookup, env: e })).status).toBe(200);
    }
    const res = await handler(
      new Request('https://app.test/api/fetch', { headers: { 'X-Access-Code': 'ratecode' } }),
      { fetch: f, lookup, env: e },
    );
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'rate_limited' });
  });
});
