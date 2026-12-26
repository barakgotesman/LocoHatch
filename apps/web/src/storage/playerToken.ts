const TOKEN_KEY = 'lochatch.playerToken';

/**
 * Stable anonymous id for this device, sent when creating or joining a co-op room so a dropped
 * phone can reclaim its seat (spec: 30 s reconnect, no accounts). A plain string under its own
 * key, separate from the versioned progress blob, because it never changes shape.
 * @returns the token, created on first use
 */
export function playerToken(): string {
  try {
    const saved = localStorage.getItem(TOKEN_KEY);
    if (saved && saved.length >= 8) return saved;
    const fresh = newToken();
    localStorage.setItem(TOKEN_KEY, fresh);
    return fresh;
  } catch {
    // Storage blocked (private mode): still playable, just without reconnect across reloads.
    return (sessionToken ??= newToken());
  }
}

let sessionToken: string | null = null;

/**
 * A random token. randomUUID needs a secure context, which a phone on the LAN dev server is not.
 * @returns 32 hex characters
 */
function newToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}
