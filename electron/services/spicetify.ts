import { app } from 'electron';
import { execFile, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { broadcast, fetchBuffer, fetchJson } from './bus';
import { loadSettings, saveSettings } from '../db';
import { log, logFile } from './log';

// Optional Spotify customisation with the open-source Spicetify project (https://spicetify.app), installed only when the user
// agrees. It adds Spicetify's CLI, the Marketplace (browse/install themes & extensions inside Spotify) and one polished theme
// (Sleek). It deliberately does NOT include any ad-blocking extension — that would circumvent Spotify's ad-supported model.
//
// SAFETY RULE: this installer never uninstalls, deletes or replaces anything the user already has. Spicetify can only patch the
// regular Spotify desktop app (%APPDATA%\Spotify), not the Microsoft Store edition, so when only the Store edition exists the
// desktop edition is installed NEXT TO it and the Store edition stays exactly as it was. "Restore" undoes Spicetify's changes.
//
// STAYING INSTALLED: a Spotify update replaces the patched files, which makes Spicetify "disappear". Once set up, MY SMART TV
// (1) stops Spotify from downloading updates (optional, on by default) and (2) re-applies Spicetify by itself if the patch is
// ever lost. Spicetify's backup of the original files is only cleared while Spotify is unpatched — clearing it on a patched
// Spotify leaves nothing to back up, and the only way out of that is reinstalling Spotify.

const LOCAL = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
const ROAMING = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
const HOME = path.join(LOCAL, 'spicetify');
const CLI = path.join(HOME, 'spicetify.exe');
const SPOTIFY_DIR = path.join(ROAMING, 'Spotify');
const SPOTIFY = path.join(SPOTIFY_DIR, 'Spotify.exe');
const APPS = path.join(SPOTIFY_DIR, 'Apps');
const PREFS = path.join(SPOTIFY_DIR, 'prefs');
const UPDATE_DIR = path.join(LOCAL, 'Spotify', 'Update'); // where Spotify downloads its own updates
const BLOCK_NOTE = path.join(UPDATE_DIR, 'blocked-by-my-smart-tv.txt');
const USERDATA = path.join(ROAMING, 'spicetify');
const SPOTIFY_SETUP_URL = 'https://download.scdn.co/SpotifyFullSetup.exe'; // Spotify's own installer
const MARKER = () => path.join(app.getPath('userData'), 'spicetify-managed.json');
const STATE = () => path.join(app.getPath('userData'), 'spicetify-state.json');

export const SCHEMES = ['Deep', 'Deeper', 'UltraBlack', 'Cherry', 'Coral', 'Wealthy', 'Greener', 'Nord'];

function run(file: string, args: string[], timeout = 120000): Promise<{ ok: boolean; out: string }> {
  return new Promise((resolve) => {
    const child = execFile(file, args, { windowsHide: true, timeout, maxBuffer: 4_000_000 }, (err, stdout, stderr) => resolve({ ok: !err, out: `${stdout || ''}${stderr || ''}`.trim() }));
    child.stdin?.end(); // never sit waiting on a question nobody can see
  });
}
const ps = (cmd: string, timeout = 60000) => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], timeout);
const cli = async (args: string[], timeout = 240000) => {
  const r = await run(CLI, ['--no-restart', ...args], timeout);
  log.info(`spicetify ${args.join(' ')}: ${r.ok ? 'ok' : 'failed'} ${r.out.slice(-300)}`);
  return r;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface SpicetifyStatus { spotifyInstalled: boolean; storeVersion: boolean; installed: boolean; theme: string; patched: boolean; needsRepair: boolean; updatesBlocked: boolean }

async function hasStoreSpotify(): Promise<boolean> {
  const r = await ps('(Get-AppxPackage -Name SpotifyAB.SpotifyMusic | Measure-Object).Count', 20000);
  return r.ok && Number(r.out.trim()) > 0;
}

async function spotifyRunning(): Promise<boolean> {
  const r = await run('tasklist', ['/FI', 'IMAGENAME eq Spotify.exe', '/NH', '/FO', 'CSV'], 15000);
  return r.out.toLowerCase().includes('spotify.exe');
}

async function closeSpotify() {
  await run('taskkill', ['/IM', 'Spotify.exe', '/F'], 15000);
  await sleep(1500);
}

// 'stock' = original files (fresh install, or an update replaced the patch); 'patched' = Spicetify is applied.
type PatchState = 'stock' | 'patched' | 'broken';
function patchState(): PatchState {
  if (fs.existsSync(path.join(APPS, 'xpui.spa'))) return 'stock';
  try { return fs.readFileSync(path.join(APPS, 'xpui', 'index.html'), 'utf8').includes('spicetifyWrapper') ? 'patched' : 'broken'; } catch { return 'broken'; }
}

// Does the user want Spicetify to stay on this PC? Set by install(), cleared by restore().
function wanted(): boolean {
  try { return JSON.parse(fs.readFileSync(STATE(), 'utf8')).keep === true; } catch { /* set up by an older version */ }
  // upgrade from 1.7.1 or earlier: only if this app installed it (its log says so) and it is still applied right now
  let upgraded = false;
  try { upgraded = fs.existsSync(CLI) && patchState() === 'patched' && fs.readFileSync(logFile(), 'utf8').includes('Spicetify: Done'); } catch { /* no log */ }
  if (upgraded) setWanted(true);
  return upgraded;
}
function setWanted(keep: boolean) {
  try { fs.writeFileSync(STATE(), JSON.stringify({ keep })); } catch (e) { log.warn('Could not save the Spicetify state', e); }
}

// Spotify updates itself by downloading into UPDATE_DIR. Denying this user the right to create or delete files there stops
// that. The folder also holds one note file: Spotify removes the folder at start-up when it is empty, which would drop the
// rule. Nothing in Spotify itself is modified, and removing the rule turns updates back on.
function updatesBlocked(): boolean {
  if (!fs.existsSync(UPDATE_DIR)) return false;
  const probe = path.join(UPDATE_DIR, 'mstv-probe.tmp');
  try { fs.writeFileSync(probe, ''); fs.unlinkSync(probe); return false; } catch (e: any) { return e?.code === 'EPERM' || e?.code === 'EACCES'; }
}

export async function setUpdateBlock(block: boolean): Promise<{ ok: boolean; error?: string }> {
  const user = `${process.env.USERDOMAIN}\\${process.env.USERNAME}`;
  try {
    if (block === updatesBlocked()) return { ok: true };
    if (!block) {
      const r = await run('icacls', [UPDATE_DIR, '/remove:d', user], 30000);
      if (!r.ok || updatesBlocked()) return { ok: false, error: 'Could not turn Spotify updates back on.' };
      fs.rmSync(BLOCK_NOTE, { force: true });
      return { ok: true };
    }
    if (await spotifyRunning()) return { ok: false, error: 'Close Spotify first. Updates will be blocked the next time it is closed.' };
    // set an already-downloaded update aside, otherwise Spotify installs it on its next start
    if (fs.existsSync(UPDATE_DIR) && fs.readdirSync(UPDATE_DIR).length) {
      fs.rmSync(UPDATE_DIR + '.old', { recursive: true, force: true });
      fs.renameSync(UPDATE_DIR, UPDATE_DIR + '.old');
    }
    fs.mkdirSync(UPDATE_DIR, { recursive: true });
    fs.writeFileSync(BLOCK_NOTE, 'MY SMART TV blocks Spotify updates here so that Spicetify stays installed.\r\nTurn it off in MY SMART TV: Settings, Spotify.\r\n');
    const r = await run('icacls', [UPDATE_DIR, '/deny', `${user}:(OI)(CI)(WD,AD,DE,DC)`], 30000);
    if (!r.ok || !updatesBlocked()) return { ok: false, error: 'Windows did not allow Spotify updates to be blocked.' };
    log.info('Spotify updates blocked');
    return { ok: true };
  } catch (e: any) {
    log.warn('Changing the Spotify update block failed', e);
    return { ok: false, error: e?.message || 'Could not change Spotify updates.' };
  }
}

export async function status(): Promise<SpicetifyStatus> {
  const spotifyInstalled = fs.existsSync(SPOTIFY);
  const installed = fs.existsSync(CLI);
  let theme = '';
  if (installed) { const r = await run(CLI, ['config', 'current_theme'], 15000); theme = r.ok ? r.out.split(/\r?\n/).pop() || '' : ''; }
  const patched = spotifyInstalled && patchState() === 'patched';
  return { spotifyInstalled, storeVersion: await hasStoreSpotify(), installed, theme, patched, needsRepair: spotifyInstalled && wanted() && (!patched || !installed), updatesBlocked: updatesBlocked() };
}

// Progress is only shown while the user is watching an install or a manual repair.
let showProgress = false;
const step = (pct: number, message: string, extra: Record<string, unknown> = {}) => { if (showProgress) broadcast('spicetify:progress', { pct, message, ...extra }); log.info(`Spicetify: ${message}`); };

async function download(url: string, digest?: string): Promise<Buffer> {
  if (!/^https:\/\/(github\.com|codeload\.github\.com|objects\.githubusercontent\.com|api\.github\.com|download\.scdn\.co)\//.test(url)) throw new Error('Refusing to download from an unexpected address.');
  const buf = await fetchBuffer(url, 240000);
  if (digest?.startsWith('sha256:')) {
    const got = crypto.createHash('sha256').update(buf).digest('hex');
    if (got !== digest.slice(7)) throw new Error('Download failed its integrity check — nothing was installed.');
  }
  return buf;
}

async function unzip(buf: Buffer, dest: string) {
  const tmp = path.join(app.getPath('temp'), `mstv-${Date.now()}.zip`);
  fs.writeFileSync(tmp, buf);
  fs.mkdirSync(dest, { recursive: true });
  const r = await run('tar', ['-xf', tmp, '-C', dest], 120000);
  try { fs.unlinkSync(tmp); } catch { /* ignore */ }
  if (!r.ok) throw new Error('Could not unpack a download: ' + r.out.slice(0, 200));
}

async function latestAsset(repo: string, match: RegExp) {
  const rel = await fetchJson<any>(`https://api.github.com/repos/${repo}/releases/latest`, 20000);
  const a = (rel.assets || []).find((x: any) => match.test(x.name));
  if (!a) throw new Error(`No download found for ${repo}.`);
  return { url: a.browser_download_url as string, digest: a.digest as string | undefined, version: rel.tag_name as string };
}

const startSpotify = () => { try { spawn(SPOTIFY, [], { detached: true, stdio: 'ignore' }).unref(); } catch { /* ignore */ } };

// Make the Spotify tile follow the customised desktop app (or back to whatever Spotify exists) — nothing is deleted.
function pointSpotifyTile(target: string | null) {
  try {
    const s = loadSettings(); const native = { ...(s.nativeApps || {}) };
    if (target) native.spotify = target; else delete native.spotify;
    saveSettings({ nativeApps: native });
    broadcast('settings:changed', {});
  } catch (e) { log.warn('Could not update the Spotify tile', e); }
}

// Run Spotify's own installer. Over an existing install it puts fresh program files back and keeps the account.
async function runSpotifySetup() {
  const setupPath = path.join(app.getPath('temp'), 'SpotifyFullSetup.exe');
  fs.writeFileSync(setupPath, await download(SPOTIFY_SETUP_URL));
  const sig = await ps(`$s = Get-AuthenticodeSignature -LiteralPath '${setupPath.replace(/'/g, "''")}'; "$($s.Status)|$($s.SignerCertificate.Subject)"`, 30000);
  if (!/^Valid\|.*Spotify/i.test(sig.out.trim())) { try { fs.unlinkSync(setupPath); } catch { /* ignore */ } throw new Error('The Spotify installer failed its signature check — nothing was installed.'); }
  await run(setupPath, ['/silent'], 240000);
  try { fs.unlinkSync(setupPath); } catch { /* ignore */ }
}

// Install the regular desktop edition from Spotify next to whatever is already there. Nothing is removed.
async function ensureDesktopSpotify() {
  if (fs.existsSync(SPOTIFY)) return;
  const store = await hasStoreSpotify();
  step(6, store ? 'Adding the Spotify desktop app next to your Microsoft Store Spotify (yours is not removed)…' : 'Preparing Spotify for Windows…');
  await closeSpotify();
  step(14, 'Downloading and installing Spotify for Windows from Spotify…');
  await runSpotifySetup();
  for (let i = 0; i < 60 && !fs.existsSync(SPOTIFY); i++) await sleep(2000);
  if (!fs.existsSync(SPOTIFY)) throw new Error('The Spotify desktop app could not be installed next to your current Spotify. Nothing was changed or removed. You can install it from spotify.com/download yourself and run this again.');
  try { fs.writeFileSync(MARKER(), JSON.stringify({ installedAt: Date.now(), hadStore: store })); } catch { /* ignore */ }
}

// Spicetify needs Spotify's "prefs" file, which exists once Spotify has been started once.
async function ensurePrefs() {
  if (fs.existsSync(PREFS)) return;
  step(30, 'Starting Spotify once to create its settings…');
  startSpotify();
  for (let i = 0; i < 30 && !fs.existsSync(PREFS); i++) await sleep(2000);
  await closeSpotify();
  if (!fs.existsSync(PREFS)) throw new Error('Spotify has not created its settings yet. Open Spotify once, sign in, close it, then run this again.');
}

async function downloadCli(): Promise<string> {
  const asset = await latestAsset('spicetify/cli', /windows-x64\.zip$/i);
  await unzip(await download(asset.url, asset.digest), HOME);
  if (!fs.existsSync(CLI)) throw new Error('Spicetify did not unpack correctly.');
  return asset.version;
}

// A new Spotify version can need a newer Spicetify. Returns true when one was installed.
async function updateCli(): Promise<boolean> {
  const current = (await run(CLI, ['-v'], 20000)).out.trim().replace(/^v/, '');
  const asset = await latestAsset('spicetify/cli', /windows-x64\.zip$/i);
  if (!current || asset.version.replace(/^v/, '') === current) return false;
  await downloadCli();
  return true;
}

async function downloadMarketplace() {
  const mp = await latestAsset('spicetify/marketplace', /^marketplace\.zip$/i);
  const mpDir = path.join(USERDATA, 'CustomApps');
  await unzip(await download(mp.url, mp.digest), mpDir);
  const dist = path.join(mpDir, 'marketplace-dist'); const target = path.join(mpDir, 'marketplace');
  if (fs.existsSync(dist)) { fs.rmSync(target, { recursive: true, force: true }); fs.renameSync(dist, target); }
}

async function downloadTheme() {
  const themesZip = await download('https://codeload.github.com/spicetify/spicetify-themes/zip/refs/heads/master');
  const tmpThemes = path.join(app.getPath('temp'), `mstv-themes-${Date.now()}`);
  await unzip(themesZip, tmpThemes);
  const root = fs.readdirSync(tmpThemes).map((d) => path.join(tmpThemes, d)).find((d) => fs.existsSync(path.join(d, 'Sleek')));
  if (!root) throw new Error('The theme download was not in the expected format.');
  const themesDir = path.join(USERDATA, 'Themes');
  fs.mkdirSync(themesDir, { recursive: true });
  fs.cpSync(path.join(root, 'Sleek'), path.join(themesDir, 'Sleek'), { recursive: true, force: true });
  fs.rmSync(tmpThemes, { recursive: true, force: true });
}

async function configure(pairs: string[][]) {
  for (const args of pairs) {
    const r = await cli(['config', ...args], 30000); if (!r.ok) throw new Error(`Spicetify config failed: ${r.out.slice(0, 200)}`);
  }
}

// Back up the original files and apply. Only ever called while Spotify is 'stock', so clearing the old backup is safe.
async function backupAndApply() {
  for (const d of ['Backup', 'Extracted']) fs.rmSync(path.join(USERDATA, d), { recursive: true, force: true });
  return cli(['backup', 'apply']);
}

// Bring Spotify to the patched state from whatever state it is in, keeping the user's theme and extensions.
async function applyPatch() {
  if (patchState() !== 'stock') {
    if (fs.existsSync(path.join(USERDATA, 'Backup', 'xpui.spa'))) {
      await cli(['apply']);
      if (patchState() === 'patched') return;
      await cli(['restore']);
    }
    if (patchState() !== 'stock') {
      // patched or half-patched with no usable backup: put Spotify's own files back (the user stays signed in)
      step(66, 'Repairing the Spotify program files…');
      await closeSpotify();
      await runSpotifySetup();
      for (let i = 0; i < 60 && patchState() !== 'stock'; i++) await sleep(2000);
      if (patchState() !== 'stock') throw new Error('Spotify’s original files could not be restored. Install Spotify again from spotify.com/download, then run this once more.');
      await closeSpotify();
    }
  }
  let r = await backupAndApply();
  if (patchState() === 'patched') return;
  if (await updateCli()) {
    if (patchState() !== 'stock') await cli(['restore']);
    if (patchState() === 'stock') r = await backupAndApply();
    if (patchState() === 'patched') return;
  }
  throw new Error('Spicetify could not patch Spotify (this Spotify version may not be supported yet): ' + r.out.slice(-300));
}

// One Spicetify job at a time: install, repair and restore must never overlap.
let queue: Promise<unknown> = Promise.resolve();
function exclusive<T>(job: () => Promise<T>): Promise<T> {
  const next = queue.then(job, job);
  queue = next.catch(() => undefined);
  return next;
}

export function install(scheme: string): Promise<{ ok: boolean; error?: string }> {
  return exclusive(async () => {
    showProgress = true;
    try {
      if (!SCHEMES.includes(scheme)) scheme = 'Deep';
      await ensureDesktopSpotify();
      await ensurePrefs();
      await closeSpotify();

      step(36, 'Downloading Spicetify…');
      log.info('Spicetify version ' + (await downloadCli()));

      step(44, 'Pointing Spicetify at the Spotify desktop app…');
      await configure([['spotify_path', SPOTIFY_DIR, 'prefs_path', PREFS]]);

      step(50, 'Downloading the Marketplace…');
      await downloadMarketplace();

      step(60, 'Downloading the Sleek theme…');
      await downloadTheme();

      step(72, 'Applying to Spotify…');
      await configure([['custom_apps', 'marketplace'], ['current_theme', 'Sleek'], ['color_scheme', scheme], ['inject_css', '1', 'replace_colors', '1', 'overwrite_assets', '1']]);
      await applyPatch();
      setWanted(true);

      let note = '';
      if (loadSettings().spotifyBlockUpdates) {
        step(90, 'Keeping this Spotify version so Spicetify stays installed…');
        const b = await setUpdateBlock(true);
        if (!b.ok) note = ' Spotify updates could not be blocked; MY SMART TV will re-apply Spicetify if an update removes it.';
      }

      pointSpotifyTile(SPOTIFY);
      step(96, 'Starting Spotify…');
      startSpotify();
      step(100, 'Done — the Spotify desktop app now has the Marketplace and the Sleek theme, and they will stay installed.' + note, { done: true });
      return { ok: true };
    } catch (e: any) {
      log.error('Spicetify install failed', e);
      step(0, e?.message || 'Installation failed.', { error: true });
      return { ok: false, error: e?.message || 'Installation failed.' };
    } finally { showProgress = false; }
  });
}

export type RepairResult = 'not-set-up' | 'ok' | 'repaired' | 'spotify-open' | 'failed';

// Make sure Spicetify is still there. By default this never interrupts Spotify while it is open; `force` (the user pressed
// "Repair now") closes it, repairs and reopens it.
export function repair(force = false): Promise<{ result: RepairResult; error?: string }> {
  return exclusive(async () => {
    if (!fs.existsSync(SPOTIFY) || !wanted()) return { result: 'not-set-up' as const };
    try {
      if (fs.existsSync(CLI) && patchState() === 'patched') {
        if (loadSettings().spotifyBlockUpdates) await setUpdateBlock(true);
        return { result: 'ok' as const };
      }
      const running = await spotifyRunning();
      if (running && !force) return { result: 'spotify-open' as const };
      showProgress = force;
      step(10, 'Spicetify went missing (usually after a Spotify update). Putting it back…');
      if (running) await closeSpotify();
      await ensurePrefs();
      if (!fs.existsSync(CLI)) await downloadCli();
      await configure([['spotify_path', SPOTIFY_DIR, 'prefs_path', PREFS]]);
      if (!fs.existsSync(path.join(USERDATA, 'CustomApps', 'marketplace'))) { await downloadMarketplace(); await configure([['custom_apps', 'marketplace']]); }
      const theme = (await run(CLI, ['config', 'current_theme'], 15000)).out.trim();
      if (theme === 'Sleek' && !fs.existsSync(path.join(USERDATA, 'Themes', 'Sleek'))) await downloadTheme();
      step(50, 'Applying to Spotify…');
      await applyPatch();
      if (loadSettings().spotifyBlockUpdates) await setUpdateBlock(true);
      if (running) startSpotify();
      step(100, 'Spicetify is back, with your theme and extensions.', { done: true });
      return { result: 'repaired' as const };
    } catch (e: any) {
      log.error('Spicetify repair failed', e);
      step(0, e?.message || 'Repair failed.', { error: true });
      return { result: 'failed' as const, error: e?.message || 'Repair failed.' };
    } finally { showProgress = false; }
  });
}

// Checks shortly after start-up and then every few minutes, so a lost patch is fixed as soon as Spotify is closed.
export function startSpicetifyKeeper() {
  let told = ''; let failedAt = 0;
  const check = async () => {
    if (Date.now() - failedAt < 6 * 3600_000) return; // don't re-download over and over after a failure
    const r = await repair().catch((e: any) => ({ result: 'failed' as const, error: String(e?.message || e) }));
    if (r.result === 'failed') failedAt = Date.now();
    if (r.result === 'repaired' || ((r.result === 'spotify-open' || r.result === 'failed') && told !== r.result)) broadcast('spicetify:keeper', r);
    told = r.result;
  };
  setTimeout(check, 15_000);
  setInterval(check, 5 * 60_000);
}

// Restore = undo exactly what Spicetify changed. Spotify itself, your account and your tiles are kept.
export function restore(): Promise<{ ok: boolean; error?: string }> {
  return exclusive(async () => {
    if (!fs.existsSync(CLI)) return { ok: false, error: 'Spicetify is not installed.' };
    await closeSpotify();
    const r = patchState() === 'stock' ? { ok: true, out: '' } : await cli(['restore'], 120000);
    if (r.ok) {
      setWanted(false);
      await setUpdateBlock(false);
      pointSpotifyTile(null); // the tile re-detects whichever Spotify is installed
      try { fs.unlinkSync(MARKER()); } catch { /* ignore */ }
    }
    if (fs.existsSync(SPOTIFY)) startSpotify();
    return r.ok ? { ok: true } : { ok: false, error: r.out.slice(-300) || 'Restore failed.' };
  });
}

export const hasDesktopSpotify = () => fs.existsSync(SPOTIFY);
export const hasAnySpotify = async () => hasDesktopSpotify() || (await hasStoreSpotify());

export function openSpotify() { if (fs.existsSync(SPOTIFY)) { startSpotify(); return true; } return false; }
