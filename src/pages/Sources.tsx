// Settings → Streaming sources: view, add, edit, remove, switch on or off, label and test websites.
import { useState } from 'react';
import { api } from '../lib/api';
import { toast, useAsync } from '../lib/app';
import { Button, Confirm, Focusable, Loading, Modal, Picker } from '../components/ui';
import { SectionTitle } from '../components/controls';
import { TextField } from '../components/osk';
import { SOURCE_CLASSES, classLabel, type ConnectionTest, type MediaType, type SourceClass, type StreamingSource } from '../../shared/search';

const TYPES: { id: MediaType; label: string }[] = [{ id: 'anime', label: 'Anime' }, { id: 'movie', label: 'Movies' }, { id: 'series', label: 'TV series' }];
const TEST_TEXT: Record<ConnectionTest['state'], string> = { reachable: '● Reachable', blocked: '◐ Check refused', unavailable: '✕ Unavailable' };

export function ManageSources() {
  const loaded = useAsync(() => api.universal.sources(), []);
  const [changed, setChanged] = useState<StreamingSource[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<StreamingSource | 'new' | null>(null);
  const [labelFor, setLabelFor] = useState<StreamingSource | null>(null);
  const [confirm, setConfirm] = useState<'reset' | StreamingSource | null>(null);
  const [tests, setTests] = useState<Record<string, ConnectionTest | 'running'>>({});
  const sources = changed || loaded.data || [];
  const current = sources.find((s) => s.id === selected);
  const apply = async (work: Promise<StreamingSource[]>) => { try { setChanged(await work); return true; } catch (e: any) { toast(e.message || 'Could not change the source', 'error', 5000); return false; } };
  const test = async (s: StreamingSource) => {
    setTests((t) => ({ ...t, [s.id]: 'running' }));
    try { const r = await api.universal.testSource(s.id); setTests((t) => ({ ...t, [s.id]: r })); toast(`${s.name}: ${r.detail}`, r.state === 'unavailable' ? 'error' : 'ok', 6000); }
    catch (e: any) { setTests((t) => { const { [s.id]: _gone, ...rest } = t; return rest; }); toast(e.message, 'error'); }
  };

  const row = (s: StreamingSource) => {
    const t = tests[s.id];
    return (
      <Focusable key={s.id} fk={`src:${s.id}`} onSelect={() => setSelected(s.id)} className={`f-tile flex items-center justify-between gap-[1.5rem] px-[1.4rem] py-[0.7rem] ${s.enabled ? '' : 'opacity-60'}`}>
        <div className="min-w-0"><div className="text-[1.25rem] font-semibold">{s.name}</div><div className="clamp-1 text-[0.95rem] text-white/50">{s.homepage.replace(/^https:\/\//, '')} · {s.searchUrl ? 'search link' : 'home page only'}{s.note ? ` · ${s.note}` : ''}</div></div>
        <div className="shrink-0 text-right text-[0.95rem]"><div className="font-bold text-accent-cyan">{classLabel(s.classification)} · {s.enabled ? 'On' : 'Off'}</div><div className="text-white/50">{t === 'running' ? 'Testing…' : t ? TEST_TEXT[t.state] : ''}</div></div>
      </Focusable>
    );
  };

  return (
    <div className="flex flex-col gap-[0.5rem]">
      <SectionTitle>Manage streaming sources</SectionTitle>
      <p className="px-[0.5rem] text-[1.05rem] text-white/55">These websites are offered by Anime &amp; Universal Search. Choose one to switch it off, relabel or test it. Only add websites you are allowed to use.</p>
      <div className="flex flex-wrap gap-[0.8rem]"><Button fk="src:add" icon="＋" onSelect={() => setEditing('new')}>Add a website</Button><Button fk="src:reset" icon="↺" onSelect={() => setConfirm('reset')}>Reset default websites</Button></div>
      {loaded.loading && !changed && <Loading />}
      {loaded.error && <p className="px-[0.5rem] text-red-300">{loaded.error}</p>}
      {sources.some((s) => !s.builtin) && <><SectionTitle>Added by you</SectionTitle>{sources.filter((s) => !s.builtin).map(row)}</>}
      <SectionTitle>Included with MY SMART TV</SectionTitle>
      {sources.filter((s) => s.builtin).map(row)}

      {current && !editing && !labelFor && !confirm && (
        <Modal title={current.name} onClose={() => setSelected(null)} width={48}>
          <div className="flex flex-col gap-[0.6rem]">
            <Button autoFocus icon={current.enabled ? '⏸' : '▶'} onSelect={() => apply(api.universal.changeSource(current.id, { enabled: !current.enabled }))}>{current.enabled ? 'Switch off' : 'Switch on'}</Button>
            <Button icon="🏷" onSelect={() => setLabelFor(current)}>Label: {classLabel(current.classification)}</Button>
            <Button icon="🩺" onSelect={() => test(current)}>{tests[current.id] === 'running' ? 'Testing…' : 'Test connection'}</Button>
            {!current.builtin && <Button icon="✎" onSelect={() => setEditing(current)}>Edit</Button>}
            {!current.builtin && <Button icon="🗑" className="!text-red-300" onSelect={() => setConfirm(current)}>Remove</Button>}
            {current.builtin && <p className="text-[0.95rem] text-white/45">Included websites can be switched off, but not removed.</p>}
            <Button onSelect={() => setSelected(null)}>Close</Button>
          </div>
        </Modal>
      )}
      {labelFor && <Picker<SourceClass> title={`Label for ${labelFor.name}`} value={labelFor.classification} options={SOURCE_CLASSES.map((c) => ({ value: c.id, label: c.label }))} onPick={(classification) => apply(api.universal.changeSource(labelFor.id, { classification }))} onClose={() => setLabelFor(null)} />}
      {editing && <SourceEditor source={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onSave={async (input) => { if (await apply(api.universal.saveSource(input))) { setEditing(null); toast('Website saved', 'ok', 2200); } }} />}
      {confirm === 'reset' && <Confirm title="Reset default websites?" message="Included websites go back to switched on with their original labels. Websites you added are kept." confirmLabel="Reset" onClose={() => setConfirm(null)} onConfirm={() => apply(api.universal.resetSources())} />}
      {confirm && confirm !== 'reset' && <Confirm danger title={`Remove ${confirm.name}?`} message="It is removed from search. You can add it again later." confirmLabel="Remove" onClose={() => setConfirm(null)} onConfirm={() => { setSelected(null); apply(api.universal.removeSource(confirm.id)); }} />}
    </div>
  );
}

function SourceEditor({ source, onClose, onSave }: { source?: StreamingSource; onClose: () => void; onSave: (input: { id?: string; name: string; homepage: string; searchUrl: string; classification: SourceClass; types: MediaType[] }) => void }) {
  const [name, setName] = useState(source?.name || '');
  const [homepage, setHomepage] = useState(source?.homepage || 'https://');
  const [searchUrl, setSearchUrl] = useState(source?.searchUrl || '');
  const [types, setTypes] = useState<MediaType[]>(source?.types || ['anime', 'movie', 'series']);
  const classification = source?.classification || 'unverified';
  return (
    <Modal title={source ? 'Edit website' : 'Add a website'} onClose={onClose} width={62} footer={<><Button onSelect={onClose}>Cancel</Button><Button fk="src:save" primary onSelect={() => onSave({ id: source?.id, name, homepage, searchUrl, classification, types })}>Save</Button></>}>
      <div className="flex flex-col gap-[0.7rem]">
        <TextField label="Name" value={name} onChange={setName} placeholder="Website name" />
        <TextField label="Website address" value={homepage} onChange={setHomepage} mode="url" placeholder="https://example.com" />
        <TextField label="Search address (optional)" value={searchUrl} onChange={setSearchUrl} mode="url" placeholder="https://example.com/search?q={q}" />
        <p className="text-[0.95rem] text-white/45">Search the website once in a browser, copy the address, and replace your words with {'{q}'}. New websites are labelled Unverified.</p>
        <div className="flex flex-wrap gap-[0.6rem]">{TYPES.map((t) => <Button key={t.id} onSelect={() => setTypes(types.includes(t.id) ? types.filter((x) => x !== t.id) : [...types, t.id])}>{types.includes(t.id) ? '✓ ' : ''}{t.label}</Button>)}</div>
      </div>
    </Modal>
  );
}
