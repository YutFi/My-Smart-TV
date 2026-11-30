// Runs the information providers independently: each has its own timeout and error, identical requests share one
// call, answers are cached briefly and a search that is no longer wanted can be cancelled.
import type { MediaResult, SearchProviderInfo, SearchReply } from '../../shared/search';

export interface SearchProvider {
  id: string;
  name: string;
  // '' = ready; otherwise why it cannot search
  unavailable: () => { status: 'off' | 'needs-key'; message: string } | null;
  search: (query: string, signal: AbortSignal, context: { maxRating: string }) => Promise<MediaResult[]>;
}

const CACHE_MS = 10 * 60_000;

export class SearchManager {
  private cache = new Map<string, { at: number; results: MediaResult[] }>();
  private running = new Map<string, { promise: Promise<MediaResult[]>; abort: AbortController; waiting: Set<string> }>();
  private requests = new Map<string, (reply: SearchReply) => void>();

  constructor(private providers: SearchProvider[], private timeoutMs = 12000, private onError: (provider: string, message: string) => void = () => undefined) {}

  list(): SearchProviderInfo[] {
    return this.providers.map((p) => { const u = p.unavailable(); return { id: p.id, name: p.name, status: u?.status || 'ready', message: u?.message || '' }; });
  }

  search(requestId: string, providerId: string, query: string, context: { maxRating: string }): Promise<SearchReply> {
    const p = this.providers.find((x) => x.id === providerId);
    if (!p) return Promise.resolve({ status: 'unavailable', results: [], error: 'Unknown search provider.' });
    const off = p.unavailable();
    if (off) return Promise.resolve({ status: 'unavailable', results: [], error: off.message });
    const key = `${providerId}|${context.maxRating}|${query.trim().toLowerCase()}`;
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_MS) return Promise.resolve({ status: 'ok', results: hit.results });

    let job = this.running.get(key);
    if (!job) {
      const abort = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<never>((_r, reject) => { timer = setTimeout(() => { abort.abort(); reject(new Error(`${p.name} did not answer in time.`)); }, this.timeoutMs); });
      const promise = Promise.race([Promise.resolve().then(() => p.search(query.trim(), abort.signal, context)), timeout])
        .then((results) => { if (this.cache.size > 200) this.cache.clear(); if (!abort.signal.aborted) this.cache.set(key, { at: Date.now(), results }); return results; })
        .finally(() => { clearTimeout(timer); this.running.delete(key); });
      promise.catch(() => undefined);
      job = { promise, abort, waiting: new Set() };
      this.running.set(key, job);
    }
    const mine = job;
    const token = `${requestId}|${providerId}`;
    this.requests.get(token)?.({ status: 'cancelled', results: [] }); // the same part asked again replaces the earlier one
    mine.waiting.add(requestId);
    return new Promise<SearchReply>((resolve) => {
      const done = (reply: SearchReply) => { if (this.requests.get(token) !== done) return; this.requests.delete(token); mine.waiting.delete(requestId); resolve(reply); };
      this.requests.set(token, done);
      mine.promise.then((results) => done({ status: 'ok', results }), (e: any) => {
        const message = e?.name === 'AbortError' ? `${p.name} did not answer in time.` : /fetch failed|Failed to fetch/i.test(e?.message) ? `Could not reach ${p.name}. Check your internet connection.` : e?.message || `${p.name} failed.`;
        if (this.requests.get(token) === done) this.onError(providerId, message);
        done({ status: 'error', results: [], error: message });
      });
    });
  }

  // Ends every part of a search; the underlying call stops once nobody else is waiting for it.
  cancel(requestId: string) {
    for (const [token, done] of [...this.requests]) if (token.startsWith(`${requestId}|`)) done({ status: 'cancelled', results: [] });
    for (const [key, job] of this.running) { job.waiting.delete(requestId); if (!job.waiting.size) { job.abort.abort(); this.running.delete(key); } }
  }

  clearCache() { this.cache.clear(); }
}
