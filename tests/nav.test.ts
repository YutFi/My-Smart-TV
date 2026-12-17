// Existing remote / controller / air-mouse navigation (src/lib/nav.ts) against a fake grid of tiles and a fake clock.
import { test } from 'node:test';
import assert from 'node:assert/strict';

let now = 10000; let pad: any = null;
const rafs: (() => void)[] = []; const win: Record<string, (e: any) => void> = {};
const define = (k: string, v: unknown) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
const tiles: any[] = [];
const root = { contains: (e: unknown) => tiles.includes(e), querySelectorAll: () => tiles };
for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) {
  const r = { left: x * 100, right: x * 100 + 90, top: y * 100, bottom: y * 100 + 90, width: 90, height: 90 };
  const t: any = { id: `${x},${y}`, getBoundingClientRect: () => r, hasAttribute: (a: string) => a === 'data-f', closest: (s: string) => (s === '[data-f]' ? t : null), focus: () => { (document as any).activeElement = t; }, isConnected: true, dispatchEvent() { /* edge */ } };
  tiles.push(t);
}
define('window', { addEventListener: (n: string, f: (e: any) => void) => { win[n] = f; }, setTimeout: () => 0 });
define('document', { activeElement: null, body: {}, getElementById: () => root, addEventListener() { /* unused */ }, documentElement: { dataset: {}, classList: { add() { /* unused */ }, remove() { /* unused */ } } } });
define('getComputedStyle', () => ({}));
define('performance', { now: () => now });
define('navigator', { getGamepads: () => [pad] });
define('requestAnimationFrame', (f: () => void) => rafs.push(f));
define('MutationObserver', class { observe() { /* unused */ } });
define('CustomEvent', class { });
// eslint-disable-next-line @typescript-eslint/no-require-imports
const nav = require('../src/lib/nav') as typeof import('../src/lib/nav');
nav.initNav();

const base = { moveSpeed: 3, stickSensitivity: 3, pointerSensitivity: 'high' as const };
const at = () => (document.activeElement as any).id as string;
const go = (id: string) => tiles.find((t) => t.id === id).focus();
const key = (k: string, repeat = false) => win.keydown({ key: k, repeat, preventDefault() { /* unused */ } });
const frame = () => rafs.splice(0).forEach((f) => f());
const rest = () => { pad = { index: 0, buttons: [], axes: [0, 0] }; frame(); };

test('arrow keys move one tile and stop at the edge', () => {
  nav.configureNav(base); go('0,0');
  now += 5000; key('ArrowRight'); assert.equal(at(), '1,0');
  now += 500; key('ArrowDown'); assert.equal(at(), '1,1');
  now += 500; key('ArrowLeft'); now += 500; key('ArrowLeft'); assert.equal(at(), '0,1');
});

test('movement speed paces held Up and Down and never drops single presses', () => {
  for (const [moveSpeed, expected] of [[1, 2], [2, 4], [3, 6], [4, 8], [5, 16]]) {
    nav.configureNav({ ...base, moveSpeed }); go('0,0'); now += 5000;
    key('ArrowDown');
    for (let i = 1; i < 16; i++) { now += 33; key('ArrowDown', true); }
    assert.equal(Number(at().split(',')[1]), expected, `speed ${moveSpeed}`);
  }
  nav.configureNav({ ...base, moveSpeed: 1 }); go('0,0'); now += 5000;
  for (let i = 0; i < 3; i++) { now += 10; key('ArrowRight'); }
  assert.equal(at(), '3,0');
});

test('holding Left or Right moves one tile only; each press moves one tile', () => {
  for (const moveSpeed of [1, 3, 5]) {
    nav.configureNav({ ...base, moveSpeed }); go('5,5'); now += 5000;
    key('ArrowRight');
    for (let i = 1; i < 30; i++) { now += 33; key('ArrowRight', true); }
    assert.equal(at(), '6,5', `held right, speed ${moveSpeed}`);
    for (let i = 0; i < 3; i++) { now += 400; key('ArrowLeft'); }
    assert.equal(at(), '3,5', `three left presses, speed ${moveSpeed}`);
    now += 400; key('ArrowLeft', true); now += 400; key('ArrowLeft', true);
    assert.equal(at(), '3,5', `held left does not move, speed ${moveSpeed}`);
  }
});

test('controller stick sensitivity and one direction per push', () => {
  const push = (ax: number, ay: number, stickSensitivity: number) => { nav.configureNav({ ...base, stickSensitivity }); rest(); go('2,2'); now += 5000; pad = { index: 0, buttons: [], axes: [ax, ay] }; frame(); return at(); };
  assert.equal(push(0.8, 0, 1), '2,2'); assert.equal(push(0.9, 0, 1), '3,2');
  assert.equal(push(0.25, 0, 5), '2,2'); assert.equal(push(0.35, 0, 5), '3,2');
  assert.equal(push(0, -0.9, 5), '2,1'); assert.equal(push(0.9, 0.6, 5), '3,2'); assert.equal(push(0.8, 0.8, 5), '3,2');
});

test('air mouse sensitivity ignores small wobbles', () => {
  const point = (x: number, y: number) => win.pointermove({ clientX: x, clientY: y, target: tiles.find((t) => { const r = t.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }) });
  for (const [mode, wobble, moveFar] of [['high', '1,0', '1,0'], ['medium', '0,0', '1,0'], ['low', '0,0', '1,0'], ['off', '0,0', '0,0']] as const) {
    nav.configureNav(base); point(450, 450); point(85, 45);
    nav.configureNav({ ...base, pointerSensitivity: mode });
    point(102, 45); assert.equal(at(), wobble, `${mode} wobble`);
    point(85, 45); go('0,0'); point(80, 45); point(185, 45); assert.equal(at(), moveFar, `${mode} move`);
  }
});
