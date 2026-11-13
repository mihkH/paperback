export function normalizeUrl(url: string): string {
  const u = new URL(url.trim());
  u.hash = '';
  for (const key of [...u.searchParams.keys()]) {
    if (key.toLowerCase().startsWith('utm_') || key === 'fbclid' || key === 'gclid') {
      u.searchParams.delete(key);
    }
  }
  if (u.pathname.length > 1 && u.pathname.endsWith('/')) u.pathname = u.pathname.slice(0, -1);
  return u.toString(); // URL already lowercases scheme and host
}

async function sha16(data: BufferSource): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 16);
}

export function paperIdFromUrl(url: string): Promise<string> {
  return sha16(new TextEncoder().encode(normalizeUrl(url)));
}

export function paperIdFromBytes(buf: ArrayBuffer): Promise<string> {
  return sha16(buf);
}
