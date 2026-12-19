// Picks the best icon of a web page from its HTML. Kept free of Electron imports so it can be unit-tested.

export interface IconCandidate { href: string; score: number }

const attr = (tag: string, name: string) => {
  const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  return m ? (m[2] ?? m[3] ?? m[4] ?? '').trim() : '';
};

/** Icons declared by <link rel="icon | shortcut icon | apple-touch-icon">, best first. Relative links are resolved against pageUrl. */
export function pickIcons(html: string, pageUrl: string): string[] {
  const out: IconCandidate[] = [];
  for (const tag of html.match(/<link\b[^>]*>/gi) || []) {
    const rel = attr(tag, 'rel').toLowerCase();
    if (!/(^|\s)(icon|apple-touch-icon(-precomposed)?|shortcut)(\s|$)/.test(rel) || /mask-icon/.test(rel)) continue;
    const href = attr(tag, 'href');
    if (!href) continue;
    let abs = '';
    try { abs = new URL(href.replace(/&amp;/g, '&'), pageUrl).toString(); } catch { continue; }
    if (!/^https?:/i.test(abs)) continue;
    const sizes = attr(tag, 'sizes').toLowerCase();
    const px = sizes === 'any' ? 256 : Math.max(0, ...(sizes.match(/\d+/g) || []).map(Number));
    const touch = rel.includes('apple-touch-icon');
    // big touch icons are the best-looking, then other big icons; a bare favicon of unknown size is the last resort
    out.push({ href: abs, score: (touch ? 1000 : 0) + Math.min(px || 32, 512) });
  }
  const seen = new Set<string>();
  return out.sort((a, b) => b.score - a.score).map((c) => c.href).filter((h) => (seen.has(h) ? false : (seen.add(h), true)));
}

/** Address-bar style hosts that must never be fetched for an icon (local machine and private networks). */
export function isPrivateHost(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h === '::1') return true;
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80');
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}
