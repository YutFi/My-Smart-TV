// The streaming source registry: validation, protection of bundled entries, persistence and connection tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SOURCES, EMPTY_CONFIG, change, merge, readConfig, remove, reset, save, testConnection, validateInput } from '../electron/search/sources';

const mine = { name: 'My Site', homepage: 'https://my.example.com', searchUrl: 'https://my.example.com/find?s={q}' };

test('only safe https addresses are accepted', () => {
  assert.equal(validateInput(mine).classification, 'unverified');
  for (const homepage of ['javascript:alert(1)', 'file:///C:/Windows', 'http://my.example.com', 'data:text/html,x', 'https://localhost', 'https://192.168.0.1', 'my.example.com', '']) assert.throws(() => validateInput({ name: 'x', homepage }), /https/, homepage);
  for (const searchUrl of ['javascript:{q}', 'https://my.example.com/search', 'https://{q}.example.com/', 'https://other.example.org/?q={q}', 'http://my.example.com/?q={q}']) assert.throws(() => validateInput({ ...mine, searchUrl }), /search address/i, searchUrl);
  assert.throws(() => validateInput({ ...mine, name: '  ' }), /name/);
});

test('websites can be added, edited, switched off, relabelled and removed', () => {
  let c = save(EMPTY_CONFIG, mine, 1000);
  const id = c.custom[0].id;
  c = change(c, id, { enabled: false, classification: 'third-party' });
  c = save(c, { id, ...mine, name: 'Renamed', classification: 'third-party' });
  assert.deepEqual([c.custom[0].id, c.custom[0].name, c.custom[0].enabled, c.custom[0].classification], [id, 'Renamed', false, 'third-party']);
  assert.throws(() => save(c, { ...mine, name: 'crunchyroll' }), /already exists/);
  c = remove(c, id);
  assert.equal(c.custom.length, 0);
});

test('bundled services cannot be edited or removed; reset restores them and keeps your own', () => {
  assert.throws(() => remove(EMPTY_CONFIG, 'crunchyroll'), /cannot be removed/);
  assert.throws(() => save(EMPTY_CONFIG, { id: 'crunchyroll', ...mine }), /cannot be edited/);
  let c = change(save(EMPTY_CONFIG, mine), 'netflix', { enabled: false });
  c = change(c, 'netflix', { classification: 'unavailable' });
  assert.deepEqual(merge(c).find((s) => s.id === 'netflix')!.enabled, false);
  assert.deepEqual(merge(c).find((s) => s.id === 'netflix')!.classification, 'unavailable');
  c = reset(c);
  assert.equal(merge(c).find((s) => s.id === 'netflix')!.enabled, true);
  assert.equal(merge(c).length, DEFAULT_SOURCES.length + 1);
});

test('stored settings survive a reload and new defaults appear after an update', () => {
  const c = change(save(EMPTY_CONFIG, mine), 'viu', { enabled: false });
  const again = merge(readConfig(JSON.stringify(c)));
  assert.equal(again.find((s) => s.name === 'My Site')!.builtin, false);
  assert.equal(again.find((s) => s.id === 'viu')!.enabled, false);
  assert.equal(again.length, DEFAULT_SOURCES.length + 1, 'defaults come from the app, not from the stored data');
});

test('damaged or tampered stored data cannot bring in unsafe entries', () => {
  assert.deepEqual(readConfig('not json'), EMPTY_CONFIG);
  const c = readConfig(JSON.stringify({ custom: [{ id: 'user-1', name: 'a', homepage: 'javascript:alert(1)' }, { id: 'crunchyroll', ...mine }, { id: 'user-2', ...mine, builtin: true }], overrides: { viu: { classification: 'trusted', enabled: 'no', homepage: 'https://evil.example.com' } } }));
  assert.deepEqual(c.custom.map((s) => [s.id, s.builtin]), [['user-2', false]]);
  assert.deepEqual(c.overrides.viu, {});
});

test('connection test reports reachable, refused, unavailable and unsafe redirects', async () => {
  const answer = (...steps: [number, string?][]) => { let i = 0; return (async () => { const [status, location] = steps[Math.min(i++, steps.length - 1)]; return { status, ok: status < 300, headers: { get: () => location || null }, body: null }; }) as unknown as typeof fetch; };
  assert.equal((await testConnection('https://a.example.com/', answer([200]))).state, 'reachable');
  assert.equal((await testConnection('https://a.example.com/', answer([403]))).state, 'blocked');
  assert.equal((await testConnection('https://a.example.com/', answer([500]))).state, 'unavailable');
  assert.match((await testConnection('https://a.example.com/', answer([301, 'https://elsewhere.example.org/'], [200]))).detail, /different website: elsewhere\.example\.org/);
  assert.match((await testConnection('https://a.example.com/', answer([302, 'http://a.example.com/'], [200]))).detail, /not a safe https/);
  assert.equal((await testConnection('https://a.example.com/', answer([302, '/loop']))).detail, 'Too many redirects.');
  assert.equal((await testConnection('https://a.example.com/', (async () => { throw new TypeError('fetch failed'); }) as unknown as typeof fetch)).state, 'unavailable');
});
