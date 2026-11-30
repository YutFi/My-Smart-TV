// Anime information from AniList's public GraphQL API (no key). Terms: https://docs.anilist.co/guide/terms-of-use
// AniList does not host video. The streaming links it keeps for a title are shown as "listed by AniList".
import type { ListedLink, MediaResult } from '../../shared/search';
import { safeHttpsUrl } from '../../shared/urls';

export const ANILIST_ENDPOINT = 'https://graphql.anilist.co';
const FIELDS = 'id title { romaji english native } synonyms description(asHtml: false) coverImage { large extraLarge } seasonYear startDate { year } genres episodes format popularity isAdult externalLinks { url site type language }';
const PAGE = `query ($search: String, $sort: [MediaSort]) { Page(perPage: 30) { media(type: ANIME, isAdult: false, search: $search, sort: $sort) { ${FIELDS} } } }`;
const RECOMMENDED = `query ($id: Int) { Media(id: $id, type: ANIME) { recommendations(sort: [RATING_DESC], perPage: 16) { nodes { mediaRecommendation { ${FIELDS} } } } } }`;

const plain = (html: unknown) => String(html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/\n{3,}/g, '\n\n').trim().slice(0, 3000);

export function mapAnime(m: any): MediaResult {
  const title = m.title?.english || m.title?.romaji || m.title?.native || 'Untitled';
  const poster = m.coverImage?.extraLarge || m.coverImage?.large;
  const links: ListedLink[] = (m.externalLinks || [])
    .filter((l: any) => l?.type === 'STREAMING' && safeHttpsUrl(l.url))
    .slice(0, 16)
    .map((l: any) => ({ site: `${String(l.site).slice(0, 60)}`, url: l.url, from: 'AniList' as const, kind: 'title' as const, detail: l.language ? String(l.language) : undefined }));
  return {
    id: `anilist:${m.id}`, provider: 'anilist', type: 'anime', isFilm: m.format === 'MOVIE', title,
    names: [...new Set([m.title?.english, m.title?.romaji, m.title?.native, ...(m.synonyms || [])].filter((x): x is string => typeof x === 'string' && !!x))].slice(0, 20),
    year: m.seasonYear || m.startDate?.year || 0, overview: plain(m.description), poster: safeHttpsUrl(poster) ? poster : '',
    genres: Array.isArray(m.genres) ? m.genres.slice(0, 8) : [], popularity: Math.min(1, Math.log10(1 + (m.popularity || 0)) / 6),
    episodes: m.episodes || 0, animation: true, asianDrama: false, links,
  };
}

export function anilist(fetchFn: typeof fetch = fetch) {
  async function query(q: string, variables: Record<string, unknown>, signal?: AbortSignal) {
    const res = await fetchFn(ANILIST_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ query: q, variables }), signal });
    if (res.status === 429) throw new Error('AniList is limiting requests. Wait a minute, then retry.');
    if (!res.ok) throw new Error(`AniList answered with an error (HTTP ${res.status}).`);
    const body: any = await res.json();
    if (!body?.data) throw new Error('AniList sent an unexpected answer.');
    return body.data;
  }
  const list = (media: any[]) => (media || []).filter((m) => m && !m.isAdult).map(mapAnime);
  return {
    search: async (text: string, signal?: AbortSignal) => list((await query(PAGE, { search: text, sort: ['SEARCH_MATCH'] }, signal)).Page?.media),
    feed: async (kind: 'trending' | 'popular', signal?: AbortSignal) => list((await query(PAGE, { sort: [kind === 'trending' ? 'TRENDING_DESC' : 'POPULARITY_DESC'] }, signal)).Page?.media),
    recommended: async (id: number, signal?: AbortSignal) => list(((await query(RECOMMENDED, { id }, signal)).Media?.recommendations?.nodes || []).map((n: any) => n.mediaRecommendation)),
  };
}
