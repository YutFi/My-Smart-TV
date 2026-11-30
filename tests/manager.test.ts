// Several providers at once: independence, timeouts, shared requests, caching, cancelling and retrying.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SearchManager, type SearchProvider } from '../electron/search/manager';
import type { MediaResult } from '../shared/search';

const item = (id: string) => ({ id } as MediaResult);
const ctx = { maxRating: 'all' };
const provider = (id: string, search: SearchProvider['search'], unavailable: SearchProvider['unavailable'] = () => null): SearchProvider => ({ id, name: id, search, unavailable });
const gate = () => { let open!: (v: MediaResult[]) => void; const promise = new Promise<MediaResult[]>((r) => { open = r; }); return { promise, open }; };

test('providers run side by side and one failure or hang does not affect the others', async () => {
  const slow = gate();
  const errors: string[] = [];
  const m = new SearchManager([
    provider('slow', () => slow.promise), provider('fast', async () => [item('f')]),
    provider('broken', async () => { throw new TypeError('fetch failed'); }), provider('hangs', () => new Promise<MediaResult[]>(() => undefined)),
  ], 60, (id) => errors.push(id));
  const order: string[] = [];
  const run = (id: string) => m.search('r1', id, 'abc', ctx).then((r) => { order.push(id); return r; });
  const all = Promise.all(['slow', 'fast', 'broken', 'hangs'].map(run));
  setTimeout(() => slow.open([item('s')]), 20);
  const [a, b, c, d] = await all;
  assert.equal(order[order.length - 1], 'hangs', 'faster answers were delivered first');
  assert.deepEqual([a.status, b.status, c.status, d.status], ['ok', 'ok', 'error', 'error']);
  assert.match(c.error!, /internet/);
  assert.match(d.error!, /did not answer in time/);
  assert.deepEqual(errors.sort(), ['broken', 'hangs']);
});

test('identical requests share one call and the answer is cached', async () => {
  let calls = 0; const g = gate();
  const m = new SearchManager([provider('p', () => { calls++; return g.promise; })]);
  const both = Promise.all([m.search('a', 'p', 'Naruto', ctx), m.search('b', 'p', ' naruto ', ctx)]);
  g.open([item('1')]);
  assert.deepEqual((await both).map((r) => r.results.length), [1, 1]);
  assert.equal((await m.search('c', 'p', 'NARUTO', ctx)).results.length, 1);
  assert.equal(calls, 1);
  await m.search('d', 'p', 'naruto', { maxRating: 'PG' });
  assert.equal(calls, 2, 'a different rating limit is a different request');
});

test('a failed search can be retried', async () => {
  let n = 0;
  const m = new SearchManager([provider('p', async () => { if (++n === 1) throw new Error('boom'); return [item('ok')]; })]);
  assert.deepEqual([(await m.search('a', 'p', 'q', ctx)).status, (await m.search('a', 'p', 'q', ctx)).status], ['error', 'ok']);
});

test('cancelling an outdated search answers at once and stops the call', async () => {
  let signal!: AbortSignal;
  const m = new SearchManager([provider('p', (_q, s) => { signal = s; return new Promise<MediaResult[]>(() => undefined); })], 5000);
  const first = m.search('old', 'p', 'q', ctx);
  await new Promise((r) => setTimeout(r, 5));
  m.cancel('old');
  assert.equal((await first).status, 'cancelled');
  assert.equal(signal.aborted, true);
});

test('cancelling one search keeps a shared call alive for another', async () => {
  const g = gate(); let signal!: AbortSignal;
  const m = new SearchManager([provider('p', (_q, s) => { signal = s; return g.promise; })]);
  const a = m.search('a', 'p', 'q', ctx); const b = m.search('b', 'p', 'q', ctx);
  await new Promise((r) => setTimeout(r, 5));
  m.cancel('a');
  assert.equal(signal.aborted, false);
  g.open([item('x')]);
  assert.deepEqual([(await a).status, (await b).status], ['cancelled', 'ok']);
});

test('switched-off providers are reported, not called', async () => {
  let calls = 0;
  const m = new SearchManager([provider('p', async () => { calls++; return []; }, () => ({ status: 'needs-key', message: 'Add a key' }))]);
  assert.deepEqual(m.list(), [{ id: 'p', name: 'p', status: 'needs-key', message: 'Add a key' }]);
  assert.deepEqual(await m.search('a', 'p', 'q', ctx), { status: 'unavailable', results: [], error: 'Add a key' });
  assert.equal((await m.search('a', 'nope', 'q', ctx)).status, 'unavailable');
  assert.equal(calls, 0);
});
