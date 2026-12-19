// Free music search: only Creative Commons / netlabel audio is queried, and albums are turned into playable track lists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { archiveQuery, parseArchiveSearch, parseArchiveTracks } from '../electron/services/musicParse';

test('the query always limits results to licensed free audio and strips search syntax', () => {
  const q = archiveQuery('  blue (jazz) OR "x":*  ');
  assert.match(q, /mediatype:audio/);
  assert.match(q, /licenseurl:\*creativecommons\.org\*/);
  assert.match(q, /collection:netlabels/);
  assert.ok(!q.includes('"') && !q.includes('*:'), q);
  assert.equal(archiveQuery('   '), '');
});

test('search results keep only safe identifiers', () => {
  const r = parseArchiveSearch({ response: { docs: [{ identifier: 'album_one', title: 'One', creator: ['Band'] }, { identifier: 'bad id/../x', title: 'Bad' }, { identifier: 'no.title' }] } });
  assert.deepEqual(r, [{ id: 'album_one', title: 'One', artist: 'Band' }, { id: 'no.title', title: 'no.title', artist: '' }]);
  assert.deepEqual(parseArchiveSearch({}), []);
});

test('an album becomes its MP3 tracks in track order, without duplicates, with safe download links', () => {
  const meta = { files: [
    { name: 'cover.jpg', format: 'JPEG' },
    { name: 'b side.mp3', format: 'VBR MP3', title: 'Second', track: '2' },
    { name: 'a.mp3', format: 'VBR MP3', title: 'First', track: '1' },
    { name: 'a_copy.mp3', format: '128Kbps MP3', title: 'First', track: '1' },
    { name: 'song.ogg', format: 'Ogg Vorbis' },
  ] };
  const t = parseArchiveTracks(meta, 'album_one');
  assert.deepEqual(t.map((x) => x.title), ['First', 'Second']);
  assert.equal(t[1].url, 'https://archive.org/download/album_one/b%20side.mp3');
  assert.deepEqual(parseArchiveTracks({}, 'x'), []);
});
