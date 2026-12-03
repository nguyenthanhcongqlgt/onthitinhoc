import React, { ComponentType, lazy } from 'react';

const CHUNK_RELOAD_KEY = 'chunk_reload_attempted_at';
const RELOAD_COOLDOWN_MS = 10000;

export function isChunkLoadError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error || '');
  return (
    message.includes('Failed to fetch dynamically imported module') ||
    message.includes('Importing a module script failed') ||
    message.includes('error loading dynamically imported module') ||
    message.includes('Loading chunk')
  );
}

export function tryReloadForChunkError(): boolean {
  try {
    const lastReload = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0');
    const now = Date.now();
    if (now - lastReload > RELOAD_COOLDOWN_MS) {
      sessionStorage.setItem(CHUNK_RELOAD_KEY, String(now));
      window.location.reload();
      return true;
    }
  } catch {
    // Ignore storage access errors
  }
  return false;
}

/**
 * Wraps React.lazy so stale hashed chunks after a new deployment automatically
 * trigger a one-time page reload instead of crashing into the ErrorBoundary.
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return lazy(async () => {
    try {
      return await importer();
    } catch (error) {
      if (isChunkLoadError(error) && tryReloadForChunkError()) {
        // Keep Suspense pending while browser reloads to the new deployment
        return new Promise<{ default: T }>(() => {});
      }
      throw error;
    }
  });
}
