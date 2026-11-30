// Universal search: the data model and the pure logic (grouping, ranking, filtering, "where to look" lists).
// Title information and availability are kept apart: a website is only shown as having a title when an information
// service actually listed it there. Every other website is offered as a search or a visit, clearly labelled.
import { safeHttpsUrl, siteHost } from './urls';

export type SourceClass = 'official' | 'free-official' | 'third-party' | 'unverified' | 'unavailable';
export const SOURCE_CLASSES: { id: SourceClass; label: string }[] = [
  { id: 'official', label: 'Official' }, { id: 'free-official', label: 'Free official' }, { id: 'third-party', label: 'Third-party' },
  { id: 'unverified', label: 'Unverified' }, { id: 'unavailable', label: 'Unavailable' },
];
export const classLabel = (c: SourceClass) => SOURCE_CLASSES.find((x) => x.id === c)?.label || 'Unverified';

export type MediaType = 'anime' | 'movie' | 'series';
export const MEDIA_TYPES: MediaType[] = ['anime', 'movie', 'series'];

export interface StreamingSource {
  id: string;
  name: string;
  homepage: string;
  searchUrl: string; // contains {q}; '' = the site has no search address we know works
  classification: SourceClass;
  types: MediaType[];
  builtin: boolean;
  enabled: boolean;
  note: string;
  aliases: string[]; // names information services use for this website
}

export interface ListedLink { site: string; url: string; from: 'AniList' | 'TMDB' | 'YouTube'; kind: 'title' | 'video' | 'region-listing'; detail?: string }

export interface MediaResult {
  id: string; // "anilist:<id>" or "tmdb:<movie|tv>:<id>"
  provider: string;
  type: MediaType;
  isFilm: boolean;
  title: string;
  names: string[]; // every title it is known by (English, romaji, native, synonyms)
  year: number; // 0 = unknown
  overview: string;
  poster: string;
  genres: string[];
  popularity: number; // 0..1 within its provider
  episodes: number; // 0 = unknown
  animation: boolean;
  asianDrama: boolean;
  links: ListedLink[];
}

export interface MediaGroup {
  key: string;
  main: MediaResult; // the member whose details are shown
  members: MediaResult[];
  names: string[];
  year: number;
  genres: string[];
  popularity: number;
  links: ListedLink[];
}

export const normalizeTitle = (s: string) =>
  s.normalize('NFKD').replace(/[̀-ͯ]/g, '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

// anime from one service and an animated film or show from another can be the same title; live action never is anime
function sameKind(a: MediaResult, b: MediaResult): boolean {
  if (a.type !== 'anime' && b.type !== 'anime') return a.type === b.type && a.animation === b.animation;
  const other = a.type === 'anime' ? b : a; const anime = other === a ? b : a;
  return other.type === 'anime' ? a.isFilm === b.isFilm : other.animation && other.isFilm === anime.isFilm;
}
const sameYear = (a: number, b: number) => !a || !b || Math.abs(a - b) <= 1;
const unique = <T>(list: T[], key: (x: T) => string) => [...new Map(list.map((x) => [key(x), x])).values()];

// One card per title: results sharing a name, kind and year are merged. Anime details are preferred.
export function groupResults(results: MediaResult[]): MediaGroup[] {
  const groups: { members: MediaResult[]; names: Set<string> }[] = [];
  const ordered = unique(results, (r) => r.id).sort((a, b) => Number(b.type === 'anime') - Number(a.type === 'anime'));
  for (const r of ordered) {
    const names = r.names.concat(r.title).map(normalizeTitle).filter((n) => n.length > 1);
    // two entries from the same service are different titles, even when a synonym coincides
    const g = groups.find((x) => names.some((n) => x.names.has(n)) && x.members.every((m) => m.provider !== r.provider && sameKind(m, r) && sameYear(m.year, r.year)));
    if (g) { g.members.push(r); names.forEach((n) => g.names.add(n)); } else groups.push({ members: [r], names: new Set(names) });
  }
  return groups.map((g) => {
    const main = g.members.find((m) => m.type === 'anime') || g.members[0];
    return {
      key: main.id, main, members: g.members,
      names: unique(g.members.flatMap((m) => [m.title, ...m.names]).filter(Boolean), normalizeTitle),
      year: main.year || g.members.find((m) => m.year)?.year || 0,
      genres: unique(g.members.flatMap((m) => m.genres), (x) => x.toLowerCase()),
      popularity: Math.max(...g.members.map((m) => m.popularity)),
      links: unique(g.members.flatMap((m) => m.links), (l) => l.url),
    };
  });
}

export function relevance(g: MediaGroup, query: string): number {
  const q = normalizeTitle(query);
  if (!q) return 0;
  const words = q.split(' ');
  // the titles shown to the viewer count in full; nicknames and synonyms count less
  const shown = new Set(g.members.map((m) => normalizeTitle(m.title)));
  let best = 0;
  for (const name of g.names.map(normalizeTitle)) {
    const score = name === q ? 100 : name.startsWith(q) ? 80 : name.includes(q) ? 65 : words.every((w) => name.includes(w)) ? 55 : (words.filter((w) => name.includes(w)).length / words.length) * 30;
    best = Math.max(best, shown.has(name) ? score : score * 0.75);
  }
  return best + g.popularity * 30;
}

export type TypeFilter = 'all' | 'anime' | 'movie' | 'series' | 'asian-drama' | 'animation';
export const TYPE_FILTERS: { id: TypeFilter; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'anime', label: 'Anime' }, { id: 'movie', label: 'Movies' }, { id: 'series', label: 'TV Series' }, { id: 'asian-drama', label: 'Asian Drama' }, { id: 'animation', label: 'Animation' },
];
export type SortOrder = 'relevance' | 'newest' | 'oldest' | 'az' | 'popularity';
export const SORT_ORDERS: { value: SortOrder; label: string }[] = [
  { value: 'relevance', label: 'Most relevant' }, { value: 'newest', label: 'Newest' }, { value: 'oldest', label: 'Oldest' }, { value: 'az', label: 'Alphabetical' }, { value: 'popularity', label: 'Popularity' },
];
export interface Filters { type: TypeFilter; genre: string; year: number }

export function matchesType(g: MediaGroup, t: TypeFilter): boolean {
  if (t === 'all') return true;
  if (t === 'anime') return g.members.some((m) => m.type === 'anime');
  if (t === 'movie') return g.members.some((m) => m.type === 'movie' || (m.type === 'anime' && m.isFilm));
  if (t === 'series') return g.members.some((m) => m.type === 'series' || (m.type === 'anime' && !m.isFilm));
  if (t === 'asian-drama') return g.members.some((m) => m.asianDrama);
  return g.members.some((m) => m.animation);
}

export function arrange(groups: MediaGroup[], f: Filters, sort: SortOrder, query: string): MediaGroup[] {
  const shown = groups.filter((g) => matchesType(g, f.type) && (!f.genre || g.genres.includes(f.genre)) && (!f.year || g.year === f.year));
  const byName = (a: MediaGroup, b: MediaGroup) => a.main.title.localeCompare(b.main.title);
  const compare: Record<SortOrder, (a: MediaGroup, b: MediaGroup) => number> = {
    relevance: (a, b) => relevance(b, query) - relevance(a, query) || b.popularity - a.popularity,
    newest: (a, b) => (b.year || -1) - (a.year || -1),
    oldest: (a, b) => (a.year || 9999) - (b.year || 9999),
    az: byName,
    popularity: (a, b) => b.popularity - a.popularity,
  };
  return shown.sort((a, b) => compare[sort](a, b) || byName(a, b));
}

// the address that searches a website for the text, or '' when the website has no known search address
export function searchUrlFor(s: Pick<StreamingSource, 'searchUrl'>, query: string): string {
  const q = query.trim().slice(0, 100);
  if (!s.searchUrl || !q) return '';
  const url = s.searchUrl.split('{q}').join(encodeURIComponent(q));
  return safeHttpsUrl(url) ? url : '';
}

export function sourceFor(sources: StreamingSource[], link: ListedLink): StreamingSource | undefined {
  const host = siteHost(link.url);
  const name = normalizeTitle(link.site);
  const channel = (u: string) => { const x = safeHttpsUrl(u); return x?.pathname.toLowerCase().split('/')[1] || ''; };
  // YouTube links belong to a particular channel only when the address or name says so
  if (host === 'youtube.com' || host === 'youtu.be') {
    return sources.find((s) => siteHost(s.homepage) === 'youtube.com' && channel(s.homepage).startsWith('@') && (channel(s.homepage) === channel(link.url) || s.aliases.some((a) => normalizeTitle(a) === name)))
      || sources.find((s) => s.id === 'youtube');
  }
  return sources.find((s) => s.aliases.some((a) => normalizeTitle(a) === name)) || sources.find((s) => { const h = siteHost(s.homepage); return !!h && (host === h || host.endsWith(`.${h}`)); });
}

export type SiteState = 'listed' | 'search' | 'visit';
export interface SiteRow { key: string; name: string; sourceId: string; classification: SourceClass | ''; state: SiteState; url: string; label: string }

// Where to look for a title: websites an information service listed it on come first, then every other enabled
// website as a search (or a visit when it has no search address).
export function sitesFor(title: string, types: MediaType[], links: ListedLink[], sources: StreamingSource[], classes: SourceClass[] = []): SiteRow[] {
  const rows: SiteRow[] = [];
  const done = new Set<string>();
  for (const l of links) {
    if (!safeHttpsUrl(l.url)) continue;
    const s = sourceFor(sources, l);
    if (s && !s.enabled) continue;
    const label = l.kind === 'video' ? `Video found by ${l.from}: ${l.detail || ''}`.trim() : l.kind === 'region-listing' ? `Listed by ${l.from} for your region` : `Title page listed by ${l.from}`;
    rows.push({ key: l.url, name: s?.name || l.site, sourceId: s?.id || '', classification: s?.classification || 'unverified', state: 'listed', url: l.url, label });
    if (s) done.add(s.id);
  }
  for (const s of sources) {
    if (!s.enabled || done.has(s.id) || (types.length && !s.types.some((t) => types.includes(t)))) continue;
    const url = searchUrlFor(s, title);
    rows.push({ key: s.id, name: s.name, sourceId: s.id, classification: s.classification, state: url ? 'search' : 'visit', url: url || s.homepage,
      label: url ? 'Search this website — availability not confirmed' : 'Open the website and search there — availability not confirmed' });
  }
  const order: Record<SiteState, number> = { listed: 0, search: 1, visit: 2 };
  return rows.filter((r) => !classes.length || (r.classification !== '' && classes.includes(r.classification))).sort((a, b) => order[a.state] - order[b.state]);
}

export type ProviderStatus = 'ready' | 'off' | 'needs-key';
export interface SearchProviderInfo { id: string; name: string; status: ProviderStatus; message: string }
export interface SearchReply { status: 'ok' | 'error' | 'cancelled' | 'unavailable'; results: MediaResult[]; error?: string }
export interface ConnectionTest { state: 'reachable' | 'blocked' | 'unavailable'; detail: string }
