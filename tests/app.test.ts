// The real database module and IPC handlers on a temporary data folder that starts as a 1.9.0-style database.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { state } from './stubs/electron';
import { closeDb, initDb, loadSettings } from '../electron/db';
import { registerIpc } from '../electron/ipc';
import { STREAMING_APPS } from '../shared/types';

const trusted = { senderFrame: { url: 'file:///app/dist/index.html' }, sender: {} };
const call = async (channel: string, ...args: unknown[]) => state.handlers.get(channel)!(trusted, ...args);

before(() => {
  const old = new DatabaseSync(path.join(state.userData, 'mysmarttv.db'));
  old.exec(`CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT); CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    INSERT INTO meta VALUES ('schema','1'); INSERT INTO settings VALUES ('theme','"ocean"'), ('moveSpeed','5');
    CREATE TABLE profiles (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, avatar TEXT NOT NULL DEFAULT '😀', color TEXT NOT NULL DEFAULT '#8b5cf6', pin_hash TEXT NOT NULL DEFAULT '', kids INTEGER NOT NULL DEFAULT 0, max_rating TEXT NOT NULL DEFAULT 'all', blocked TEXT NOT NULL DEFAULT '[]', created INTEGER NOT NULL);
    INSERT INTO profiles(name,created) VALUES ('Adult',1); INSERT INTO profiles(name,kids,created) VALUES ('Child',1,1)`);
  old.close();
  initDb();
  registerIpc({ applyDisplay: () => undefined, setDesktopMode: () => undefined });
});

test('a 1.9.0 data folder keeps its settings and gains search without any setup', async () => {
  assert.equal(loadSettings().theme, 'ocean');
  assert.equal(loadSettings().moveSpeed, 5);
  const sources = await call('sources:list');
  assert.ok(sources.length >= 18 && sources.every((s: any) => s.enabled && s.builtin));
  const providers = await call('search:providers');
  assert.deepEqual(providers.map((p: any) => [p.id, p.status]), [['anilist', 'ready'], ['tmdb', 'needs-key'], ['youtube', 'needs-key']]);
});

test('source changes persist through a restart', async () => {
  const added = await call('sources:save', { name: 'Library', homepage: 'https://library.example.org', searchUrl: 'https://library.example.org/s?q={q}' });
  const id = added.find((s: any) => s.name === 'Library').id;
  await call('sources:change', 'netflix', { enabled: false });
  closeDb(); initDb();
  const after = await call('sources:list');
  assert.equal(after.find((s: any) => s.id === id).searchUrl, 'https://library.example.org/s?q={q}');
  assert.equal(after.find((s: any) => s.id === 'netflix').enabled, false);
  await assert.rejects(call('sources:remove', 'netflix'), /cannot be removed/);
  await assert.rejects(call('sources:save', { name: 'bad', homepage: 'javascript:alert(1)' }), /https/);
});

test('only configured websites and links returned by a search can be opened', async () => {
  await assert.rejects(call('search:openLink', 'https://evil.example.com/'), /did not come from a search/);
  await assert.rejects(call('search:openLink', 'file:///C:/Windows/System32/cmd.exe'), /did not come from a search/);
  await assert.rejects(call('search:openSite', 'nope', 'x'), /not available/);
  await assert.rejects(call('search:openSite', 'netflix', 'x'), /not available/, 'switched off');
  await assert.rejects(call('search:openSite', 'https://evil.example.com/', 'x'), /not available/);
  assert.deepEqual(state.opened, []);
});

test('search history is per profile, short and removed with the profile', async () => {
  for (let i = 0; i < 25; i++) await call('search:remember', 1, `title ${i}`);
  await call('search:remember', 1, 'TITLE 24');
  const h = await call('search:history', 1);
  assert.equal(h.length, 20);
  await call('search:forget', 1);
  assert.deepEqual(await call('search:history', 1), []);
  await call('search:remember', 2, 'cartoon');
  await call('profiles:delete', 2);
  assert.deepEqual(await call('search:history', 2), []);
});

test('kids profiles cannot search, and requests from other frames are refused', async () => {
  const id = await call('profiles:save', { name: 'Kid', kids: true });
  await assert.rejects(call('search:run', id, 'r', 'anilist', 'naruto'), /kids profiles/);
  await assert.rejects(call('search:feed', id, 'trending'), /kids profiles/);
  await assert.rejects(call('search:run', 999, 'r', 'anilist', 'naruto'), /Unknown profile/);
  await assert.rejects(async () => state.handlers.get('sources:list')!({ senderFrame: { url: 'https://evil.example/' } }), /untrusted/);
});

test('the official free tiles are part of the app', () => {
  for (const id of ['muse-asia', 'ani-one', 'tonton', 'rtmklik', 'bilibili', 'plex']) assert.ok(STREAMING_APPS.some((a) => a.id === id), id);
});
