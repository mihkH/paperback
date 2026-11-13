export type ErrorCode =
  | 'unauthorized'
  | 'bad_url'
  | 'blocked_address'
  | 'unsupported_type'
  | 'too_large'
  | 'timeout'
  | 'upstream_status'
  | 'rate_limited'
  | 'network';

export const STATUS: Record<ErrorCode, number> = {
  unauthorized: 401,
  bad_url: 400,
  blocked_address: 403,
  unsupported_type: 415,
  too_large: 413,
  timeout: 504,
  upstream_status: 502,
  rate_limited: 429,
  network: 502,
};

export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly upstreamStatus?: number;
  constructor(code: ErrorCode, upstreamStatus?: number) {
    super(code);
    this.name = 'ApiError';
    this.code = code;
    this.upstreamStatus = upstreamStatus;
  }
}
