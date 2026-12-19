// The Home mini-player: what is playing, play/pause/skip, and a search for songs that plays in the background.
import { useEffect, useState } from 'react';
import { useStore } from '../lib/store';
import { musicAudio, musicStore, nextTrack, playTrack, prevTrack, searchMusic, stopMusic, toggleMusic, type MusicResults, type Track } from '../lib/music';
import { useApp } from '../lib/app';
import { Art, Button, Focusable, Modal } from './ui';
import { TextField } from './osk';

const clock = (s: number) => (Number.isFinite(s) && s > 0 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');
const SOURCE: Record<Track['source'], string> = { library: 'My music', radio: 'Internet radio', archive: 'Free music' };

export function MiniPlayer() {
  const m = useStore(musicStore);
  const { settings } = useApp();
  const [search, setSearch] = useState(false);
  useEffect(() => { musicAudio.volume = Math.max(0, Math.min(1, settings.volume ?? 1)); }, [settings.volume]);
  useEffect(() => { const id = settings.audioDeviceId; if (id && (musicAudio as any).setSinkId) (musicAudio as any).setSinkId(id).catch(() => undefined); }, [settings.audioDeviceId]);
  const t = m.track;
  const pct = m.duration > 0 ? Math.min(100, (m.position / m.duration) * 100) : 0;
  return (
    <div className="glass w-[38rem] rounded-[1.2rem] p-[1.2rem]">
      <div className="mb-[0.7rem] flex items-center justify-between text-[0.9rem] font-bold uppercase tracking-[0.2em] text-accent-cyan">
        <span>🎵 Music</span><span className="text-white/45">{t ? SOURCE[t.source] : 'Background player'}</span>
      </div>
      <div className="flex items-center gap-[1.1rem]">
        <div className="h-[5.6rem] w-[5.6rem] shrink-0 overflow-hidden rounded-[0.8rem] bg-white/10"><Art src={t?.image} title={t?.title || '♪'} quiet className="h-full w-full" /></div>
        <div className="min-w-0 flex-1">
          <div className="clamp-1 text-[1.45rem] font-bold">{t ? t.title : 'Nothing playing yet'}</div>
          <div className={`clamp-1 text-[1.05rem] ${m.error ? 'text-amber-300' : 'text-white/60'}`}>{m.error || (t ? t.artist || ' ' : 'Search for a song to play it in the background')}</div>
          {t && !t.live && <div className="mt-[0.5rem] flex items-center gap-[0.6rem] text-[0.85rem] tabular-nums text-white/50"><span>{clock(m.position)}</span><span className="relative h-[0.35rem] flex-1 rounded-full bg-white/20"><i className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-accent-purple to-accent-blue" style={{ width: `${pct}%` }} /></span><span>{clock(m.duration)}</span></div>}
          {t?.live && <div className="mt-[0.5rem] text-[0.85rem] font-bold text-red-400">● LIVE RADIO</div>}
        </div>
      </div>
      <div className="mt-[0.9rem] flex items-center gap-[0.6rem]">
        <Button fk="mp:prev" onSelect={prevTrack} disabled={!t} className="!px-[1.1rem] !py-[0.55rem] !text-[1.1rem]">⏮</Button>
        <Button fk="mp:play" onSelect={toggleMusic} disabled={!t} primary className="!px-[1.4rem] !py-[0.55rem] !text-[1.1rem]">{m.busy ? '…' : m.playing ? '⏸' : '▶'}</Button>
        <Button fk="mp:next" onSelect={nextTrack} disabled={!t || m.queue.length < 2} className="!px-[1.1rem] !py-[0.55rem] !text-[1.1rem]">⏭</Button>
        <Button fk="mp:search" onSelect={() => setSearch(true)} icon="🔍" className="ml-auto !px-[1.2rem] !py-[0.55rem] !text-[1.1rem]">Search</Button>
        {t && <Button fk="mp:stop" onSelect={stopMusic} className="!px-[1rem] !py-[0.55rem] !text-[1.1rem]" >✕</Button>}
      </div>
      {search && <MusicSearch onClose={() => setSearch(false)} />}
    </div>
  );
}

function MusicSearch({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState<MusicResults | null>(null);
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    let live = true;
    setBusy(true);
    searchMusic(q).then((r) => { if (live) { setRes(r); setBusy(false); } }).catch(() => { if (live) { setRes({ library: [], radio: [], free: [] }); setBusy(false); } });
    return () => { live = false; };
  }, [q]);
  const go = (t: Track, queue?: Track[]) => { onClose(); void playTrack(t, queue); };
  const group = (title: string, hint: string, list: Track[], queue?: boolean) => (list.length > 0 && (
    <div className="mt-[0.9rem]">
      <div className="mb-[0.4rem] flex items-baseline gap-[0.8rem]"><span className="text-[0.95rem] font-bold uppercase tracking-[0.2em] text-accent-cyan">{title}</span><span className="text-[0.9rem] text-white/40">{hint}</span></div>
      <div className="flex flex-col gap-[0.4rem]">
        {list.map((t, i) => (
          <Focusable key={t.id} fk={`ms:${t.id}`} autoFocus={i === 0 && title === 'My music'} onSelect={() => go(t, queue ? list : undefined)} className="f-tile flex items-center gap-[1rem] px-[1rem] py-[0.55rem]">
            <span className="text-[1.3rem]">{t.source === 'radio' ? '📻' : t.source === 'archive' ? '💿' : '🎵'}</span>
            <span className="min-w-0 flex-1"><span className="clamp-1 block text-[1.15rem] font-semibold">{t.title}</span><span className="clamp-1 block text-[0.9rem] text-white/50">{t.artist}</span></span>
            <span className="text-[1rem] font-bold text-accent-cyan">▶</span>
          </Focusable>
        ))}
      </div>
    </div>
  ));
  const none = res && !res.library.length && !res.radio.length && !res.free.length;
  return (
    <Modal title="Search music" onClose={onClose} width={62}>
      <TextField fk="ms:query" label="Song, artist or station" value={q} placeholder="Type to search" onChange={setQ} />
      <div data-vscroll="" className="mt-[0.4rem] max-h-[52vh] overflow-y-auto px-[0.4rem] pb-[0.4rem]">
        {busy && <div className="py-[0.8rem] text-white/50">Searching…</div>}
        {res && group('My music', 'From your music library', res.library, true)}
        {res && group('Free music', 'Creative Commons albums from the Internet Archive', res.free)}
        {res && group('Radio', 'Internet radio stations', res.radio)}
        {none && !busy && <div className="py-[0.8rem] text-[1.1rem] text-white/55">{q ? `Nothing found for “${q}”.` : 'Your music library is empty. Type a song, artist or station to search free music and radio.'}</div>}
      </div>
      <p className="mt-[0.6rem] text-[0.85rem] text-white/35">Plays from your own files, free Creative Commons music and internet radio. For Spotify, open the Spotify app from Apps.</p>
    </Modal>
  );
}
