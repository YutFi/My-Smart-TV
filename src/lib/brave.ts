import { api } from './api';
import { appStore, toast, updateSettings } from './app';
import { createStore } from './store';

// Asked once, the first time a DRM-protected app is opened in Brave: Brave keeps Google's Widevine component off until
// the user allows it, and its own question is hidden behind the full-screen app window.
export const widevineStore = createStore<{ done: (() => void) | null }>({ done: null });

const NO_DRM = ['youtube', 'muse-asia', 'ani-one', 'twitch', 'nebula', 'spotify'];

export async function ensureWidevine(appId: string) {
  const s = appStore.get().settings;
  if (NO_DRM.includes(appId) || s.widevineAsked || (s.browser !== 'auto' && s.browser !== 'brave')) return;
  const b = await api.brave.status().catch(() => null);
  if (!b?.installed || b.widevine) return;
  await new Promise<void>((done) => widevineStore.set({ done }));
}

export async function answerWidevine(allow: boolean) {
  const { done } = widevineStore.get();
  widevineStore.set({ done: null });
  if (allow) await allowWidevine();
  await updateSettings({ widevineAsked: true });
  done?.();
}

export async function allowWidevine() {
  const r = await api.brave.enableWidevine();
  if (r.ok) toast('Protected video is allowed in Brave. The first start may take a moment while Brave downloads Widevine.', 'ok', 6000);
  else toast(r.error || 'Could not change the Brave settings', 'error');
  return r.ok;
}
