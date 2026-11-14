export type FetchErrorCode =
  | 'unauthorized'
  | 'bad_url'
  | 'blocked_address'
  | 'unsupported_type'
  | 'too_large'
  | 'timeout'
  | 'upstream_status'
  | 'rate_limited'
  | 'network';

export class FetchError extends Error {
  readonly code: FetchErrorCode;
  readonly upstreamStatus?: number;
  constructor(code: FetchErrorCode, upstreamStatus?: number) {
    super(code);
    this.name = 'FetchError';
    this.code = code;
    this.upstreamStatus = upstreamStatus;
  }
}

const CODES: readonly FetchErrorCode[] = [
  'unauthorized',
  'bad_url',
  'blocked_address',
  'unsupported_type',
  'too_large',
  'timeout',
  'upstream_status',
  'rate_limited',
  'network',
];

const STATUS_FALLBACK: Record<number, FetchErrorCode> = {
  401: 'unauthorized',
  413: 'too_large',
  429: 'rate_limited',
  504: 'timeout',
};

async function toError(res: Response): Promise<FetchError> {
  let code: FetchErrorCode | undefined;
  try {
    const body = (await res.json()) as { error?: unknown };
    if (typeof body.error === 'string' && (CODES as readonly string[]).includes(body.error)) {
      code = body.error as FetchErrorCode;
    }
  } catch {
    // not JSON: fall back on status
  }
  code ??= STATUS_FALLBACK[res.status] ?? 'network';
  const raw = res.headers.get('X-Upstream-Status');
  const upstream = raw ? Number(raw) : NaN;
  return new FetchError(code, code === 'upstream_status' && Number.isFinite(upstream) ? upstream : undefined);
}

export async function fetchViaProxy(
  url: string,
  code: string,
): Promise<{ bytes: ArrayBuffer; contentType: string; finalUrl: string }> {
  let res: Response;
  try {
    res = await fetch(`/api/fetch?url=${encodeURIComponent(url)}`, { headers: { 'X-Access-Code': code } });
  } catch {
    throw new FetchError('network');
  }
  if (!res.ok) throw await toError(res);
  try {
    return {
      bytes: await res.arrayBuffer(),
      contentType: res.headers.get('Content-Type') ?? '',
      finalUrl: res.headers.get('X-Final-Url') ?? url,
    };
  } catch {
    throw new FetchError('network');
  }
}

export async function fetchImageObjectUrl(url: string, code: string): Promise<string> {
  const { bytes, contentType } = await fetchViaProxy(url, code);
  if (!contentType.toLowerCase().startsWith('image/')) throw new FetchError('unsupported_type');
  return URL.createObjectURL(new Blob([bytes], { type: contentType }));
}
