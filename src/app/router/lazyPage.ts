import { lazy, type ComponentType } from 'react';

const RELOADED_KEY = 'raglan-oms-demo-page-reload';
const RELOAD_GAP_MS = 30_000;

export class PageLoadError extends Error {
  constructor(cause: unknown) {
    super('This page could not be downloaded. Check your connection, then try again.', { cause });
    this.name = 'PageLoadError';
  }
}

/** True at most once every 30 seconds, so a page that keeps failing cannot reload for ever. */
function mayReload(): boolean {
  if (!navigator.onLine) return false;
  try {
    const last = Number(window.sessionStorage.getItem(RELOADED_KEY));
    if (Math.abs(Date.now() - last) < RELOAD_GAP_MS) return false;
    window.sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
    return true;
  } catch {
    // With storage blocked there is no way to notice a loop.
    return false;
  }
}

/**
 * Loads a page, and reloads the browser once if its file cannot be fetched. After a release the
 * old file names are gone, and only a reload finds the new ones.
 */
export async function loadPage<T>(load: () => Promise<T>, reload = () => window.location.reload()): Promise<T> {
  try {
    return await load();
  } catch (cause) {
    if (!mayReload()) throw new PageLoadError(cause);
    reload();
    // Keeps the loading state on screen until the browser leaves the page.
    return new Promise<T>(() => undefined);
  }
}

/** React.lazy remembers a failed download for ever. This gives it a way back. */
export function lazyPage(load: () => Promise<{ default: ComponentType }>) {
  return lazy(() => loadPage(load));
}
