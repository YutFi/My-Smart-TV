// Renderer side of universal search: runs every information provider at the same time and reports each one's
// progress, so results appear as they arrive and one failing service never hides the others.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';
import { pid, toast } from './app';
import { launchWithSplash } from './splash';
import type { MediaResult, SearchProviderInfo, SearchReply, SiteRow } from '../../shared/search';

export interface ProviderState extends SearchProviderInfo { phase: 'idle' | 'loading' | 'done' | 'failed' | 'unavailable'; count: number; error: string; results: MediaResult[] }

let counter = 0;

export function useUniversalSearch(query: string) {
  const [providers, setProviders] = useState<ProviderState[]>([]);
  const request = useRef('');

  const patch = useCallback((id: string, p: Partial<ProviderState>) => setProviders((list) => list.map((x) => (x.id === id ? { ...x, ...p } : x))), []);
  const runOne = useCallback(async (requestId: string, id: string, q: string) => {
    patch(id, { phase: 'loading', error: '' });
    let reply: SearchReply;
    try { reply = await api.universal.run(pid(), requestId, id, q); } catch (e: any) { reply = { status: 'error', results: [], error: e?.message || 'Search failed' }; }
    if (request.current !== requestId || reply.status === 'cancelled') return; // a newer search has taken over
    patch(id, { phase: reply.status === 'ok' ? 'done' : reply.status === 'unavailable' ? 'unavailable' : 'failed', results: reply.results, count: reply.results.length, error: reply.error || '' });
  }, [patch]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) { request.current = ''; setProviders([]); return; }
    const id = `s${Date.now()}-${++counter}`;
    const timer = setTimeout(async () => {
      request.current = id;
      let infos: SearchProviderInfo[] = [];
      try { infos = await api.universal.providers(); } catch (e: any) { toast(e.message || 'Search is not available', 'error'); return; }
      if (request.current !== id) return;
      setProviders(infos.map((p) => ({ ...p, phase: p.status === 'ready' ? 'loading' : 'unavailable', count: 0, error: p.message, results: [] })));
      infos.filter((p) => p.status === 'ready').forEach((p) => runOne(id, p.id, q));
    }, 450);
    return () => { clearTimeout(timer); if (request.current === id) { api.universal.cancel(id).catch(() => undefined); request.current = ''; } };
  }, [query, runOne]);

  const retry = (providerId: string) => { if (request.current) runOne(request.current, providerId, query.trim()); };
  return { providers, retry, results: providers.flatMap((p) => p.results), loading: providers.some((p) => p.phase === 'loading') };
}

// Opens a "where to look" entry in the streaming browser (Brave first).
export async function openSiteRow(row: SiteRow, query: string) {
  const r = await launchWithSplash({ title: row.name, color: '#7c3aed', color2: '#1e1b4b' },
    () => (row.state === 'listed' ? api.universal.openLink(row.url) : api.universal.openSite(row.sourceId, query)));
  if (r.error === 'cancelled') return;
  if (!r.ok) toast(r.error || 'Could not open the website', 'error');
  else toast(`Opening ${row.name}… move the pointer to the top-left corner for ⌂ MY SMART TV, or press Ctrl+Alt+H`, 'info', 5000);
}
