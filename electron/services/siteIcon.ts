// Fetches the icon of a website (apple-touch-icon, then the page's icon links, then /favicon.ico) and caches it on disk,
// so a tile can show the real logo. Used for the built-in app tiles and for every website a user adds.
import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pickIcons, isPrivateHost } from './iconParse';
import { log } from './log';

const MAX_BYTES = 1_500_000;
const HIT_DAYS = 30;
const MISS_HOURS = 12; // a site with no icon (or offline) is tried again later
const inflight = new Map<string, Promise<string>>();

const dir = () => { const d = path.join(app.getPath('userData'), 'site-icons'); fs.mkdirSync(d, { recursive: true }); return d; };
const keyFor = (host: string) => crypto.createHash('sha1').update(host).digest('hex').slice(0, 20);

async function get(url: string, accept: string): Promise<Response | null> {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol) || isPrivateHost(u.hostname)) return null;
    const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(8000), headers: { accept, 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) MY-SMART-TV' } });
    if (!r.ok) return null;
    if (r.url && isPrivateHost(new URL(r.url).hostname)) return null; // a redirect into the local network
    return r;
  } catch { return null; }
}

async function image(url: string): Promise<string> {
  const r = await get(url, 'image/*');
  if (!r) return '';
  let type = (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const buf = Buffer.from(await r.arrayBuffer());
  if (!buf.length || buf.length > MAX_BYTES) return '';
  if (!type.startsWith('image/')) { if (/\.ico(\?|$)/i.test(url)) type = 'image/x-icon'; else return ''; }
  if (type === 'image/svg+xml' && /<script/i.test(buf.toString('utf8'))) return '';
  return `data:${type};base64,${buf.toString('base64')}`;
}

async function fetchIcon(pageUrl: string): Promise<string> {
  const origin = new URL(pageUrl).origin;
  const candidates: string[] = [];
  const page = await get(pageUrl, 'text/html');
  if (page && /html/i.test(page.headers.get('content-type') || 'html')) {
    const html = (await page.text()).slice(0, 400_000);
    candidates.push(...pickIcons(html, page.url || pageUrl));
  }
  candidates.push(`${origin}/apple-touch-icon.png`, `${origin}/favicon.ico`);
  for (const c of [...new Set(candidates)].slice(0, 6)) {
    const d = await image(c);
    if (d) return d;
  }
  return '';
}

/** The site's icon as a data: URL, or '' when none could be found. Cached on disk. */
export function siteIcon(pageUrl: string): Promise<string> {
  let host = '';
  try { const u = new URL(pageUrl); if (!/^https?:$/.test(u.protocol)) return Promise.resolve(''); host = u.hostname.toLowerCase(); } catch { return Promise.resolve(''); }
  const file = path.join(dir(), keyFor(host) + '.txt');
  try {
    const st = fs.statSync(file);
    const age = Date.now() - st.mtimeMs;
    const data = fs.readFileSync(file, 'utf8');
    if (data ? age < HIT_DAYS * 86400_000 : age < MISS_HOURS * 3600_000) return Promise.resolve(data);
  } catch { /* not cached yet */ }
  let p = inflight.get(host);
  if (!p) {
    p = fetchIcon(pageUrl).catch((e) => { log.warn(`Icon lookup failed for ${host}: ${e?.message || e}`); return ''; }).then((d) => {
      try { fs.writeFileSync(file, d); } catch { /* cache is optional */ }
      inflight.delete(host);
      return d;
    });
    inflight.set(host, p);
  }
  return p;
}
