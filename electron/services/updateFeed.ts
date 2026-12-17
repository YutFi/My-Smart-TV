// Where updates come from. Kept free of Electron imports so it can be unit-tested.

export const GITHUB_OWNER = 'YutFi';
export const GITHUB_REPO = 'My-Smart-TV';

export type UpdateFeed =
  | { provider: 'github'; owner: string; repo: string }
  | { provider: 'generic'; url: string };

/**
 * The feed to check. An empty server setting means the public GitHub releases of this app.
 * A custom https:// server replaces it. Returns null when the custom value is not a valid https:// address.
 */
export function feedFor(customServer: string): UpdateFeed | null {
  const url = String(customServer || '').trim();
  if (!url) return { provider: 'github', owner: GITHUB_OWNER, repo: GITHUB_REPO };
  if (/^https:\/\/[^\s]+$/i.test(url)) return { provider: 'generic', url };
  return null;
}

export const FIRST_CHECK_DELAY_MS = 30_000; // let the app settle before the first check
export const CHECK_INTERVAL_MS = 6 * 3600_000;
