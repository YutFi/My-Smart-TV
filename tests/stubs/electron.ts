// The parts of Electron the main-process modules touch, for tests. Nothing here opens windows or other programs.
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

export const state = {
  userData: fs.mkdtempSync(path.join(os.tmpdir(), 'mstv-test-')),
  handlers: new Map<string, (e: any, ...args: any[]) => any>(),
  opened: [] as string[],
};

export const app = { getPath: (_n: string) => state.userData, isPackaged: false, getVersion: () => 'test', getLoginItemSettings: () => ({ openAtLogin: false }), setLoginItemSettings: () => undefined, quit: () => undefined };
export const ipcMain = { handle: (c: string, f: (e: any, ...args: any[]) => any) => { state.handlers.set(c, f); }, on: () => undefined };
export const shell = { openExternal: async (u: string) => { state.opened.push(u); }, openPath: async (p: string) => { state.opened.push(p); return ''; } };
export const safeStorage = { isEncryptionAvailable: () => false, encryptString: (s: string) => Buffer.from(s), decryptString: (b: Buffer) => b.toString() };
export const dialog = {};
export class BrowserWindow { static getAllWindows() { return []; } static fromWebContents() { return null; } }
export const session = {};
export const screen = { getAllDisplays: () => [], getPrimaryDisplay: () => ({ id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 } }) };
export const powerSaveBlocker = { start: () => 1, stop: () => undefined };
export const net = { isOnline: () => false };
export const powerMonitor = { on: () => undefined };
