// Choosing a website's icon from its HTML, and refusing local addresses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickIcons, isPrivateHost } from '../electron/services/iconParse';

test('apple-touch-icon beats a small favicon, and relative links are resolved', () => {
  const html = `<head><link rel="icon" href="/fav.ico" sizes="16x16"><link rel="apple-touch-icon" sizes="180x180" href="/img/touch.png"><link rel="mask-icon" href="/m.svg"></head>`;
  assert.deepEqual(pickIcons(html, 'https://www.example.com/watch/'), ['https://www.example.com/img/touch.png', 'https://www.example.com/fav.ico']);
});

test('the largest plain icon wins when there is no touch icon; attribute order and quotes do not matter', () => {
  const html = `<link href='/a.png' sizes='32x32' rel='shortcut icon'><link sizes=192x192 href=/b.png rel=icon>`;
  assert.deepEqual(pickIcons(html, 'https://x.test/'), ['https://x.test/b.png', 'https://x.test/a.png']);
});

test('no icon links gives an empty list; non-http links are ignored', () => {
  assert.deepEqual(pickIcons('<link rel="stylesheet" href="/a.css"><link rel="icon" href="javascript:alert(1)">', 'https://x.test/'), []);
});

test('local and private addresses are never fetched', () => {
  for (const h of ['localhost', '127.0.0.1', '10.1.2.3', '192.168.0.5', '172.20.1.1', '169.254.1.1', 'tv.local', '[::1]']) assert.equal(isPrivateHost(h), true, h);
  for (const h of ['www.netflix.com', '8.8.8.8', '172.32.0.1']) assert.equal(isPrivateHost(h), false, h);
});
