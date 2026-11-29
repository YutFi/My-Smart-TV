import { app } from 'electron';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { log } from './log';
import INSTALL_BRAVE_PS from '../../build/install-brave.ps1';

// Brave is the preferred browser for streaming apps and websites. The Windows setup installs it together with
// MY SMART TV; this service covers PCs where that step failed (for example no internet at the time).

const ROOTS = [process.env['ProgramFiles'], process.env['ProgramFiles(x86)'], process.env['LOCALAPPDATA']].filter(Boolean) as string[];

export function braveExe(): string {
  return ROOTS.map((r) => path.join(r, 'BraveSoftware\\Brave-Browser\\Application\\brave.exe')).find((p) => fs.existsSync(p)) || '';
}

// Brave gets its own TV profile: a profile created by Edge or Chrome cannot be reused safely.
export const braveProfile = () => path.join(app.getPath('userData'), 'browser-profile-brave');
const localState = () => path.join(braveProfile(), 'Local State');

function readLocalState(): any {
  try { return JSON.parse(fs.readFileSync(localState(), 'utf8')); } catch (e: any) { if (e?.code === 'ENOENT') return {}; throw e; }
}

// Netflix, Disney+, Prime Video etc. need Google's Widevine component, which Brave leaves off until the user allows it.
export function widevineEnabled(): boolean {
  try { return readLocalState().brave?.widevine_opted_in === true; } catch { return false; }
}

// Only called after the user agreed in the app. Brave must not be running with the TV profile while this is written.
export function enableWidevine(): { ok: boolean; error?: string } {
  try {
    const state = readLocalState();
    state.brave = { ...(state.brave || {}), widevine_opted_in: true };
    fs.mkdirSync(braveProfile(), { recursive: true });
    fs.writeFileSync(localState(), JSON.stringify(state));
    log.info('Widevine enabled for the TV Brave profile');
    return { ok: true };
  } catch (e: any) {
    log.error('Could not enable Widevine', e);
    return { ok: false, error: 'Could not change the Brave settings. Close Brave and try again.' };
  }
}

export const braveStatus = () => ({ installed: !!braveExe(), widevine: widevineEnabled() });

let installing: Promise<{ ok: boolean; error?: string }> | null = null;

export function installBrave(): Promise<{ ok: boolean; error?: string }> {
  installing ||= new Promise<{ ok: boolean; error?: string }>((resolve) => {
    const file = path.join(app.getPath('userData'), 'install-brave.ps1');
    fs.writeFileSync(file, INSTALL_BRAVE_PS);
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file], { windowsHide: true, timeout: 900_000 }, (_err, out) => {
      const text = String(out || '').trim();
      log.info('Brave setup: ' + text);
      resolve(braveExe() ? { ok: true } : { ok: false, error: text.split(/\r?\n/).pop() || 'Brave could not be installed.' });
    });
  }).finally(() => { installing = null; });
  return installing;
}
