// URL rules for addresses that come from settings or online services. Deny by default.

const PRIVATE_V4 = /^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/;

function isLocalHost(host: string): boolean {
  const h = host.toLowerCase().replace(/\.$/, '');
  if (h.startsWith('[')) return true;
  if (/^\d+(\.\d+){3}$/.test(h)) return PRIVATE_V4.test(h);
  return h === 'localhost' || !h.includes('.') || /\.(localhost|local|internal|lan|home\.arpa)$/.test(h);
}

// A public https address with no embedded user name or password. Returns null for anything else
// (http:, javascript:, file:, data:, local network addresses …).
export function safeHttpsUrl(raw: unknown): URL | null {
  if (typeof raw !== 'string' || raw.length > 2048 || /[\u0000-\u001f\s]/.test(raw)) return null;
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || isLocalHost(u.hostname)) return null;
  return u;
}

export const siteHost = (raw: string) => safeHttpsUrl(raw)?.hostname.replace(/^www\./, '') || '';
