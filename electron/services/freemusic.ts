import { fetchJson } from './bus';
import { archiveQuery, parseArchiveSearch, parseArchiveTracks, type ArchiveAlbum, type ArchiveTrack } from './musicParse';

export async function searchArchive(text: string): Promise<ArchiveAlbum[]> {
  const q = archiveQuery(text);
  if (!q) return [];
  const u = new URL('https://archive.org/advancedsearch.php');
  u.search = new URLSearchParams({ q, rows: '12', output: 'json', sort: 'downloads desc' }).toString();
  for (const f of ['identifier', 'title', 'creator']) u.searchParams.append('fl[]', f);
  return parseArchiveSearch(await fetchJson(u.toString(), 15000));
}

export async function archiveTracks(id: string): Promise<ArchiveTrack[]> {
  if (!/^[\w.\-]+$/.test(id)) throw new Error('Unknown album');
  return parseArchiveTracks(await fetchJson(`https://archive.org/metadata/${encodeURIComponent(id)}`, 20000), id);
}
