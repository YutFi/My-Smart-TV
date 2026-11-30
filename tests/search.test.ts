// Grouping, ranking, filtering and the "where to watch" rows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrange, groupResults, normalizeTitle, searchUrlFor, sitesFor, sourceFor, type MediaResult } from '../shared/search';
import { DEFAULT_SOURCES } from '../electron/search/sources';
import { mapAnime } from '../electron/search/anilist';
import { mapTmdb, mapVideo, tmdbLinks, videoShowName } from '../electron/search/other-providers';
import { safeHttpsUrl } from '../shared/urls';

const result = (over: Partial<MediaResult> & { id: string; title: string }): MediaResult => ({ provider: over.id.split(':')[0], type: 'anime', isFilm: false, names: [over.title], year: 2019, overview: '', poster: '', genres: [], popularity: 0.5, episodes: 0, animation: true, asianDrama: false, links: [], ...over });
const all = { type: 'all' as const, genre: '', year: 0 };

const slayer = mapAnime({ id: 101922, title: { english: 'Demon Slayer: Kimetsu no Yaiba', romaji: 'Kimetsu no Yaiba', native: '鬼滅の刃' }, synonyms: ['KnY'], seasonYear: 2019, format: 'TV', episodes: 26, genres: ['Action'], popularity: 800000,
  externalLinks: [{ site: 'Crunchyroll', url: 'https://www.crunchyroll.com/series/GY5P48XEY/demon-slayer', type: 'STREAMING' }, { site: 'Netflix', url: 'https://www.netflix.com/title/81091393', type: 'STREAMING' }, { site: 'Bad', url: 'http://insecure.example.com/', type: 'STREAMING' }, { site: 'Twitter', url: 'https://twitter.com/x', type: 'SOCIAL' }] });
const tmdbSlayer = mapTmdb({ media_type: 'tv', id: 85937, name: 'Demon Slayer: Kimetsu no Yaiba', original_name: '鬼滅の刃', first_air_date: '2019-04-06', genre_ids: [16, 10759], origin_country: ['JP'], popularity: 200 })!;

test('English, Japanese and alternative titles are all kept', () => {
  assert.deepEqual(slayer.names, ['Demon Slayer: Kimetsu no Yaiba', 'Kimetsu no Yaiba', '鬼滅の刃', 'KnY']);
  assert.equal(slayer.links.length, 2, 'only https streaming links');
});

test('the same title from two services becomes one card', () => {
  const g = groupResults([tmdbSlayer, slayer]);
  assert.equal(g.length, 1);
  assert.equal(g[0].main.provider, 'anilist');
  assert.equal(g[0].members.length, 2);
  assert.ok(g[0].genres.includes('Animation') && g[0].genres.includes('Action'));
});

test('different titles stay apart', () => {
  const live = result({ id: 'tmdb:tv:1', title: 'One Piece', type: 'series', animation: false, year: 2023 });
  const anime = result({ id: 'anilist:21', title: 'One Piece', year: 1999 });
  assert.equal(groupResults([live, anime]).length, 2, 'live action is not the anime');
  assert.equal(groupResults([result({ id: 'anilist:1', title: 'Show', year: 2010 }), result({ id: 'tmdb:tv:2', title: 'Show', type: 'series', year: 2020 })]).length, 2, 'different years');
  assert.equal(groupResults([result({ id: 'anilist:1', title: 'Season A', names: ['Same Synonym'] }), result({ id: 'anilist:2', title: 'Season B', names: ['Same Synonym'] })]).length, 2, 'one service lists them separately');
  assert.equal(groupResults([result({ id: 'anilist:1', title: 'X Film', isFilm: true }), result({ id: 'tmdb:tv:2', title: 'X Film', type: 'series' })]).length, 2, 'a film is not a series');
  assert.equal(groupResults([slayer, slayer]).length, 1);
});

test('Japanese text keeps its voicing marks', () => {
  assert.notEqual(normalizeTitle('が'), normalizeTitle('か'));
  assert.equal(normalizeTitle('Pokémon: The-Movie'), 'pokemon the movie');
});

test('filters and sorting', () => {
  const drama = mapTmdb({ media_type: 'tv', id: 2, name: 'Drama K', genre_ids: [18], origin_country: ['KR'], first_air_date: '2021-01-01', popularity: 900 })!;
  const film = mapTmdb({ media_type: 'movie', id: 3, title: 'Alpha Movie', genre_ids: [28], release_date: '2001-01-01', popularity: 1 })!;
  const g = groupResults([slayer, drama, film]);
  const ids = (type: any, sort: any = 'az', q = '') => arrange([...g], { ...all, type }, sort, q).map((x) => x.main.title);
  assert.deepEqual(ids('asian-drama'), ['Drama K']);
  assert.deepEqual(ids('movie'), ['Alpha Movie']);
  assert.deepEqual(ids('anime'), ['Demon Slayer: Kimetsu no Yaiba']);
  assert.deepEqual(ids('animation'), ['Demon Slayer: Kimetsu no Yaiba']);
  assert.deepEqual(ids('series'), ['Demon Slayer: Kimetsu no Yaiba', 'Drama K']);
  assert.deepEqual(ids('all', 'newest'), ['Drama K', 'Demon Slayer: Kimetsu no Yaiba', 'Alpha Movie']);
  assert.deepEqual(ids('all', 'oldest'), ['Alpha Movie', 'Demon Slayer: Kimetsu no Yaiba', 'Drama K']);
  assert.equal(ids('all', 'relevance', 'kimetsu')[0], 'Demon Slayer: Kimetsu no Yaiba');
  assert.equal(ids('all', 'relevance', 'dram')[0], 'Drama K', 'partial title');
  assert.equal(ids('all', 'popularity')[0], 'Drama K');
  assert.deepEqual(arrange([...g], { type: 'all', genre: 'Action', year: 2001 }, 'az', '').map((x) => x.main.title), ['Alpha Movie']);
});

test('a famous title outranks an obscure show that only has the words as a nickname', () => {
  const nickname = result({ id: 'anilist:9', title: 'Onigiri', names: ['Onigiri', 'Demon Slayer'], popularity: 0.6 });
  const g = groupResults([nickname, { ...slayer, popularity: 0.98 }]);
  assert.equal(arrange(g, all, 'relevance', 'demon slayer')[0].main.id, slayer.id);
});

test('where to watch: listed websites come first and the rest are only offered as searches or visits', () => {
  const rows = sitesFor(slayer.title, ['anime'], slayer.links, DEFAULT_SOURCES);
  const listed = rows.filter((r) => r.state === 'listed');
  assert.deepEqual(listed.map((r) => r.name), ['Crunchyroll', 'Netflix']);
  assert.ok(listed.every((r) => /listed by AniList/.test(r.label)));
  assert.ok(rows.filter((r) => r.state !== 'listed').every((r) => /availability not confirmed/i.test(r.label)));
  assert.equal(rows.filter((r) => r.sourceId === 'crunchyroll').length, 1, 'no second row for a listed website');
  assert.equal(rows.find((r) => r.sourceId === 'muse-asia')!.url, `https://www.youtube.com/@MuseAsia/search?query=${encodeURIComponent(slayer.title)}`);
  assert.equal(rows.find((r) => r.sourceId === 'bilibili')!.state, 'visit');
  assert.ok(!rows.some((r) => r.sourceId === 'appletv'), 'Apple TV is not offered for anime');
});

test('where to watch respects switched-off websites and the website filter', () => {
  const sources = DEFAULT_SOURCES.map((s) => (s.id === 'netflix' ? { ...s, enabled: false } : s));
  assert.ok(!sitesFor('x', ['anime'], slayer.links, sources).some((r) => r.sourceId === 'netflix'));
  const free = sitesFor('x', ['anime'], slayer.links, DEFAULT_SOURCES, ['free-official']);
  assert.deepEqual(free.map((r) => r.sourceId), ['muse-asia', 'ani-one']);
});

test('YouTube links are credited to the right channel', () => {
  const muse = { site: 'YouTube', url: 'https://www.youtube.com/playlist?list=x', from: 'AniList' as const, kind: 'title' as const };
  assert.equal(sourceFor(DEFAULT_SOURCES, muse)!.id, 'youtube');
  assert.equal(sourceFor(DEFAULT_SOURCES, { ...muse, site: 'Muse Asia' })!.id, 'muse-asia');
  const video = mapVideo({ sourceId: 'ani-one', site: 'Ani-One Asia', id: 'abc', title: '《Chainsaw Man》#1 (ENG sub)【Ani-One Asia】', thumb: '' }, videoShowName);
  assert.equal(video.title, 'Chainsaw Man');
  assert.equal(sourceFor(DEFAULT_SOURCES, video.links[0])!.id, 'ani-one');
  assert.equal(videoShowName('SPY×FAMILY - Episode 01 [English Sub]'), 'SPY×FAMILY');
});

test('TMDB region listings use the matching website, or TMDB’s own page', () => {
  const links = tmdbLinks({ link: 'https://www.themoviedb.org/tv/1/watch', flatrate: ['Netflix', 'Unknown Service'], rent: ['Netflix'], buy: [] }, (n) => (n === 'Netflix' ? 'https://www.netflix.com/' : ''));
  assert.deepEqual(links.map((l) => [l.site, l.url, l.detail]), [['Netflix', 'https://www.netflix.com/', 'stream'], ['Unknown Service', 'https://www.themoviedb.org/tv/1/watch', 'stream']]);
});

test('every bundled website has safe addresses, and search addresses encode what was typed', () => {
  for (const s of DEFAULT_SOURCES) {
    assert.ok(safeHttpsUrl(s.homepage), s.id);
    if (s.searchUrl) assert.ok(s.searchUrl.includes('{q}') && searchUrlFor(s, 'a'), s.id);
  }
  assert.equal(new Set(DEFAULT_SOURCES.map((s) => s.id)).size, DEFAULT_SOURCES.length);
  assert.equal(searchUrlFor(DEFAULT_SOURCES[0], ' a&b #?/ '), 'https://www.crunchyroll.com/search?q=a%26b%20%23%3F%2F');
  assert.equal(searchUrlFor(DEFAULT_SOURCES[0], '  '), '');
});
