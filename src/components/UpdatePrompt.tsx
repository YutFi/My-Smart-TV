// "Update available — click to update". Shown over every screen once a newer published version is found;
// clicking it downloads and installs the update, then MY SMART TV starts again by itself.
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { toast } from '../lib/app';
import { Focusable } from './ui';

type Status = { state: 'none' | 'available' | 'downloading' | 'ready'; version: string; percent: number };

export function UpdatePrompt() {
  const [st, setSt] = useState<Status>({ state: 'none', version: '', percent: 0 });
  useEffect(() => {
    api.system.updateStatus().then(setSt).catch(() => undefined); // the check may have finished before this screen opened
    return api.on('update:status', (s: Status) => setSt(s));
  }, []);
  if (st.state === 'none') return null;
  const click = async () => {
    if (st.state === 'downloading') return;
    try { await api.system.installUpdate(); } catch (e: any) { toast(e?.message || 'The update could not be installed.', 'error', 6000); }
  };
  const text = st.state === 'available' ? `Update ${st.version} available — click to update`
    : st.state === 'downloading' ? `Downloading update ${st.version}… ${st.percent}%`
      : `Update ${st.version} ready — click to restart and install`;
  return (
    <div className="fixed bottom-[2rem] right-[3.5rem] z-[90]">
      <Focusable fk="update:prompt" onSelect={click} title="Update MY SMART TV" className="f-btn flex items-center gap-[0.8rem] !bg-accent-purple/90 px-[1.6rem] py-[0.8rem] text-[1.2rem] font-bold shadow-xl">
        <span className="text-[1.4rem]">{st.state === 'downloading' ? '⏳' : '⬆'}</span>{text}
      </Focusable>
    </div>
  );
}
