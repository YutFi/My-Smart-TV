// Which feed the updater checks: GitHub releases by default, or a custom https:// server from Settings → Network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feedFor, CHECK_INTERVAL_MS, FIRST_CHECK_DELAY_MS } from '../electron/services/updateFeed';

test('empty server uses the public GitHub releases of the app', () => {
  assert.deepEqual(feedFor(''), { provider: 'github', owner: 'YutFi', repo: 'My-Smart-TV' });
  assert.deepEqual(feedFor('   '), { provider: 'github', owner: 'YutFi', repo: 'My-Smart-TV' });
});

test('a custom https:// server replaces GitHub', () => {
  assert.deepEqual(feedFor(' https://updates.example.com/tv/ '), { provider: 'generic', url: 'https://updates.example.com/tv/' });
});

test('an invalid custom server is rejected instead of silently using GitHub', () => {
  assert.equal(feedFor('http://insecure.example.com/'), null);
  assert.equal(feedFor('updates.example.com'), null);
  assert.equal(feedFor('https://'), null);
  assert.equal(feedFor('https://bad host'), null);
});

test('checks run shortly after launch and then every 6 hours', () => {
  assert.equal(FIRST_CHECK_DELAY_MS, 30_000);
  assert.equal(CHECK_INTERVAL_MS, 6 * 3600_000);
});
