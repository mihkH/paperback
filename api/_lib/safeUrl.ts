import { isIP } from 'node:net';
import { ApiError } from './errors.js';

function parseV4(ip: string): number[] | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const n = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : NaN));
  return n.some((x) => !(x >= 0 && x <= 255)) ? null : n;
}

function publicV4(o: number[]): boolean {
  const [a, b] = o;
  if (a === 0 || a === 10 || a === 127) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a >= 224) return false;
  return true;
}

/** Expands an IPv6 address to 8 16-bit groups, or null when malformed. */
function parseV6(ip: string): number[] | null {
  let s = ip.toLowerCase();
  const zone = s.indexOf('%');
  if (zone >= 0) s = s.slice(0, zone);
  const lastColon = s.lastIndexOf(':');
  const tail = s.slice(lastColon + 1);
  if (tail.includes('.')) {
    const v4 = parseV4(tail);
    if (!v4) return null;
    s = s.slice(0, lastColon + 1) + ((v4[0] << 8) | v4[1]).toString(16) + ':' + ((v4[2] << 8) | v4[3]).toString(16);
  }
  const halves = s.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const rest = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  let groups: string[];
  if (halves.length === 2) {
    const fill = 8 - head.length - rest.length;
    if (fill < 1) return null;
    groups = [...head, ...Array<string>(fill).fill('0'), ...rest];
  } else {
    groups = head;
  }
  if (groups.length !== 8) return null;
  const out = groups.map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN));
  return out.some(Number.isNaN) ? null : out;
}

export function isPublicIp(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) {
    const o = parseV4(ip);
    return o !== null && publicV4(o);
  }
  if (kind === 6) {
    const g = parseV6(ip);
    if (!g) return false;
    const embedded = (hi: number, lo: number) => [hi >> 8, hi & 255, lo >> 8, lo & 255];
    if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return publicV4(embedded(g[6], g[7])); // ::ffff:v4
    if (g.slice(0, 6).every((x) => x === 0)) return false; // ::, ::1, v4-compatible
    if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) return publicV4(embedded(g[6], g[7])); // NAT64
    if (g[0] === 0x2002) return publicV4(embedded(g[1], g[2])); // 6to4
    if ((g[0] & 0xfe00) === 0xfc00) return false; // fc00::/7
    if ((g[0] & 0xffc0) === 0xfe80) return false; // fe80::/10
    if ((g[0] & 0xff00) === 0xff00) return false; // multicast
    return true;
  }
  return false;
}

export async function assertSafeUrl(raw: string, lookup: (host: string) => Promise<string[]>): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new ApiError('bad_url');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new ApiError('bad_url');
  if (url.username || url.password) throw new ApiError('bad_url');
  const host = url.hostname.startsWith('[') ? url.hostname.slice(1, -1) : url.hostname;
  if (!host) throw new ApiError('bad_url');
  if (isIP(host)) {
    if (!isPublicIp(host)) throw new ApiError('blocked_address');
    return url;
  }
  const h = host.replace(/\.$/, '').toLowerCase();
  if (h === 'localhost' || h.endsWith('.localhost')) throw new ApiError('blocked_address');
  let addrs: string[];
  try {
    addrs = await lookup(host);
  } catch {
    throw new ApiError('network');
  }
  if (addrs.length === 0 || !addrs.every(isPublicIp)) throw new ApiError('blocked_address');
  return url;
}
