// Background music for the Home mini-player. One audio element lives for the whole session, so a song keeps playing while
// you move between screens. The last song and position are remembered and can continue when the app starts.
// Sources: your own music library, internet radio, and free Creative Commons music from the Internet Archive.
import { api, mediaUrl } from './api';
import { createStore } from './store';
import { playerStore } from './app';

export interface Track { id: string; title: string; artist?: string; url: string; image?: string; source: 'library' | 'radio' | 'archive'; live?: boolean }
interface MusicState { track: Track | null; queue: Track[]; index: number; playing: boolean; position: number; duration: number; busy: boolean; error: string }

const KEY = 'mstv.music';
export const musicStore = createStore<MusicState>({ track: null, queue: [], index: 0, playing: false, position: 0, duration: 0, busy: false, error: '' });
export const musicAudio = new Audio();
musicAudio.preload = 'none';
let startedAt = 0; // position to jump to once the saved song has loaded
let lastSave = 0;

function save(force = false) {
  const now = Date.now();
  if (!force && now - lastSave < 5000) return;
  lastSave = now;
  const s = musicStore.get();
  try {
    if (!s.track) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify({ track: s.track, queue: s.queue.slice(0, 100), index: s.index, position: s.track.live ? 0 : musicAudio.currentTime || 0 }));
  } catch { /* storage full or unavailable: the song just won't be remembered */ }
}

const set = (p: Partial<MusicState>) => musicStore.set(p);
const fail = (msg: string) => set({ playing: false, busy: false, error: msg });

async function resolve(t: Track): Promise<Track[]> {
  if (t.source !== 'archive' || t.url) return [t];
  const files = await api.music.archiveTracks(t.id.replace(/^archive:/, ''));
  return files.map((f, i) => ({ id: `${t.id}#${i}`, title: f.title, artist: t.artist || t.title, url: f.url, source: 'archive' as const }));
}

async function load(i: number, queue: Track[], autoplay: boolean, position = 0) {
  const t = queue[i];
  if (!t) return;
  set({ track: t, queue, index: i, position, duration: 0, error: '', busy: true });
  startedAt = position;
  musicAudio.src = t.url;
  save(true);
  if (!autoplay) { set({ busy: false, playing: false }); return; }
  try { await musicAudio.play(); } catch (e: any) { if (e?.name !== 'AbortError') fail('This song could not be played.'); }
}

/** Plays one result. A free-music album (url empty) is first expanded into its tracks. */
export async function playTrack(t: Track, queue?: Track[]) {
  set({ busy: true, error: '' });
  try {
    if (queue) { const i = Math.max(0, queue.findIndex((q) => q.id === t.id)); await load(i, queue, true); return; }
    const tracks = await resolve(t);
    if (!tracks.length) { fail('No playable songs were found.'); return; }
    await load(0, tracks, true);
  } catch (e: any) { fail(e?.message || 'Could not load this song.'); }
}

export function toggleMusic() {
  const s = musicStore.get();
  if (!s.track) return;
  if (musicAudio.paused) { if (!musicAudio.src) void load(s.index, s.queue, true, s.position); else musicAudio.play().catch(() => fail('This song could not be played.')); }
  else musicAudio.pause();
}
export function nextTrack() { const s = musicStore.get(); if (s.queue.length > 1) void load((s.index + 1) % s.queue.length, s.queue, true); }
export function prevTrack() {
  const s = musicStore.get();
  if (musicAudio.currentTime > 4 && !s.track?.live) { musicAudio.currentTime = 0; return; }
  if (s.queue.length > 1) void load((s.index - 1 + s.queue.length) % s.queue.length, s.queue, true);
}
export function stopMusic() { musicAudio.pause(); musicAudio.removeAttribute('src'); musicAudio.load(); set({ track: null, queue: [], index: 0, playing: false, position: 0, duration: 0, error: '' }); save(true); }

let ready = false;
/** Called once after the settings are loaded: restores the last song, and continues it when the person wants that. */
export function initMusic(resume: boolean) {
  if (ready) return;
  ready = true;
  musicAudio.addEventListener('play', () => set({ playing: true, busy: false, error: '' }));
  musicAudio.addEventListener('pause', () => { set({ playing: false }); save(true); });
  musicAudio.addEventListener('waiting', () => set({ busy: true }));
  musicAudio.addEventListener('playing', () => set({ busy: false }));
  musicAudio.addEventListener('loadedmetadata', () => { if (startedAt > 1 && Number.isFinite(musicAudio.duration)) { musicAudio.currentTime = startedAt; } startedAt = 0; set({ duration: Number.isFinite(musicAudio.duration) ? musicAudio.duration : 0 }); });
  musicAudio.addEventListener('timeupdate', () => { set({ position: musicAudio.currentTime }); save(); });
  musicAudio.addEventListener('ended', () => { const s = musicStore.get(); if (s.queue.length > 1 && !s.track?.live) nextTrack(); else set({ playing: false }); });
  musicAudio.addEventListener('error', () => fail('This song could not be played.'));
  window.addEventListener('beforeunload', () => save(true));
  // a video, TV channel or radio station opening full screen takes over the sound
  playerStore.subscribe(() => { if (playerStore.get().req && !musicAudio.paused) musicAudio.pause(); });
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return;
    const d = JSON.parse(raw) as { track: Track; queue: Track[]; index: number; position: number };
    if (!d?.track?.url && !(d?.queue || []).length) return;
    const queue = d.queue?.length ? d.queue : [d.track];
    void load(Math.min(d.index || 0, queue.length - 1), queue, resume && !playerStore.get().req, d.position || 0);
  } catch { /* an unreadable saved song is ignored */ }
}

// ---- searching ----
export interface MusicResults { library: Track[]; radio: Track[]; free: Track[] }
export async function searchMusic(text: string): Promise<MusicResults> {
  const q = text.trim();
  const [lib, radio, free] = await Promise.all([
    api.library.media({ kind: 'music', q, limit: 25 }).catch(() => []),
    q.length >= 2 ? api.radio.search({ q }).catch(() => []) : Promise.resolve([]),
    q.length >= 2 ? api.music.archive(q).catch(() => []) : Promise.resolve([]),
  ]);
  return {
    library: lib.map((m) => ({ id: `lib:${m.id}`, title: m.title, artist: m.show || undefined, url: mediaUrl(m.path), image: m.poster || undefined, source: 'library' as const })),
    radio: radio.slice(0, 8).map((s) => ({ id: `radio:${s.id}`, title: s.name, artist: 'Internet radio', url: s.url, image: s.logo || undefined, source: 'radio' as const, live: true })),
    free: free.map((a) => ({ id: `archive:${a.id}`, title: a.title, artist: a.artist || 'Free music', url: '', source: 'archive' as const })),
  };
}
