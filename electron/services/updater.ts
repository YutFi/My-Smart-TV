// Automatic updates with electron-updater. Packaged builds check GitHub releases of this repo, download in the
// background and install when the app is next closed. A custom update server (Settings → Network) replaces GitHub.
import { app } from 'electron';
import { loadSettings } from '../db';
import { log } from './log';
import { broadcast } from './bus';
import { feedFor, FIRST_CHECK_DELAY_MS, CHECK_INTERVAL_MS, type UpdateFeed } from './updateFeed';

export type UpdateResult = { state: 'dev' | 'error' | 'current' | 'downloading' | 'ready'; message: string };

let listening = false;
let readyVersion: string | null = null;
let inFlight: Promise<UpdateResult> | null = null;

function updater(): any {
  return require('electron-updater').autoUpdater;
}

function configure(feed: UpdateFeed) {
  const au = updater();
  au.autoDownload = true;
  au.autoInstallOnAppQuit = true;
  au.allowPrerelease = false;
  au.logger = { info: (m: unknown) => log.info(`[update] ${m}`), warn: (m: unknown) => log.warn(`[update] ${m}`), error: (m: unknown) => log.error(`[update] ${m}`), debug: () => undefined };
  au.setFeedURL(feed);
}

function listen() {
  if (listening) return;
  listening = true;
  const au = updater();
  au.on('update-downloaded', (info: { version: string }) => {
    readyVersion = info.version;
    log.info(`Update ${info.version} downloaded; it installs when the app closes`);
    broadcast('update:ready', { version: info.version });
  });
  au.on('error', (e: unknown) => log.warn('Update error', e));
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
        return { state: 'downloading', message: `Version ${r.updateInfo.version} found. It downloads now and installs when you close the app.` };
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
