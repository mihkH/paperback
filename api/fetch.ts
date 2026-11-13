import { lookup as dnsLookup } from 'node:dns/promises';
import { ApiError, STATUS, type ErrorCode } from './_lib/errors';
import { createRateLimiter } from './_lib/rateLimit';
import { assertSafeUrl } from './_lib/safeUrl';

export type Deps = {
  fetch: typeof fetch;
  lookup: (host: string) => Promise<string[]>;
  env: { ACCESS_CODES?: string };
};

const MAX_BYTES = 30 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 15_000;
const ACCEPT = 'text/html,application/xhtml+xml,application/pdf,image/*;q=0.9,*/*;q=0.5';
const limiter = createRateLimiter(30, 60_000);

const realDeps: Deps = {
  fetch: (...a) => fetch(...a),
  lookup: async (host) => (await dnsLookup(host, { all: true })).map((r) => r.address),
  env: {
    get ACCESS_CODES() {
      return process.env.ACCESS_CODES;
    },
  },
};

function errorResponse(code: ErrorCode, upstreamStatus?: number): Response {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  if (upstreamStatus !== undefined) headers['X-Upstream-Status'] = String(upstreamStatus);
  return new Response(JSON.stringify({ error: code }), { status: STATUS[code], headers });
}

function typeAllowed(contentType: string | null): boolean {
  const t = (contentType ?? '').split(';')[0].trim().toLowerCase();
  return t === 'text/html' || t === 'application/xhtml+xml' || t === 'application/pdf' || t.startsWith('image/');
}

// The body is buffered (max 30 MB) so an oversized stream can still become a clean 413 JSON error.
async function readCapped(res: Response): Promise<Uint8Array<ArrayBuffer>> {
  const declared = Number(res.headers.get('Content-Length'));
  if (Number.isFinite(declared) && declared > MAX_BYTES) {
    await res.body?.cancel();
    throw new ApiError('too_large');
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  if (res.body) {
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BYTES) {
        await reader.cancel();
        throw new ApiError('too_large');
      }
      chunks.push(value);
    }
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.byteLength;
  }
  return out;
}

export default async function handler(req: Request, deps: Partial<Deps> = {}): Promise<Response> {
  const d: Deps = { ...realDeps, ...deps };
  try {
    const code = req.headers.get('X-Access-Code')?.trim() ?? '';
    const codes = (d.env.ACCESS_CODES ?? '')
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
    if (!code || !codes.includes(code)) throw new ApiError('unauthorized');
    if (!limiter.hit(code)) throw new ApiError('rate_limited');

    const target = new URL(req.url).searchParams.get('url');
    if (!target) throw new ApiError('bad_url');

    const signal = AbortSignal.timeout(TIMEOUT_MS);
    let url = await assertSafeUrl(target, d.lookup);
    let res: Response;
    for (let hops = 0; ; hops++) {
      res = await d.fetch(url.href, {
        method: 'GET',
        redirect: 'manual',
        signal,
        headers: { 'User-Agent': 'Paperback/1.0', Accept: ACCEPT },
      });
      if (res.status < 300 || res.status >= 400) break;
      await res.body?.cancel();
      const location = res.headers.get('Location');
      if (!location) throw new ApiError('upstream_status', res.status);
      if (hops >= MAX_REDIRECTS) throw new ApiError('upstream_status', res.status);
      let next: string;
      try {
        next = new URL(location, url).href;
      } catch {
        throw new ApiError('bad_url');
      }
      url = await assertSafeUrl(next, d.lookup);
    }

    if (res.status < 200 || res.status >= 300) {
      await res.body?.cancel();
      throw new ApiError('upstream_status', res.status);
    }
    const contentType = res.headers.get('Content-Type');
    if (!typeAllowed(contentType)) {
      await res.body?.cancel();
      throw new ApiError('unsupported_type');
    }
    const bytes = await readCapped(res);
    return new Response(bytes, {
      status: 200,
      headers: {
        'Content-Type': contentType as string,
        'X-Final-Url': url.href,
        'Cache-Control': 'no-store',
      },
    });
  } catch (e) {
    if (e instanceof ApiError) return errorResponse(e.code, e.upstreamStatus);
    if (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')) return errorResponse('timeout');
    return errorResponse('network');
  }
}

export async function GET(request: Request): Promise<Response> {
  return handler(request);
}
