// Existing Live TV behaviour: playlist parsing, import, programme guide and catch-up.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { state } from './stubs/electron';
import { initDb, closeDb } from '../electron/db';
import { categorize, parseM3U } from '../electron/services/m3u';
import { parseXmltv, parseXmltvTime } from '../electron/services/xmltv';
import * as iptv from '../electron/services/iptv';

const M3U = `#EXTM3U x-tvg-url="https://guide.example.com/epg.xml"
#EXTINF:-1 tvg-id="news.one" tvg-logo="https://img.example.com/n.png" group-title="News" tvg-chno="5" catchup="shift",News One
https://stream.example.com/news.m3u8
#EXTINF:-1 group-title="Sports",Sport Two
#EXTVLCOPT:http-user-agent=Agent/1.0
https://stream.example.com/sport.ts
#EXTINF:-1,Cartoon Kids
https://stream.example.com/kids.m3u8|Referer=https://ref.example.com/`;

const stamp = (ms: number) => `${new Date(ms).toISOString().replace(/\D/g, '').slice(0, 14)} +0000`;
const now = Date.now();
const EPG = `<tv><channel id="sport.two"><display-name>Sport Two</display-name></channel>
<programme start="${stamp(now - 600000)}" stop="${stamp(now + 600000)}" channel="news.one"><title>Headlines &amp; Weather</title></programme>
<programme start="${stamp(now + 600000)}" stop="${stamp(now + 1200000)}" channel="sport.two"><title>Match</title></programme></tv>`;

let server: http.Server;
before(async () => {
  initDb();
  server = http.createServer((_q, r) => r.end(EPG));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
});
after(() => { server.close(); closeDb(); });

test('M3U parsing keeps names, numbers, headers and categories', () => {
  const r = parseM3U(M3U);
  assert.deepEqual(r.channels.map((c) => [c.name, c.category]), [['News One', 'News'], ['Sport Two', 'Sports'], ['Cartoon Kids', 'Kids']]);
  assert.equal(r.channels[0].chno, 5);
  assert.equal(r.channels[1].ua, 'Agent/1.0');
  assert.equal(r.channels[2].referrer, 'https://ref.example.com/');
  assert.deepEqual(r.epgUrls, ['https://guide.example.com/epg.xml']);
  assert.equal(categorize('', 'TV3', 'MY'), 'Malaysia TV');
});

test('XMLTV times honour the time zone', () => {
  assert.equal(parseXmltvTime('20240131120000 +0800'), Date.UTC(2024, 0, 31, 4));
  assert.equal([...parseXmltv(EPG, now - 3600000, now + 3600000)].length, 2);
});

test('a playlist file imports offline, and its guide and catch-up work', async () => {
  const file = path.join(state.userData, 'list.m3u');
  fs.writeFileSync(file, M3U.replace('https://guide.example.com/epg.xml', `http://127.0.0.1:${(server.address() as any).port}/epg.xml`));
  const id = await iptv.addPlaylist({ name: 'Test', source: file, kind: 'file' });
  assert.equal(iptv.listPlaylists()[0].channelCount, 3);
  assert.deepEqual(iptv.listChannels({ q: 'sport' }).map((c) => c.name), ['Sport Two']);
  const r = await iptv.refreshEpg();
  assert.deepEqual([r.sources, r.programmes], [1, 2]);
  assert.equal(iptv.epgNow(['news.one'])['news.one'].now!.title, 'Headlines & Weather');
  assert.equal(iptv.epgSearch('Match')[0].channelName, 'Sport Two');
  const news = iptv.listChannels({ q: 'News One' })[0];
  assert.match(iptv.catchupUrl(news.id, now - 3600000, now)!, /news\.m3u8\?utc=\d+&lutc=\d+/);
  iptv.markBroken(news.id, true);
  assert.equal(iptv.listChannels({ ids: [news.id] })[0].broken, true);
  iptv.removePlaylist(id);
  assert.equal(iptv.listChannels().length, 0);
});

test('an unreachable playlist reports an error and does not throw', async () => {
  await iptv.addPlaylist({ name: 'Gone', source: 'http://127.0.0.1:1/none.m3u', kind: 'url' });
  assert.ok(iptv.listPlaylists()[0].error.length > 0);
});
