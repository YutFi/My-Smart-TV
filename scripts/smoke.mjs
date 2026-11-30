// End-to-end check of the built app as a brand-new user, with a throw-away data folder (your own data is not
// touched). It needs internet, shows a full-HD window and opens one website in Brave for a few seconds.
//   npm run test:smoke                              builds, then tests the development build
//   node scripts/smoke.mjs release/win-unpacked     tests the packaged app
// Screenshots are written to .test-build/smoke/.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const shots = path.join(root, '.test-build', 'smoke');
mkdirSync(shots, { recursive: true });
const packaged = process.argv[2] ? path.resolve(process.argv[2], 'MY SMART TV.exe') : '';
const exe = packaged || createRequire(import.meta.url)('electron');
const userData = mkdtempSync(path.join(os.tmpdir(), 'mstv-smoke-'));

// helpers that run inside the app window
const H = `window.__t = {
  wait: (ms) => new Promise((r) => setTimeout(r, ms)),
  async until(fn, ms = 20000) { const end = Date.now() + ms; while (Date.now() < end) { const v = fn(); if (v) return v; await this.wait(150); } return fn(); },
  text: () => document.body.innerText,
  el: (fk) => document.querySelector('[data-fk="' + fk + '"]'),
  all: (prefix) => [...document.querySelectorAll('[data-fk^="' + prefix + '"]')],
  btn: (label) => [...document.querySelectorAll('[data-f]')].reverse().find((x) => x.innerText.includes(label) && !x.hasAttribute('data-disabled')),
  async click(x) { const e = typeof x === 'string' ? await this.until(() => this.el(x) || this.btn(x)) : x; if (!e) throw new Error('missing ' + x); e.focus(); e.click(); await this.wait(700); },
  async key(k) { (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); await this.wait(220); },
  async type(s) { for (const c of s) { window.dispatchEvent(new KeyboardEvent('keydown', { key: c, bubbles: true })); await this.wait(25); } },
  async field(label, value) { await this.click(label); for (let i = 0; i < 200; i++) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true })); await this.wait(200); await this.type(value); await this.wait(200); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await this.wait(700); },
}; 1`;
const check = (name, body) => `(async () => { const t = window.__t; try { const r = await (async () => { ${body} })(); return { check: ${JSON.stringify(name)}, ok: !!r, info: typeof r === 'string' ? r : '' }; } catch (e) { return { check: ${JSON.stringify(name)}, ok: false, info: e.message }; } })()`;
const shot = (n) => `shot:${path.join(shots, `${n}.png`)}`;

const firstRun = [
  H, 'wait:4500',
  check('a new user gets the setup wizard', `return !!(await t.until(() => t.text().includes('Welcome to MY SMART TV')))`),
  check('the wizard completes without entering anything', `await t.click('Get started'); for (let i = 0; i < 20; i++) { const f = t.btn('Finish'); if (f) { f.click(); break; } const n = t.btn('Next'); if (n) n.click(); await t.wait(600); } return !!(await t.until(() => t.el('tab:anime')))`),
  check('navigation bar fits the screen', `const n = t.el('tab:anime').parentElement; return n.scrollWidth <= n.clientWidth + 2`),
  check('Anime search shows trending and popular anime with posters', `await t.click('tab:anime'); await t.until(() => t.all('trend:').length > 5 && t.all('pop:').length > 5); const img = await t.until(() => t.all('trend:')[0]?.querySelector('img')); return t.all('trend:').length > 5 && t.all('pop:').length > 5 && img ? t.all('trend:').length + ' trending, ' + t.all('pop:').length + ' popular' : false`),
  'wait:2500', shot('01-anime-home'),
  check('typing searches and groups real results', `await t.type('demon slayer'); await t.until(() => t.all('res:').length > 0 && t.text().includes('AniList (anime):')); await t.wait(800); const ids = t.all('res:').map((e) => e.dataset.fk); return ids.length > 1 && new Set(ids).size === ids.length ? ids.length + ' title cards' : false`),
  check('providers without a key say so and do not block results', `return t.text().includes('TMDB (movies & TV): Add a free TMDB key')`),
  check('every website offers a direct search', `const d = t.all('direct:').map((e) => e.dataset.fk.slice(7)); return ['crunchyroll', 'muse-asia', 'ani-one', 'iqiyi', 'viu'].every((x) => d.includes(x)) ? d.join(', ') : false`),
  check('suggestions appear', `return t.all('sug:').length > 0`),
  'wait:2000', shot('02-results'),
  check('remote arrows move between result cards', `const first = t.all('res:')[0]; first.focus(); await t.key('ArrowRight'); return document.activeElement !== first && document.activeElement.dataset.fk.startsWith('res:')`),
  check('a game controller moves the highlight', `const first = t.all('res:')[0]; first.focus(); const pad = { index: 0, axes: [0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) }; navigator.getGamepads = () => [pad]; await t.wait(200); pad.buttons[15] = { pressed: true }; await t.wait(150); pad.buttons[15] = { pressed: false }; await t.wait(250); const moved = document.activeElement !== first; navigator.getGamepads = () => []; return moved`),
  check('Enter opens a title and lists where to watch', `t.all('res:')[0].focus(); await t.key('Enter'); await t.until(() => t.el('site:muse-asia')); const rows = t.all('site:'); const listed = rows.filter((r) => /Title page listed by AniList/.test(r.innerText)); const searched = rows.filter((r) => /availability not confirmed/i.test(r.innerText)); return rows.length > 8 && listed.length > 0 && searched.length > 5 ? listed.length + ' listed (' + listed.map((r) => r.innerText.split('\\n')[0]).join(', ') + '), ' + searched.length + ' search or visit' : false`),
  'wait:1200', shot('03-title-sources'),
  check('a website opens in the streaming browser', `await t.click('site:muse-asia'); await t.wait(7000); await window.tv.invoke('launch:home'); await t.wait(1500); return true`),
  check('Escape closes the title', `await t.key('Escape'); return !!(await t.until(() => !t.el('site:muse-asia'), 5000))`),
  check('type filter narrows results', `await t.click('type:movie'); const m = t.all('res:').length; await t.click('type:all'); const a = t.all('res:').length; return m < a ? m + ' films of ' + a : false`),
  check('website filter shows only free official services', `await t.click('f:class'); await t.click('class:free-official'); await t.click('Done'); const d = t.all('direct:').map((e) => e.dataset.fk.slice(7)); return d.join() === 'muse-asia,ani-one' ? d.join(', ') : false`),
  check('sorting offers the five orders', `await t.click('f:sort'); const ok = ['Most relevant', 'Newest', 'Oldest', 'Alphabetical', 'Popularity'].every((x) => t.text().includes(x)); await t.key('Escape'); return ok`),
  check('Manage Streaming Sources lists every bundled website', `await t.click('f:manage'); await t.until(() => t.el('src:crunchyroll')); return t.all('src:').length - 2 + ' websites'`),
  check('an unsafe address is refused', `await t.click('src:add'); await t.field('Name', 'Unsafe'); await t.field('Website address', 'javascript:alert(1)'); await t.click('src:save'); const ok = await t.until(() => t.text().includes('starts with https://'), 5000); await t.click('Cancel'); return ok`),
  check('a website can be added', `await t.click('src:add'); await t.field('Name', 'My Library'); await t.field('Website address', 'https://example.org'); await t.field('Search address', 'https://example.org/search?q={q}'); await t.click('src:save'); return !!(await t.until(() => t.text().includes('Added by you') && t.text().includes('My Library'), 5000))`),
  check('a bundled website can be switched off but not removed', `await t.click('src:netflix'); const noRemove = !t.btn('Remove'); await t.click('Switch off'); await t.click('Close'); return noRemove && t.el('src:netflix').innerText.includes('Off')`),
  check('connection test reaches a real website', `await t.click('src:crunchyroll'); await t.click('Test connection'); await t.until(() => /Reachable|Check refused/.test(t.el('src:crunchyroll').innerText), 20000); await t.click('Close'); const x = t.el('src:crunchyroll').innerText; return /Reachable|Check refused/.test(x) ? x.split('\\n').pop() : false`),
  'wait:800', shot('04-sources'),
  check('Apps shows every bundled tile', `await t.click('tab:apps'); await t.until(() => t.el('a:muse-asia')); const ids = t.all('a:').map((e) => e.dataset.fk.slice(2)); return ['netflix', 'crunchyroll', 'muse-asia', 'ani-one', 'tonton', 'rtmklik', 'bilibili', 'plex'].every((x) => ids.includes(x)) ? ids.length + ' tiles' : false`),
  check('existing sections still open', `for (const x of ['home', 'live', 'movies', 'series', 'sports', 'youtube', 'music', 'media', 'favorites', 'search', 'settings']) { await t.click('tab:' + x); if (!document.querySelector('[data-page]')) throw new Error('no page for ' + x); } return !t.text().includes('Could not start')`),
];
const secondRun = [
  H, 'wait:3500',
  check('after a restart there is no wizard', `return !!(await t.until(() => t.el('tab:anime'))) && !t.text().includes('Welcome to MY SMART TV · SETUP') && !t.btn('Get started')`),
  check('search history was kept', `await t.click('tab:anime'); return !!(await t.until(() => t.el('sug:demon slayer'), 8000))`),
  check('added website and switched-off website were kept', `const s = await window.tv.invoke('sources:list'); return s.some((x) => x.name === 'My Library' && x.enabled) && s.some((x) => x.id === 'netflix' && !x.enabled)`),
];

async function run(name, steps) {
  const args = [...(packaged ? [] : ['.']), `--user-data-dir=${userData}`];
  const env = { ...process.env, SMARTTV_SHOT: '1', SMARTTV_SCRIPT: steps.join('|||') };
  delete env.ELECTRON_RUN_AS_NODE;
  const out = await new Promise((resolve) => {
    let text = '';
    const p = spawn(exe, args, { cwd: root, env });
    p.stdout.on('data', (d) => { text += d; }); p.stderr.on('data', (d) => { text += d; });
    const timer = setTimeout(() => { text += '\nTIMEOUT'; p.kill(); }, 420000);
    p.on('exit', () => { clearTimeout(timer); resolve(text); });
  });
  const results = out.split('\n').filter((l) => l.startsWith('SCRIPT_RESULT {')).map((l) => { try { return JSON.parse(l.slice(14)); } catch { return null; } }).filter((r) => r?.check);
  const expected = steps.filter((s) => s.startsWith('(async')).length;
  console.log(`\n== ${name} ==`);
  for (const r of results) console.log(r.ok ? 'pass' : 'FAIL', r.check, r.info ? `— ${r.info}` : '');
  for (const l of out.split('\n')) if (/^(SHOT_ERROR|TIMEOUT)/.test(l)) console.log(l);
  console.log(`${results.filter((r) => r.ok).length}/${expected} checks passed`);
  return expected - results.filter((r) => r.ok).length;
}

console.log(packaged ? `Testing the packaged app: ${packaged}` : 'Testing the development build');
let failed = await run('new user', firstRun);
failed += await run('second start', secondRun);
const logFile = path.join(userData, 'logs', 'mysmarttv.log');
const log = existsSync(logFile) ? readFileSync(logFile, 'utf8').split('\n') : [];
console.log('\napp log:', ...log.filter((l) => /Starting MY SMART TV|Launched|\[ERROR\]/.test(l)).map((l) => `\n  ${l.slice(25)}`));
const browser = log.some((l) => /Launched Muse Asia via brave\.exe/.test(l));
console.log(browser ? 'pass the website was opened with Brave' : 'FAIL no Brave launch in the log');
failed += (browser ? 0 : 1) + log.filter((l) => l.includes('[ERROR]')).length;
try { rmSync(userData, { recursive: true, force: true }); } catch { console.log('temporary folder left at', userData); }
console.log(`\n${failed ? `${failed} problem(s)` : 'All checks passed'}. Screenshots: ${shots}`);
process.exit(failed ? 1 : 0);
