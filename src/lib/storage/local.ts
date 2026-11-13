export const KEYS = {
  library: 'pb:v1:library',
  progress: 'pb:v1:progress',
  settings: 'pb:v1:settings',
  accessCode: 'pb:v1:accessCode',
  openaiKey: 'pb:v1:openaiKey',
} as const;

export function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function writeJSON(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage unavailable or full: persistence is best-effort
  }
}

export function removeKey(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}
