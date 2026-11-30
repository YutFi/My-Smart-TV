// Runs the tests in tests/*.test.ts with Node's built-in test runner inside Electron's own Node.js, so SQLite and the
// runtime match the app. TypeScript is bundled with the esbuild that already builds the app; `electron` and `react`
// are replaced by small stand-ins.   Usage: npm test   (or: npm test -- search)
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { readdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, '.test-build'); 
const only = process.argv[2] || '';
const files = readdirSync(path.join(root, 'tests')).filter((f) => f.endsWith('.test.ts') && f.includes(only));
if (!files.length) { console.error('No test files match'); process.exit(1); }
rmSync(out, { recursive: true, force: true });
await build({
  entryPoints: files.map((f) => path.join(root, 'tests', f)), outdir: out, outExtension: { '.js': '.cjs' }, bundle: true, platform: 'node', format: 'cjs', target: 'node22', logLevel: 'warning',
  loader: { '.ps1': 'text' }, external: ['electron-updater'],
  alias: { electron: path.join(root, 'tests', 'stubs', 'electron.ts'), react: path.join(root, 'tests', 'stubs', 'react.ts') },
});
const electron = createRequire(import.meta.url)('electron'); // path to electron.exe
const r = spawnSync(electron, ['--test', '--test-reporter=spec', ...files.map((f) => path.join(out, f.replace(/\.ts$/, '.cjs')))], { stdio: 'inherit', env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, cwd: root });
process.exit(r.status ?? 1);
