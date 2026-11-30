// IPC for universal search and streaming sources. The renderer can open only a configured website (the address is
// built here) or a link that a search in this session returned.
import { all, get, run, loadSettings } from '../db';
import * as tmdb from '../services/tmdb';
import * as launcher from '../services/launcher';
import { unseal } from '../services/security';
import { log } from '../services/log';
import { anilist } from './anilist';
import { mapTmdb, mapVideo, tmdbLinks, videoShowName, youtubeChannels } from './other-providers';
import { SearchManager, type SearchProvider } from './manager';
import { change, merge, readConfig, remove, reset, save, testConnection, type SourceConfig, type SourceInput } from './sources';
import { searchUrlFor, sourceFor, type MediaResult, type SearchReply, type StreamingSource } from '../../shared/search';
import { safeHttpsUrl } from '../../shared/urls';

const CONFIG_KEY = 'streaming_sources';
const loadConfig = (): SourceConfig => readConfig(get<{ value: string }>('SELECT value FROM meta WHERE key=?', CONFIG_KEY)?.value || '{}');
const storeConfig = (c: SourceConfig) => { run('INSERT INTO meta(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', CONFIG_KEY, JSON.stringify(c)); return merge(c); };
export const listSources = (): StreamingSource[] => merge(loadConfig());

const text = (v: unknown, max: number): string => { if (typeof v !== 'string' || !v.trim() || v.length > max) throw new Error('Invalid text value'); return v.trim(); };

// Kids profiles do not search the web; rating limits are passed on to TMDB.
function viewer(pid: unknown): { maxRating: string } {
  const p = get<{ kids: number; max_rating: string }>('SELECT kids, max_rating FROM profiles WHERE id=?', Number(pid));
  if (!p) throw new Error('Unknown profile');
  if (p.kids) throw new Error('Universal search is turned off for kids profiles.');
  return { maxRating: p.max_rating || 'all' };
}

const enabled = (id: string) => listSources().some((s) => s.id === id && s.enabled);
const ytKey = () => unseal(loadSettings().youtubeKey as unknown as string);

const issued = new Set<string>(); // links returned by searches in this session
const remember = (results: MediaResult[]) => { if (issued.size > 5000) issued.clear(); for (const r of results) for (const l of r.links) issued.add(l.url); return results; };

const ani = anilist();
const channels = youtubeChannels(ytKey);

const providers: SearchProvider[] = [
  { id: 'anilist', name: 'AniList (anime)', unavailable: () => null, search: (q, signal) => ani.search(q, signal) },
  {
    id: 'tmdb', name: 'TMDB (movies & TV)',
    unavailable: () => (tmdb.hasKey() ? null : { status: 'needs-key', message: 'Add a free TMDB key in Settings → Network for movie and TV details.' }),
    search: async (q, _s, ctx) => (await tmdb.searchRaw(q, ctx.maxRating === 'all' ? undefined : ctx.maxRating)).map(mapTmdb).filter((x): x is MediaResult => !!x),
  },
  {
    id: 'youtube', name: 'Official anime channels',
    unavailable: () => (!enabled('muse-asia') && !enabled('ani-one') ? { status: 'off', message: 'Muse Asia and Ani-One Asia are switched off.' }
      : ytKey() ? null : { status: 'needs-key', message: 'Add an optional YouTube API key in Settings → Network to search inside Muse Asia and Ani-One Asia.' }),
    search: async (q, signal) => {
      const list = listSources().filter((s) => s.enabled && (s.id === 'muse-asia' || s.id === 'ani-one')).map((s) => ({ sourceId: s.id, site: s.name, handle: new URL(s.homepage).pathname.slice(1) }));
      return (await channels(list, q, signal)).map((v) => mapVideo(v, videoShowName));
    },
  },
];

export const searchManager = new SearchManager(providers, 12000, (id, message) => log.warn(`Search provider ${id} failed`, message));

type Handle = (channel: string, fn: (e: unknown, ...args: any[]) => unknown) => void;

export function registerSearchIpc(handle: Handle) {
  handle('search:providers', () => searchManager.list());
  handle('search:run', async (_e, pid, requestId, providerId, query): Promise<SearchReply> => {
    const reply = await searchManager.search(text(requestId, 60), text(providerId, 30), text(query, 100), viewer(pid));
    remember(reply.results);
    return reply;
  });
  handle('search:cancel', (_e, requestId) => searchManager.cancel(text(requestId, 60)));
  handle('search:feed', async (_e, pid, kind) => {
    viewer(pid);
    if (kind !== 'trending' && kind !== 'popular') throw new Error('Unknown list');
    return remember(await cached(`feed:${kind}`, () => ani.feed(kind, AbortSignal.timeout(12000))));
  });
  handle('search:recommended', async (_e, pid, id) => {
    viewer(pid);
    const n = Number(/^anilist:(\d+)$/.exec(String(id))?.[1]);
    if (!n) throw new Error('Unknown title');
    return remember(await cached(`rec:${n}`, () => ani.recommended(n, AbortSignal.timeout(12000))));
  });
  // where TMDB says a movie or show can be watched in the user's region
  handle('search:watch', async (_e, pid, id) => {
    viewer(pid);
    const m = /^tmdb:(movie|tv):(\d+)$/.exec(String(id));
    if (!m) throw new Error('Unknown title');
    const detail = await tmdb.detail(m[1] as 'movie' | 'tv', Number(m[2]));
    const sources = listSources();
    const links = tmdbLinks(detail.providers, (name) => sourceFor(sources, { site: name, url: 'https://unknown.invalid.example/', from: 'TMDB', kind: 'region-listing' })?.homepage || '');
    links.forEach((l) => issued.add(l.url));
    return links;
  });

  handle('search:openSite', (_e, sourceId, query) => {
    const s = listSources().find((x) => x.id === sourceId);
    if (!s || !s.enabled) throw new Error('That website is not available.');
    const q = typeof query === 'string' ? query : '';
    const url = searchUrlFor(s, q) || s.homepage;
    if (!safeHttpsUrl(url)) throw new Error('That website address is not safe to open.');
    return launcher.launchUrl(url, { label: s.name });
  });
  handle('search:openLink', (_e, url) => {
    const link = text(url, 2048);
    if (!(issued.has(link) || listSources().some((s) => s.enabled && s.homepage === link)) || !safeHttpsUrl(link)) throw new Error('That link did not come from a search.');
    return launcher.launchUrl(link, { label: new URL(link).hostname });
  });

  handle('search:history', (_e, pid) => all<{ query: string }>('SELECT query FROM search_history WHERE profile_id=? ORDER BY updated DESC LIMIT 20', Number(pid)).map((r) => r.query));
  handle('search:remember', (_e, pid, query) => {
    const q = text(query, 100).replace(/\s+/g, ' ');
    if (q.length < 2) return;
    run('INSERT INTO search_history(profile_id,query,updated) VALUES (?,?,?) ON CONFLICT(profile_id,query) DO UPDATE SET query=excluded.query, updated=excluded.updated', Number(pid), q, Date.now());
    run('DELETE FROM search_history WHERE profile_id=? AND query NOT IN (SELECT query FROM search_history WHERE profile_id=? ORDER BY updated DESC LIMIT 20)', Number(pid), Number(pid));
  });
  handle('search:forget', (_e, pid) => { run('DELETE FROM search_history WHERE profile_id=?', Number(pid)); });

  handle('sources:list', () => listSources());
  handle('sources:save', (_e, input: SourceInput) => storeConfig(save(loadConfig(), input)));
  handle('sources:remove', (_e, id) => storeConfig(remove(loadConfig(), text(id, 60))));
  handle('sources:change', (_e, id, patch) => storeConfig(change(loadConfig(), text(id, 60), patch || {})));
  handle('sources:reset', () => storeConfig(reset(loadConfig())));
  handle('sources:test', (_e, id) => {
    const s = listSources().find((x) => x.id === id);
    if (!s) throw new Error('That website was not found.');
    return testConnection(s.homepage);
  });
}

// trending, popular and recommendation lists are kept for half an hour; identical requests share one call
const lists = new Map<string, { at: number; value: Promise<MediaResult[]> }>();
function cached(key: string, load: () => Promise<MediaResult[]>): Promise<MediaResult[]> {
  const hit = lists.get(key);
  if (hit && Date.now() - hit.at < 30 * 60_000) return hit.value;
  const value = load().catch((e) => { lists.delete(key); throw e; });
  lists.set(key, { at: Date.now(), value });
  return value;
}
