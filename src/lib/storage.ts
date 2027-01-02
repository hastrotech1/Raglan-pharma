/** 'visit' lasts until the tab closes. 'browser' stays until it is cleared. */
type Lifetime = 'visit' | 'browser';

const storageFor = (lifetime: Lifetime) => (lifetime === 'visit' ? window.sessionStorage : window.localStorage);

/**
 * Browser storage for preferences and demo state only. No token or credential is ever kept here:
 * the prototype has none.
 */
export function readStored<T>(key: string, fallback: T, lifetime: Lifetime = 'browser'): T {
  try {
    const raw = storageFor(lifetime).getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function writeStored(key: string, value: unknown, lifetime: Lifetime = 'browser'): void {
  try {
    if (value === null || value === undefined) storageFor(lifetime).removeItem(key);
    else storageFor(lifetime).setItem(key, JSON.stringify(value));
  } catch {
    // Storage is blocked or full. The choice lasts for this visit only.
  }
}
