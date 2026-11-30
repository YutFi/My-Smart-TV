// Movie and TV information through the existing TMDB integration (needs the user's free key), and video search on
// the official anime channels through the YouTube Data API (needs the user's optional key).
import type { ListedLink, MediaResult } from '../../shared/search';

const TMDB_GENRES: Record<number, string> = {
  28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime', 99: 'Documentary', 18: 'Drama', 10751: 'Family', 14: 'Fantasy', 36: 'History', 27: 'Horror', 10402: 'Music',
  9648: 'Mystery', 10749: 'Romance', 878: 'Sci-Fi', 53: 'Thriller', 10752: 'War', 37: 'Western', 10759: 'Action & Adventure', 10765: 'Sci-Fi & Fantasy', 10762: 'Kids', 10764: 'Reality',
};
const ASIAN = ['KR', 'CN', 'JP', 'TH', 'TW', 'HK', 'MY', 'ID', 'PH', 'SG', 'VN', 'IN'];
const IMG = 'https://image.tmdb.org/t/p/w500';

// one raw entry of TMDB's /search/multi answer
export function mapTmdb(r: any): MediaResult | null {
  if (r?.media_type !== 'movie' && r?.media_type !== 'tv') return null;
  const genres: number[] = r.genre_ids || [];
  const countries: string[] = r.origin_country || [];
  const animation = genres.includes(16);
  const title = r.title || r.name || '';
  if (!title) return null;
  const asian = countries.some((c) => ASIAN.includes(c)) || ['ko', 'zh', 'ja', 'th'].includes(r.original_language);
  return {
    id: `tmdb:${r.media_type}:${r.id}`, provider: 'tmdb', type: r.media_type === 'tv' ? 'series' : 'movie', isFilm: r.media_type === 'movie', title,
    names: [...new Set([title, r.original_title, r.original_name].filter(Boolean))] as string[],
    year: parseInt(String(r.release_date || r.first_air_date || '').slice(0, 4), 10) || 0, overview: r.overview || '', poster: r.poster_path ? `${IMG}${r.poster_path}` : '',
    genres: genres.map((g) => TMDB_GENRES[g]).filter(Boolean), popularity: Math.min(1, Math.log10(1 + (r.popularity || 0)) / 3), episodes: 0,
    animation, asianDrama: r.media_type === 'tv' && !animation && asian && genres.includes(18), links: [],
  };
}

// "where to watch" as TMDB reports it for the user's region (data from JustWatch): names, plus TMDB's own page
export function tmdbLinks(providers: { link: string; flatrate: string[]; rent: string[]; buy: string[] } | null, homepageOf: (name: string) => string): ListedLink[] {
  if (!providers) return [];
  const groups: [string[], string][] = [[providers.flatrate, 'stream'], [providers.rent, 'rent'], [providers.buy, 'buy']];
  const out = new Map<string, ListedLink>();
  for (const [names, how] of groups) {
    for (const name of names) {
      const url = homepageOf(name) || providers.link;
      if (url && !out.has(name)) out.set(name, { site: name, url, from: 'TMDB', kind: 'region-listing', detail: how });
    }
  }
  return [...out.values()];
}

export interface ChannelVideo { sourceId: string; site: string; id: string; title: string; thumb: string }

export function youtubeChannels(key: () => string, fetchFn: typeof fetch = fetch) {
  const ids = new Map<string, string>();
  async function get(path: string, params: Record<string, string>, signal?: AbortSignal) {
    const u = new URL(`https://www.googleapis.com/youtube/v3/${path}`);
    u.search = new URLSearchParams({ ...params, key: key() }).toString();
    const r = await fetchFn(u.toString(), { signal });
    if (!r.ok) throw new Error(r.status === 403 ? 'YouTube refused the request (check the API key or its daily limit).' : `YouTube answered with an error (HTTP ${r.status}).`);
    return r.json() as Promise<any>;
  }
  return async function search(channels: { sourceId: string; site: string; handle: string }[], q: string, signal?: AbortSignal): Promise<ChannelVideo[]> {
    const found = await Promise.all(channels.map(async (c) => {
      let id = ids.get(c.handle);
      if (!id) { id = (await get('channels', { part: 'id', forHandle: c.handle }, signal)).items?.[0]?.id; if (id) ids.set(c.handle, id); }
      if (!id) return [];
      const j = await get('search', { part: 'snippet', type: 'video', channelId: id, q, maxResults: '8' }, signal);
      return (j.items || []).filter((i: any) => i.id?.videoId).map((i: any): ChannelVideo => ({ sourceId: c.sourceId, site: c.site, id: i.id.videoId, title: i.snippet.title, thumb: i.snippet.thumbnails?.medium?.url || '' }));
    }));
    return found.flat();
  };
}

// a channel video as a result, so it can be grouped with the title it names
export function mapVideo(v: ChannelVideo, names: (title: string) => string): MediaResult {
  const name = names(v.title);
  return {
    id: `youtube:${v.id}`, provider: 'youtube', type: 'anime', isFilm: false, title: name, names: [name], year: 0, overview: '', poster: v.thumb, genres: [], popularity: 0, episodes: 0, animation: true, asianDrama: false,
    links: [{ site: v.site, url: `https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`, from: 'YouTube', kind: 'video', detail: v.title }],
  };
}

// "《Chainsaw Man》#1 (ENG sub)【Ani-One】" → "Chainsaw Man"; "SPY×FAMILY - Episode 01 [English Sub]" → "SPY×FAMILY"
export function videoShowName(title: string): string {
  const quoted = /《([^》]{2,80})》/.exec(title)?.[1];
  if (quoted) return quoted.trim();
  return title.replace(/[\[【(（][^\]】)）]*[\]】)）]/g, ' ').split(/\s[-|–]\s|\s#\d|\s(?:Episode|Ep\.?)\s*\d|\t/i)[0].replace(/\s+/g, ' ').trim() || title;
}
