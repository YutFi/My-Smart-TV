// Free music from the Internet Archive: Creative Commons-licensed audio and the "netlabels" collection (albums released
// for free by the artists). Kept free of Electron imports so it can be unit-tested.

export interface ArchiveAlbum { id: string; title: string; artist: string }
export interface ArchiveTrack { title: string; url: string }

/** The advancedsearch query for what a person typed; only CC-licensed or netlabel audio is ever searched. */
export function archiveQuery(text: string): string {
  const words = String(text || '').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean).slice(0, 8);
  if (!words.length) return '';
  const w = words.join(' AND ');
  return `(title:(${w}) OR creator:(${w})) AND mediatype:audio AND (licenseurl:*creativecommons.org* OR collection:netlabels)`;
}

const str = (v: unknown) => (Array.isArray(v) ? String(v[0] ?? '') : String(v ?? '')).trim();

export function parseArchiveSearch(j: any): ArchiveAlbum[] {
  const docs: any[] = j?.response?.docs || [];
  return docs.filter((d) => /^[\w.\-]+$/.test(str(d.identifier))).map((d) => ({ id: str(d.identifier), title: str(d.title) || str(d.identifier), artist: str(d.creator) }));
}

const dl = (id: string, name: string) => `https://archive.org/download/${encodeURIComponent(id)}/${name.split('/').map(encodeURIComponent).join('/')}`;

/** The playable MP3 files of one item, in track order. */
export function parseArchiveTracks(meta: any, id: string): ArchiveTrack[] {
  const files: any[] = meta?.files || [];
  const seen = new Set<string>();
  const mp3 = files.filter((f) => /mp3/i.test(str(f.format)) && str(f.name) && !/sample/i.test(str(f.name)));
  mp3.sort((a, b) => (Number.parseInt(str(a.track), 10) || 9999) - (Number.parseInt(str(b.track), 10) || 9999) || str(a.name).localeCompare(str(b.name)));
  const out: ArchiveTrack[] = [];
  for (const f of mp3) {
    const title = str(f.title) || str(f.name).replace(/^.*\//, '').replace(/\.mp3$/i, '').replace(/[_]+/g, ' ');
    const key = title.toLowerCase();
    if (seen.has(key)) continue; // the same song as original and as a derived copy
    seen.add(key);
    out.push({ title, url: dl(id, str(f.name)) });
    if (out.length >= 60) break;
  }
  return out;
}
