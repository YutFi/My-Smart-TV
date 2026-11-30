// The streaming source registry: official services bundled with the app, plus the websites a user adds. Only the
// user's changes are stored, so new defaults arrive with app updates and user entries survive them.
import { MEDIA_TYPES, SOURCE_CLASSES, type MediaType, type SourceClass, type StreamingSource } from '../../shared/search';
import { safeHttpsUrl } from '../../shared/urls';

const ALL: MediaType[] = ['anime', 'movie', 'series'];
const src = (id: string, name: string, homepage: string, searchUrl: string, classification: SourceClass, types: MediaType[], note = '', aliases: string[] = []): StreamingSource =>
  ({ id, name, homepage, searchUrl, classification, types, note, aliases: [name, ...aliases], builtin: true, enabled: true });

// A search address is listed only where it was seen to return results for the typed words (checked 2026-11-30).
export const DEFAULT_SOURCES: StreamingSource[] = [
  src('crunchyroll', 'Crunchyroll', 'https://www.crunchyroll.com/', 'https://www.crunchyroll.com/search?q={q}', 'official', ['anime'], 'Free and subscription titles'),
  src('muse-asia', 'Muse Asia', 'https://www.youtube.com/@MuseAsia', 'https://www.youtube.com/@MuseAsia/search?query={q}', 'free-official', ['anime'], 'Free on YouTube; some titles are limited by country', ['Muse Asia YouTube']),
  src('ani-one', 'Ani-One Asia', 'https://www.youtube.com/@AniOneAsia', 'https://www.youtube.com/@AniOneAsia/search?query={q}', 'free-official', ['anime'], 'Free on YouTube; some titles are limited by country', ['Ani-One', 'Ani-One Asia YouTube']),
  src('iqiyi', 'iQIYI', 'https://www.iq.com/', 'https://www.iq.com/search?query={q}', 'official', ALL, 'Free and subscription titles', ['iQ', 'iQ.com']),
  src('viu', 'Viu', 'https://www.viu.com/ott/my/en/', 'https://www.viu.com/ott/my/en/search?keyword={q}', 'official', ALL, 'Malaysian site; free and subscription titles'),
  src('wetv', 'WeTV', 'https://wetv.vip/', 'https://wetv.vip/en/search/{q}', 'official', ALL, 'Free and subscription titles'),
  src('netflix', 'Netflix', 'https://www.netflix.com/', 'https://www.netflix.com/search?q={q}', 'official', ALL, 'Subscription; sign in to see search results'),
  src('prime', 'Prime Video', 'https://www.primevideo.com/', 'https://www.primevideo.com/search/ref=atv_nb_sug?phrase={q}', 'official', ALL, 'Subscription, rent or buy', ['Amazon Prime Video', 'Amazon']),
  src('appletv', 'Apple TV', 'https://tv.apple.com/', 'https://tv.apple.com/search?term={q}', 'official', ['movie', 'series'], 'Subscription, rent or buy', ['Apple TV Plus', 'Apple TV+']),
  src('disney', 'Disney+', 'https://www.disneyplus.com/', '', 'official', ALL, 'Subscription', ['Disney Plus']),
  src('max', 'Max', 'https://www.max.com/', '', 'official', ['movie', 'series'], 'Subscription', ['HBO Max']),
  src('hotstar', 'Disney+ Hotstar', 'https://www.hotstar.com/', '', 'official', ALL, 'Subscription', ['Hotstar']),
  src('sooka', 'Astro / Sooka', 'https://www.sooka.my/', '', 'official', ['movie', 'series'], 'Subscription', ['sooka']),
  src('bilibili', 'Bilibili TV', 'https://www.bilibili.tv/', '', 'official', ['anime', 'series'], 'Free and subscription titles', ['Bilibili']),
  src('plex', 'Plex Free TV', 'https://watch.plex.tv/', '', 'free-official', ['movie', 'series'], 'Free with advertising', ['Plex', 'Plex Channel']),
  src('tonton', 'tonton', 'https://watch.tonton.com.my/', '', 'free-official', ['movie', 'series'], 'Sign-in required'),
  src('rtmklik', 'RTMKlik', 'https://rtmklik.rtm.gov.my/', '', 'free-official', ['series'], 'Government broadcaster'),
  src('youtube', 'YouTube', 'https://www.youtube.com/', 'https://www.youtube.com/results?search_query={q}', 'third-party', ALL, 'Anyone can upload; look for official channels'),
];

export const MAX_CUSTOM = 100;
export interface SourceConfig { custom: StreamingSource[]; overrides: Record<string, { enabled?: boolean; classification?: SourceClass }> }
export const EMPTY_CONFIG: SourceConfig = { custom: [], overrides: {} };

const isClass = (v: unknown): v is SourceClass => SOURCE_CLASSES.some((c) => c.id === v);

export interface SourceInput { id?: string; name: string; homepage: string; searchUrl?: string; classification?: SourceClass; types?: MediaType[] }

// Checks a website typed by the user. Throws a message that can be shown as it is.
export function validateInput(v: SourceInput): Omit<StreamingSource, 'id' | 'enabled'> {
  const name = typeof v?.name === 'string' ? v.name.trim() : '';
  if (!name || name.length > 40) throw new Error('Give the website a name of up to 40 characters.');
  const home = safeHttpsUrl(typeof v.homepage === 'string' ? v.homepage.trim() : '');
  if (!home) throw new Error('Enter a public website address that starts with https://');
  const search = typeof v.searchUrl === 'string' ? v.searchUrl.trim() : '';
  if (search) {
    const filled = safeHttpsUrl(search.split('{q}').join('test'));
    if (!search.includes('{q}')) throw new Error('The search address needs {q} where the words you search for belong.');
    if (!filled || filled.hostname !== safeHttpsUrl(search.split('{q}').join('other'))?.hostname) throw new Error('The search address must be an https address, with {q} after the website name.');
    if (filled.hostname.replace(/^www\./, '') !== home.hostname.replace(/^www\./, '')) throw new Error('The search address must belong to the same website.');
  }
  const types = Array.isArray(v.types) ? MEDIA_TYPES.filter((t) => v.types!.includes(t)) : MEDIA_TYPES;
  return { name, homepage: home.href, searchUrl: search, classification: isClass(v.classification) ? v.classification : 'unverified', types: types.length ? types : MEDIA_TYPES, builtin: false, note: 'Added by you', aliases: [name] };
}

// Stored data is validated again on the way in, so an edited database cannot introduce unsafe addresses.
export function readConfig(raw: string): SourceConfig {
  try {
    const j = JSON.parse(raw);
    const custom: StreamingSource[] = [];
    for (const s of Array.isArray(j?.custom) ? j.custom.slice(0, MAX_CUSTOM) : []) {
      try { if (typeof s.id === 'string' && /^user-[a-z0-9]+$/.test(s.id)) custom.push({ ...validateInput(s), id: s.id, enabled: s.enabled !== false }); } catch { /* drop invalid entry */ }
    }
    const overrides: SourceConfig['overrides'] = {};
    for (const [id, o] of Object.entries<any>(j?.overrides || {})) {
      overrides[id] = { ...(typeof o?.enabled === 'boolean' ? { enabled: o.enabled } : {}), ...(isClass(o?.classification) ? { classification: o.classification } : {}) };
    }
    return { custom, overrides };
  } catch { return { custom: [], overrides: {} }; }
}

export function merge(config: SourceConfig): StreamingSource[] {
  const builtins = DEFAULT_SOURCES.map((s) => ({ ...s, ...config.overrides[s.id] }));
  return [...builtins, ...config.custom];
}

const isBuiltin = (id: string) => DEFAULT_SOURCES.some((s) => s.id === id);
const requireCustom = (c: SourceConfig, id: string) => { const s = c.custom.find((x) => x.id === id); if (!s) throw new Error('That website was not found.'); return s; };

export function save(c: SourceConfig, input: SourceInput, now = Date.now()): SourceConfig {
  if (input?.id && isBuiltin(input.id)) throw new Error('Bundled services cannot be edited. You can switch them off or change their label.');
  const clean = validateInput(input);
  if (merge(c).some((s) => s.id !== input.id && s.name.toLowerCase() === clean.name.toLowerCase())) throw new Error('A website with that name already exists.');
  if (input.id) {
    const old = requireCustom(c, input.id);
    return { ...c, custom: c.custom.map((s) => (s === old ? { ...clean, id: old.id, enabled: old.enabled } : s)) };
  }
  if (c.custom.length >= MAX_CUSTOM) throw new Error(`Up to ${MAX_CUSTOM} websites can be added.`);
  let n = now; while (c.custom.some((s) => s.id === `user-${n.toString(36)}`)) n++;
  return { ...c, custom: [...c.custom, { ...clean, id: `user-${n.toString(36)}`, enabled: true }] };
}

export function remove(c: SourceConfig, id: string): SourceConfig {
  if (isBuiltin(id)) throw new Error('Bundled services cannot be removed. Switch them off instead.');
  requireCustom(c, id);
  return { ...c, custom: c.custom.filter((s) => s.id !== id) };
}

export function change(c: SourceConfig, id: string, patch: { enabled?: boolean; classification?: SourceClass }): SourceConfig {
  const clean = { ...(typeof patch?.enabled === 'boolean' ? { enabled: patch.enabled } : {}), ...(isClass(patch?.classification) ? { classification: patch.classification } : {}) };
  if (!Object.keys(clean).length) throw new Error('Nothing to change.');
  if (isBuiltin(id)) return { ...c, overrides: { ...c.overrides, [id]: { ...c.overrides[id], ...clean } } };
  const old = requireCustom(c, id);
  return { ...c, custom: c.custom.map((s) => (s === old ? { ...s, ...clean } : s)) };
}

// Restores the bundled services to how they ship. Websites you added stay.
export const reset = (c: SourceConfig): SourceConfig => ({ custom: c.custom, overrides: {} });

// Asks a website for its front page, following at most five https redirects.
export async function testConnection(url: string, fetchFn: typeof fetch = fetch): Promise<{ state: 'reachable' | 'blocked' | 'unavailable'; detail: string }> {
  let current = url;
  try {
    for (let hop = 0; hop <= 5; hop++) {
      if (!safeHttpsUrl(current)) return { state: 'unavailable', detail: 'It redirects to an address that is not a safe https website.' };
      const r = await fetchFn(current, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(12000) });
      const next = r.status >= 300 && r.status < 400 ? r.headers.get('location') : null;
      r.body?.cancel().catch(() => undefined);
      if (next) { current = new URL(next, current).href; continue; }
      const from = new URL(url).hostname.replace(/^www\./, ''); const to = new URL(current).hostname.replace(/^www\./, '');
      const moved = from === to || to.endsWith(`.${from}`) ? '' : ` It sends you to a different website: ${to}.`;
      if (r.ok) return { state: 'reachable', detail: `The website answered.${moved}` };
      if ([401, 403, 429].includes(r.status)) return { state: 'blocked', detail: `The website refused the automatic check (HTTP ${r.status}). It may still work in the browser.${moved}` };
      return { state: 'unavailable', detail: `The website answered with an error (HTTP ${r.status}).${moved}` };
    }
    return { state: 'unavailable', detail: 'Too many redirects.' };
  } catch { return { state: 'unavailable', detail: 'The website could not be reached from this PC.' }; }
}
