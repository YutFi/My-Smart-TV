// Automatic updates with electron-updater. Packaged builds check GitHub releases of this repo, download in the
// background and install when the app is next closed. A custom update server (Settings → Network) replaces GitHub.
import { app } from 'electron';
import { loadSettings } from '../db';
import { log } from './log';
import { broadcast } from './bus';
import { feedFor, FIRST_CHECK_DELAY_MS, CHECK_INTERVAL_MS, type UpdateFeed } from './updateFeed';

export type UpdateResult = { state: 'dev' | 'error' | 'current' | 'available' | 'downloading' | 'ready'; message: string };
export type UpdateStatus = { state: 'none' | 'available' | 'downloading' | 'ready'; version: string; percent: number };

let listening = false;
let readyVersion: string | null = null;
let status: UpdateStatus = { state: 'none', version: '', percent: 0 };
let installWhenReady = false;
const setStatus = (p: Partial<UpdateStatus>) => { status = { ...status, ...p }; broadcast('update:status', status); };
/** What the app should show right now (asked for when the window opens, in case the event came earlier). */
export const updateStatus = (): UpdateStatus => status;
let inFlight: Promise<UpdateResult> | null = null;

function updater(): any {
  return require('electron-updater').autoUpdater;
}

function configure(feed: UpdateFeed) {
  const au = updater();
  au.autoDownload = false; // the person clicks the "update available" prompt to download and install
  au.autoInstallOnAppQuit = true;
  au.allowPrerelease = false;
  au.logger = { info: (m: unknown) => log.info(`[update] ${m}`), warn: (m: unknown) => log.warn(`[update] ${m}`), error: (m: unknown) => log.error(`[update] ${m}`), debug: () => undefined };
  au.setFeedURL(feed);
}

function listen() {
  if (listening) return;
  listening = true;
  const au = updater();
  au.on('update-available', (info: { version: string }) => {
    log.info(`Update ${info.version} is available`);
    if (!readyVersion) setStatus({ state: 'available', version: info.version, percent: 0 });
  });
  au.on('download-progress', (p: { percent: number }) => setStatus({ state: 'downloading', percent: Math.round(p.percent || 0) }));
  au.on('update-downloaded', (info: { version: string }) => {
    readyVersion = info.version;
    setStatus({ state: 'ready', version: info.version, percent: 100 });
    log.info(`Update ${info.version} downloaded`);
    broadcast('update:ready', { version: info.version });
    if (installWhenReady) setTimeout(() => au.quitAndInstall(true, true), 600); // silent install, then the app starts again
  });
  au.on('error', (e: unknown) => { log.warn('Update error', e); installWhenReady = false; if (status.state === 'downloading') setStatus({ state: 'available', percent: 0 }); });
}

/** Checks for an update now. Safe to call from the Settings button or the timer. */
export function checkNow(customServer: string): Promise<UpdateResult> {
  if (!app.isPackaged) return Promise.resolve({ state: 'dev', message: 'Updates are only available in the installed app.' });
  const feed = feedFor(customServer);
  if (!feed) return Promise.resolve({ state: 'error', message: 'The update server must be an https:// address. Leave it empty to use GitHub releases.' });
  if (readyVersion) return Promise.resolve({ state: 'ready', message: `Version ${readyVersion} is ready. It installs when you close the app.` });
  if (inFlight) return inFlight;
  listen();
  configure(feed);
  inFlight = (async (): Promise<UpdateResult> => {
    try {
      const r = await updater().checkForUpdates();
      if (r?.isUpdateAvailable && r.updateInfo?.version) {
        return { state: 'available', message: `Version ${r.updateInfo.version} is available. Click the update prompt to install it.` };
      }
      return { state: 'current', message: 'You are on the latest version.' };
    } catch (e: any) {
      log.warn('Update check failed', e);
      return { state: 'error', message: e?.message || 'Update check failed.' };
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

/** The person clicked the update prompt: download the new version (if needed) and install it now. */
export async function installNow(customServer: string): Promise<UpdateStatus> {
  if (!app.isPackaged) return status;
  if (readyVersion) { updater().quitAndInstall(true, true); return status; }
  if (status.state === 'downloading') return status;
  if (status.state !== 'available') { const r = await checkNow(customServer); if (r.state !== 'available') return status; }
  installWhenReady = true;
  setStatus({ state: 'downloading', percent: 0 });
  try { await updater().downloadUpdate(); } catch (e: any) { installWhenReady = false; log.warn('Update download failed', e); setStatus({ state: 'available', percent: 0 }); throw new Error(e?.message || 'The update could not be downloaded.'); }
  return status;
}

/** Starts the background checks: shortly after launch, then every few hours. Packaged builds only. */
export function startAutoUpdates() {
  if (!app.isPackaged) return;
  const tick = () => {
    const s = loadSettings();
    if (!s.autoUpdates) return;
    checkNow(s.updateServer).then((r) => log.info(`Auto update check: ${r.state} ${r.message}`)).catch(() => undefined);
  };
  setTimeout(tick, FIRST_CHECK_DELAY_MS);
  setInterval(tick, CHECK_INTERVAL_MS);
}
