// Anime & universal search: one search box for anime, movies and series, results grouped by title, and for every
// title the websites where it is listed or can be searched.
import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { nav, pid, toast, useApp, useAsync } from '../lib/app';
import { useKeys } from '../lib/nav';
import { openSiteRow, useUniversalSearch } from '../lib/search';
import { Art, Button, Card, EmptyState, Focusable, Loading, Modal, Picker, Pill, Row } from '../components/ui';
import { PageScroll } from '../components/content';
import { Header } from './Titles';
import {
  SORT_ORDERS, SOURCE_CLASSES, TYPE_FILTERS, arrange, classLabel, groupResults, sitesFor,
  type Filters, type ListedLink, type MediaGroup, type MediaType, type SiteRow, type SortOrder, type SourceClass, type StreamingSource,
} from '../../shared/search';

const KEYS = ['abcdefg', 'hijklmn', 'opqrstu', 'vwxyz12', '3456789', '0 -.:!⌫'];
const CLASS_COLOR: Record<SourceClass, string> = { official: 'bg-emerald-600', 'free-official': 'bg-teal-600', 'third-party': 'bg-amber-600', unverified: 'bg-slate-600', unavailable: 'bg-red-700' };
const typeText = (g: MediaGroup) => (g.main.type === 'anime' ? (g.main.isFilm ? 'Anime film' : 'Anime') : g.main.asianDrama ? 'Asian drama' : g.main.type === 'movie' ? 'Movie' : 'TV series');

// what was last opened, so that returning to this screen keeps the search and offers related titles
let lastQuery = '';
let lastAnime: { id: string; title: string } | null = null;

function ResultCard({ g, fk, onOpen }: { g: MediaGroup; fk: string; onOpen: () => void }) {
  const listed = new Set(g.links.map((l) => l.site)).size;
  return <Card fk={fk} shape="poster" title={g.main.title} sub={[g.year || '', typeText(g)].filter(Boolean).join(' · ')} image={g.main.poster}
    badge={listed ? `LISTED ON ${listed}` : undefined} onSelect={onOpen} />;
}

export function AnimeSearch() {
  const { profile } = useApp();
  const [q, setQ] = useState(lastQuery);
  const [filters, setFilters] = useState<Filters>({ type: 'all', genre: '', year: 0 });
  const [sort, setSort] = useState<SortOrder>('relevance');
  const [classes, setClasses] = useState<SourceClass[]>([]);
  const [pick, setPick] = useState<'genre' | 'year' | 'sort' | 'class' | null>(null);
  const [open, setOpen] = useState<MediaGroup | null>(null);
  const query = q.trim();
  const searching = query.length >= 2;
  const kids = !!profile?.kids;
  const { providers, retry, results, loading } = useUniversalSearch(kids ? '' : q);
  const sources = useAsync(() => api.universal.sources(), []);
  const history = useAsync(() => api.universal.history(pid()), [profile?.id, open]);
  const trending = useAsync(() => (kids ? Promise.resolve([]) : api.universal.feed(pid(), 'trending')), [profile?.id]);
  const popular = useAsync(() => (kids ? Promise.resolve([]) : api.universal.feed(pid(), 'popular')), [profile?.id]);
  const recommended = useAsync(() => (lastAnime && !kids ? api.universal.recommended(pid(), lastAnime.id) : Promise.resolve([])), [profile?.id, open]);
  useEffect(() => { lastQuery = q; }, [q]);

  useKeys((e) => {
    if (open || pick || !e.ev) return false;
    if (e.k === 'char') { setQ((s) => (s + e.ch).slice(0, 100)); return true; }
    if (e.k === 'space') { setQ((s) => (s ? `${s} ` : s)); return true; }
    if (e.k === 'backspace' && q) { setQ((s) => s.slice(0, -1)); return true; }
    return false;
  });

  const groups = useMemo(() => groupResults(results), [results]);
  const shown = useMemo(() => arrange([...groups], filters, sort, query), [groups, filters, sort, query]);
  const genres = useMemo(() => [...new Set(groups.flatMap((g) => g.genres))].sort(), [groups]);
  const years = useMemo(() => [...new Set(groups.map((g) => g.year).filter(Boolean))].sort((a, b) => b - a), [groups]);
  const suggestions = useMemo(() => (searching ? [...groups].sort((a, b) => b.popularity - a.popularity).map((g) => g.main.title) : history.data || []).filter((t) => t.toLowerCase() !== query.toLowerCase()).slice(0, 6), [searching, groups, history.data, query]);

  const show = (g: MediaGroup) => {
    if (searching) api.universal.remember(pid(), query).catch(() => undefined);
    if (g.main.type === 'anime' && g.main.provider === 'anilist') lastAnime = { id: g.main.id, title: g.main.title };
    setOpen(g);
  };
  const add = (c: string) => setQ((s) => (c === '⌫' ? s.slice(0, -1) : (s + c).slice(0, 100)));
  // websites matching the typed words, whether or not any information service knows the title
  const direct: SiteRow[] = searching && sources.data ? sitesFor(query, [], [], sources.data, classes).filter((r) => r.state === 'search') : [];

  if (kids) return <PageScroll><EmptyState icon="🔒" title="Search is turned off for kids profiles" message="Universal search opens websites. Switch to a regular profile to use it." /></PageScroll>;

  const feedRow = (title: string, subtitle: string, list: typeof trending, prefix: string) => {
    const items = arrange(groupResults(list.data || []), filters, 'popularity', '');
    if (list.loading) return <Row flush title={title} subtitle="Loading…"><div className="h-[6rem]" /></Row>;
    if (list.error) return <Row flush title={title} subtitle={subtitle}><Card fk={`${prefix}:retry`} shape="wide" title="Could not load this list" sub="Press to retry" icon="↻" onSelect={list.reload} /></Row>;
    return items.length ? <Row flush title={title} subtitle={subtitle}>{items.map((g) => <ResultCard key={g.key} g={g} fk={`${prefix}:${g.key}`} onOpen={() => show(g)} />)}</Row> : null;
  };

  return (
    <PageScroll>
      <Header title="Anime & Universal Search" subtitle="One search for anime, movies and series, then choose where to watch" />
      <div className="flex gap-[2rem] px-[3.5rem]">
        <aside className="w-[21rem] shrink-0">
          <div data-testid="query" className="mb-[0.7rem] min-h-[3.4rem] rounded-xl border border-white/15 bg-black/40 px-[1rem] py-[0.5rem] text-[1.5rem]">{q || <span className="text-white/35">Search a title…</span>}</div>
          <div className="flex flex-col gap-[0.35rem]">
            {KEYS.map((row, ri) => (
              <div key={ri} className="flex gap-[0.35rem]">
                {row.split('').map((c, ci) => <Focusable key={c + ci} fk={`ak:${c}`} autoFocus={ri === 0 && ci === 0} onSelect={() => add(c)} className="f-key flex h-[2.7rem] flex-1 items-center justify-center text-[1.2rem] font-semibold">{c === ' ' ? '␣' : c}</Focusable>)}
              </div>
            ))}
            <Focusable fk="ak:clear" onSelect={() => setQ('')} className="f-key mt-[0.2rem] flex h-[2.5rem] items-center justify-center text-[1.05rem]">Clear</Focusable>
          </div>
          {suggestions.length > 0 && (
            <div className="mt-[1rem] flex flex-col gap-[0.35rem]">
              <div className="text-[0.9rem] font-bold uppercase tracking-[0.2em] text-accent-cyan">{searching ? 'Suggestions' : 'Recent searches'}</div>
              {suggestions.map((s) => <Focusable key={s} fk={`sug:${s}`} onSelect={() => setQ(s)} className="f-tile px-[0.9rem] py-[0.45rem] text-[1.05rem]"><div className="truncate">{s}</div></Focusable>)}
              {!searching && <Focusable fk="sug:clear" onSelect={async () => { await api.universal.forget(pid()); history.reload(); }} className="f-tile px-[0.9rem] py-[0.4rem] text-[0.95rem] text-white/55">✕ Clear history</Focusable>}
            </div>
          )}
          <p className="mt-[0.8rem] text-[0.9rem] leading-snug text-white/40">Titles you search are sent to AniList, and to TMDB or YouTube if you added a key.</p>
        </aside>

        <section className="-ml-[0.5rem] min-w-0 flex-1">
          <div className="flex flex-wrap gap-[0.5rem] px-[0.5rem] pb-[0.5rem]">
            {TYPE_FILTERS.map((t) => <Pill key={t.id} fk={`type:${t.id}`} active={filters.type === t.id} onSelect={() => setFilters({ ...filters, type: t.id })}>{t.label}</Pill>)}
          </div>
          <div className="flex flex-wrap gap-[0.5rem] px-[0.5rem] pb-[0.5rem]">
            <Pill fk="f:genre" onSelect={() => setPick('genre')}>Genre: {filters.genre || 'All'}</Pill>
            <Pill fk="f:year" onSelect={() => setPick('year')}>Year: {filters.year || 'All'}</Pill>
            <Pill fk="f:class" onSelect={() => setPick('class')}>Websites: {classes.length ? classes.map(classLabel).join(', ') : 'All'}</Pill>
            {searching && <Pill fk="f:sort" onSelect={() => setPick('sort')}>Sort: {SORT_ORDERS.find((s) => s.value === sort)!.label}</Pill>}
            <Pill fk="f:manage" onSelect={() => nav.go('settings', { section: 'sources' })}>⚙ Manage sources</Pill>
          </div>

          <div className="-mr-[3rem]">
            {searching ? (
              <>
                <div className="flex flex-wrap items-center gap-[0.6rem] pb-[0.4rem] pl-[0.5rem] pr-[3.5rem]">
                  {providers.map((p) => (
                    p.phase === 'failed'
                      ? <Pill key={p.id} fk={`retry:${p.id}`} onSelect={() => retry(p.id)}>⚠ {p.name}: {p.error} — Retry</Pill>
                      : <span key={p.id} className="rounded-full bg-white/[0.07] px-[0.9rem] py-[0.35rem] text-[0.95rem] text-white/70">{p.phase === 'loading' ? '⏳' : p.phase === 'done' ? '✓' : 'ⓘ'} {p.name}{p.phase === 'done' ? `: ${p.count}` : p.phase === 'unavailable' ? `: ${p.error}` : '…'}</span>
                  ))}
                </div>
                {shown.length > 0 && (
                  <div data-testid="results" className="grid gap-x-[0.2rem] pl-[0rem] pr-[3rem]" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(14.6rem, 1fr))' }}>
                    {shown.slice(0, 60).map((g) => <ResultCard key={g.key} g={g} fk={`res:${g.key}`} onOpen={() => show(g)} />)}
                  </div>
                )}
                {!shown.length && loading && <Loading label="Searching…" />}
                {!shown.length && !loading && providers.length > 0 && <div className="py-[1rem] pl-[0.5rem] pr-[3.5rem] text-[1.2rem] text-white/55">No title information found for “{query}”{filters.type !== 'all' || filters.genre || filters.year ? ' with these filters' : ''}. You can still search the websites below.</div>}
                {direct.length > 0 && (
                  <Row flush title={`Search websites for “${query}”`} subtitle="Opens each website's own search. Availability not confirmed.">
                    {direct.map((r) => <Card key={r.key} fk={`direct:${r.key}`} shape="wide" width={17} title={r.name} sub={classLabel(r.classification as SourceClass)} icon="🔎" onSelect={() => openSiteRow(r, query)} />)}
                  </Row>
                )}
              </>
            ) : (
              <>
                {lastAnime && feedRow(`Because you opened “${lastAnime.title}”`, 'Recommendations from AniList', recommended, 'rec')}
                {feedRow('Trending anime', 'From AniList', trending, 'trend')}
                {feedRow('Popular anime', 'From AniList', popular, 'pop')}
              </>
            )}
          </div>
        </section>
      </div>

      {open && <TitleSources group={open} sources={sources.data || []} classes={classes} onClose={() => setOpen(null)} />}
      {pick === 'genre' && <Picker title="Genre" value={filters.genre} options={[{ value: '', label: 'All genres' }, ...(searching ? genres : [...new Set([...(trending.data || []), ...(popular.data || [])].flatMap((r) => r.genres))].sort()).map((g) => ({ value: g, label: g }))]} onPick={(genre) => setFilters({ ...filters, genre })} onClose={() => setPick(null)} />}
      {pick === 'year' && <Picker title="Release year" value={filters.year} options={[{ value: 0, label: 'All years' }, ...(searching ? years : [...new Set([...(trending.data || []), ...(popular.data || [])].map((r) => r.year).filter(Boolean))].sort((a, b) => b - a)).map((y) => ({ value: y, label: String(y) }))]} onPick={(year) => setFilters({ ...filters, year })} onClose={() => setPick(null)} />}
      {pick === 'sort' && <Picker title="Sort results" value={sort} options={SORT_ORDERS} onPick={setSort} onClose={() => setPick(null)} />}
      {pick === 'class' && (
        <Modal title="Which websites to show" onClose={() => setPick(null)} width={44} footer={<><Button onSelect={() => setClasses([])}>Show all</Button><Button primary autoFocus onSelect={() => setPick(null)}>Done</Button></>}>
          <div className="flex flex-col gap-[0.5rem]">
            {SOURCE_CLASSES.map((c) => {
              const on = classes.includes(c.id);
              return <Focusable key={c.id} fk={`class:${c.id}`} onSelect={() => setClasses(on ? classes.filter((x) => x !== c.id) : [...classes, c.id])} className="f-tile flex items-center justify-between px-[1.4rem] py-[0.8rem] text-[1.2rem]"><span>{c.label}</span><span className="text-accent-cyan">{on ? '✓ shown' : ''}</span></Focusable>;
            })}
          </div>
        </Modal>
      )}
    </PageScroll>
  );
}

// The expanded card: details of a title and every website where it is listed or can be searched.
function TitleSources({ group, sources, classes, onClose }: { group: MediaGroup; sources: StreamingSource[]; classes: SourceClass[]; onClose: () => void }) {
  const g = group;
  const tmdbMember = g.members.find((m) => m.provider === 'tmdb');
  const watch = useAsync(() => (tmdbMember ? api.universal.watch(pid(), tmdbMember.id) : Promise.resolve([] as ListedLink[])), [tmdbMember?.id]);
  const types: MediaType[] = [...new Set(g.members.map((m) => m.type))];
  const rows = sitesFor(g.main.title, types, [...g.links, ...(watch.data || [])], sources, classes);
  const open = async (r: SiteRow) => { try { await openSiteRow(r, g.main.title); } catch (e: any) { toast(e.message || 'Could not open the website', 'error'); } };
  return (
    <Modal title={g.main.title} onClose={onClose} width={78}>
      <div className="flex gap-[1.6rem]">
        <div className="h-[18rem] w-[12rem] shrink-0 overflow-hidden rounded-[0.9rem]"><Art src={g.main.poster} title={g.main.title} className="h-full w-full" /></div>
        <div className="min-w-0 flex-1">
          <div className="text-[1.05rem] text-accent-cyan">{[typeText(g), g.year || 'Year unknown', g.main.episodes ? `${g.main.episodes} episode${g.main.episodes > 1 ? 's' : ''}` : '', ...g.genres.slice(0, 4)].filter(Boolean).join(' · ')}</div>
          {g.names.length > 1 && <div className="clamp-2 mt-[0.2rem] text-[0.95rem] text-white/45">Also known as: {g.names.filter((n) => n !== g.main.title).slice(0, 5).join(' · ')}</div>}
          <p className="clamp-3 mt-[0.5rem] text-[1.1rem] leading-snug text-white/80">{g.main.overview || 'No description available.'}</p>
          <div className="mt-[0.6rem] flex gap-[0.8rem]"><Button onSelect={onClose}>← Back</Button></div>
        </div>
      </div>
      <div className="mt-[1rem] text-[0.9rem] font-bold uppercase tracking-[0.2em] text-accent-cyan">Where to watch</div>
      {watch.loading && tmdbMember && <div className="py-[0.4rem] text-white/50">Asking TMDB about your region…</div>}
      {watch.error && <div className="py-[0.4rem] text-amber-300">TMDB availability could not be loaded: {watch.error}</div>}
      <div data-vscroll="" data-testid="sites" className="mt-[0.2rem] flex max-h-[34vh] flex-col gap-[0.4rem] overflow-y-auto px-[0.6rem] py-[0.4rem]">
        {rows.map((r, i) => (
          <Focusable key={r.key} fk={`site:${r.key}`} autoFocus={i === 0} onSelect={() => open(r)} className="f-tile flex items-center justify-between gap-[1.2rem] px-[1.2rem] py-[0.65rem]">
            <div className="min-w-0"><div className="text-[1.2rem] font-semibold">{r.name}</div><div className={`clamp-1 text-[0.95rem] ${r.state === 'listed' ? 'text-emerald-300' : 'text-white/50'}`}>{r.state === 'listed' ? '✓ ' : ''}{r.label}</div></div>
            <div className="flex shrink-0 items-center gap-[0.8rem]">
              {r.classification && <span className={`rounded-md px-[0.6rem] py-[0.15rem] text-[0.8rem] font-bold ${CLASS_COLOR[r.classification]}`}>{classLabel(r.classification)}</span>}
              <span className="text-[1rem] font-bold text-accent-cyan">Open website ›</span>
            </div>
          </Focusable>
        ))}
        {!rows.length && <div className="py-[0.6rem] text-white/55">No enabled website matches. Check Settings → Streaming sources and the website filter.</div>}
      </div>
    </Modal>
  );
}
