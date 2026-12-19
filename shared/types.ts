// Types and constants shared by the Electron main process and the React renderer.

export interface Settings {
  // general
  language: string;
  theme: 'cinematic' | 'midnight' | 'oled' | 'ocean' | 'sunset' | 'emerald' | 'rose';
  homeRows: string[]; // ordered ids of rows shown on Home
  hiddenTabs: string[]; // top-bar sections the user turned off (Settings → Customize); Home and Settings cannot be hidden
  startupFullscreen: boolean;
  autoStart: boolean;
  resumeLastRoute: boolean;
  resumeLastChannel: boolean;
  setupDone: boolean;
  lastProfileId: number | null;
  askProfileOnStart: boolean;
  // display
  displayId: number | null; // null = primary / auto
  uiScale: number; // 0.8 .. 1.4
  overscan: number; // percent margin 0..10
  // remote & controller
  moveSpeed: number; // 1..5, how fast the highlight travels while Up or Down is held (Left/Right are always one tile per press)
  stickSensitivity: number; // 1..5, how far a controller stick must be pushed (5 = lightest touch)
  pointerSensitivity: 'high' | 'medium' | 'low' | 'off'; // air mouse / touchpad highlight
  // audio
  audioDeviceId: string; // '' = system default
  volume: number; // 0..1
  // live tv
  epgUrls: string[];
  playlistRefreshHours: number;
  // player
  videoEngine: 'html5' | 'vlc';
  hwAccel: boolean;
  subtitleSize: number; // 1 = normal
  subtitleColor: string;
  subtitleBg: boolean;
  subtitleLang: string;
  audioLang: string;
  autoplayNext: boolean;
  resumeMusic: boolean; // the Home mini-player continues the last song when the app starts
  // network / apis
  tmdbKey: string; // stored encrypted at rest, returned masked to the renderer
  youtubeKey: string;
  browser: 'auto' | 'brave' | 'edge' | 'chrome' | 'default';
  appsInBrowser: boolean; // streaming apps open in the browser even when a Windows app is installed (Spotify excepted)
  widevineAsked: boolean; // the Brave DRM question was already shown once
  spotifyBlockUpdates: boolean; // keep Spicetify installed by stopping Spotify's self-update
  // smart
  screensaverMinutes: number; // 0 = off
  screensaverStyle: 'auto' | 'aurora' | 'stars' | 'bokeh' | 'waves' | 'grid' | 'artwork';
  gamingMode: boolean;
  autoUpdates: boolean; // check GitHub releases at start and every few hours; install on next quit
  updateServer: string; // optional https:// feed that replaces GitHub releases (Settings → Network)
  uiSounds: boolean;
  uiSoundVolume: number;
  launchSplash: boolean;
  autoAddApps: boolean;
  nativeApps: Record<string, string>; // built-in tile id -> installed Windows app id
  dismissedApps: string[];
  hiddenApps: string[]; // built-in tiles the user removed from Apps/Home
  bootSplash: boolean;
  nebulaMode: 'desktop' | 'web';
  animatedBackground: boolean;
  wallpaper: 'default' | 'aurora' | 'stars' | 'bokeh' | 'waves' | 'grid' | 'gradient' | 'image' | 'video';
  wallpaperFile: string; // copied into the app's own wallpapers folder
  wallpaperDim: number; // 0..0.85 darkening over the wallpaper
  soundTheme: 'soft' | 'glass' | 'retro';
  sleepAction: 'stop' | 'sleep-pc';
  // parental
  parentalEnabled: boolean;
  // session
  lastRoute: string;
  lastChannelId: number | null;
  // misc
  region: string; // ISO country for TMDB / radio
  sportsFavorites: string[];
  logo: string;
}

export const DEFAULT_SETTINGS: Settings = {
  language: 'en',
  theme: 'cinematic',
  homeRows: ['continue', 'live', 'trending', 'series', 'sports', 'apps', 'youtube', 'music', 'media', 'favorites', 'watchlist', 'recent', 'recommended'],
  hiddenTabs: [],
  startupFullscreen: true,
  autoStart: false,
  resumeLastRoute: true,
  resumeLastChannel: false,
  setupDone: false,
  lastProfileId: null,
  askProfileOnStart: true,
  displayId: null,
  uiScale: 1,
  overscan: 2,
  moveSpeed: 3,
  stickSensitivity: 3,
  pointerSensitivity: 'high',
  audioDeviceId: '',
  volume: 1,
  epgUrls: [],
  playlistRefreshHours: 12,
  videoEngine: 'html5',
  hwAccel: true,
  subtitleSize: 1,
  subtitleColor: '#ffffff',
  subtitleBg: true,
  subtitleLang: 'en',
  audioLang: 'en',
  autoplayNext: true,
  resumeMusic: true,
  tmdbKey: '',
  youtubeKey: '',
  browser: 'auto',
  appsInBrowser: true,
  widevineAsked: false,
  spotifyBlockUpdates: true,
  screensaverMinutes: 5,
  screensaverStyle: 'auto',
  gamingMode: true,
  autoUpdates: true,
  updateServer: '',
  uiSounds: true,
  uiSoundVolume: 0.6,
  launchSplash: true,
  autoAddApps: true,
  nativeApps: {},
  dismissedApps: [],
  hiddenApps: [],
  bootSplash: true,
  nebulaMode: 'desktop',
  animatedBackground: true,
  wallpaper: 'default',
  wallpaperFile: '',
  wallpaperDim: 0.25,
  soundTheme: 'soft',
  sleepAction: 'stop',
  parentalEnabled: false,
  lastRoute: 'home',
  lastChannelId: null,
  region: 'MY',
  sportsFavorites: [],
  logo: '',
};

export interface Profile {
  id: number;
  name: string;
  avatar: string; // emoji
  color: string;
  hasPin: boolean;
  kids: boolean;
  maxRating: string; // 'all' | 'G' | 'PG' | 'PG-13' | 'R'
  blockedCategories: string[];
}

export interface Playlist {
  id: number;
  name: string;
  source: string; // URL or local file path
  kind: 'url' | 'file';
  epgUrl: string;
  autoUpdate: boolean;
  updatedAt: number;
  channelCount: number;
  error: string;
}

export interface Channel {
  id: number;
  playlistId: number;
  num: number;
  name: string;
  logo: string;
  group: string;
  category: string;
  url: string;
  tvgId: string;
  country: string;
  catchup: string; // '' | 'default' | 'append' | 'shift' | 'flussonic' ...
  catchupSource: string;
  catchupDays: number;
  broken: boolean;
  ua: string;
  referrer: string;
}

export interface Programme {
  channel: string; // tvg id
  start: number; // ms
  stop: number;
  title: string;
  desc: string;
}

export interface ListItem {
  kind: string; // channel | movie | tv | media | team | app | youtube | station
  ref: string;
  title: string;
  image: string;
  sub?: string;
  data?: any;
}

export interface HistoryItem extends ListItem {
  position: number; // seconds
  duration: number;
  updatedAt: number;
}

export interface LibraryFolder {
  id: number;
  path: string;
  kind: 'movies' | 'shows' | 'music' | 'videos';
  itemCount: number;
}

export interface MediaItem {
  id: number;
  folderId: number;
  path: string;
  title: string;
  kind: 'movie' | 'episode' | 'music' | 'video';
  year: number;
  show: string;
  season: number;
  episode: number;
  poster: string;
  backdrop: string;
  overview: string;
  tmdbId: number;
  size: number;
  subs: string[];
}

export interface DisplayInfo {
  id: number;
  label: string;
  width: number;
  height: number;
  scaleFactor: number;
  refreshRate: number;
  primary: boolean;
  internal: boolean;
  isTarget: boolean;
  colorDepth: number;
  hdr: boolean;
}

export const CATEGORIES = [
  'Malaysia TV', 'Singapore TV', 'International', 'News', 'Sports', 'Movies', 'Entertainment',
  'Documentary', 'Kids', 'Music', 'Lifestyle', 'Religious', 'Educational',
] as const;

export interface StreamingApp {
  id: string;
  name: string;
  url: string;
  color: string; // gradient from
  color2: string;
  text: string; // wordmark
  protocol?: string; // optional Windows protocol handler
  exe?: string[]; // installed desktop client locations (launched natively when found)
  gaming?: boolean; // run gaming mode while it is open
  fullscreen?: boolean; // stretch/centre its window full screen after launch
  tv?: boolean; // supports TV UI
  note?: string;
}

export const STREAMING_APPS: StreamingApp[] = [
  { id: 'nebula', name: 'Nebula Cloud Gaming', url: 'https://nebula.my/', color: '#7c3aed', color2: '#0e7490', text: 'NEBULA', gaming: true, fullscreen: true, exe: ['C:\\Program Files\\Nebula Technologies\\Nebula Client\\bin\\Nebula.exe', 'C:\\Program Files (x86)\\Nebula Technologies\\Nebula Client\\bin\\Nebula.exe'], note: 'Cloud gaming client; opens the website if the desktop client is not installed' },
  { id: 'netflix', name: 'Netflix', url: 'https://www.netflix.com/browse', color: '#e50914', color2: '#7a0309', text: 'NETFLIX' },
  { id: 'youtube', name: 'YouTube', url: 'https://www.youtube.com/', color: '#ff0033', color2: '#8a0019', text: 'YouTube', tv: true },
  { id: 'disney', name: 'Disney+', url: 'https://www.disneyplus.com/', color: '#1a3cff', color2: '#0b1d80', text: 'Disney+' },
  { id: 'prime', name: 'Prime Video', url: 'https://www.primevideo.com/', color: '#00a8e1', color2: '#00506b', text: 'prime video' },
  { id: 'appletv', name: 'Apple TV', url: 'https://tv.apple.com/', color: '#2b2b30', color2: '#050505', text: ' tv' },
  { id: 'max', name: 'Max', url: 'https://www.max.com/', color: '#5a2bd8', color2: '#25116b', text: 'max' },
  { id: 'iqiyi', name: 'iQIYI', url: 'https://www.iq.com/', color: '#00cc36', color2: '#006b1c', text: 'iQIYI' },
  { id: 'viu', name: 'Viu', url: 'https://www.viu.com/', color: '#ffb400', color2: '#8a5d00', text: 'viu' },
  { id: 'wetv', name: 'WeTV', url: 'https://wetv.vip/', color: '#ff6a00', color2: '#8a3900', text: 'WeTV' },
  { id: 'crunchyroll', name: 'Crunchyroll', url: 'https://www.crunchyroll.com/', color: '#f47521', color2: '#7a3a10', text: 'crunchyroll' },
  { id: 'spotify', name: 'Spotify', url: 'https://open.spotify.com/', color: '#1db954', color2: '#0b5a28', text: 'Spotify', protocol: 'spotify:' },
  { id: 'hotstar', name: 'Disney+ Hotstar', url: 'https://www.hotstar.com/', color: '#0f2a8f', color2: '#060f45', text: 'hotstar' },
  { id: 'twitch', name: 'Twitch', url: 'https://www.twitch.tv/', color: '#9146ff', color2: '#47238a', text: 'twitch' },
  { id: 'mytv', name: 'Astro / Sooka', url: 'https://www.sooka.my/', color: '#0066ff', color2: '#00307a', text: 'sooka' },
  // Official free services, run by the rights holder or distributor. Availability can differ by country.
  { id: 'muse-asia', name: 'Muse Asia (anime)', url: 'https://www.youtube.com/@MuseAsia', color: '#2563eb', color2: '#172554', text: 'MUSE ASIA' },
  { id: 'ani-one', name: 'Ani-One Asia (anime)', url: 'https://www.youtube.com/@AniOneAsia', color: '#db2777', color2: '#500724', text: 'Ani-One' },
  { id: 'tonton', name: 'tonton', url: 'https://watch.tonton.com.my/', color: '#e11d48', color2: '#4c0519', text: 'tonton' },
  { id: 'rtmklik', name: 'RTMKlik', url: 'https://rtmklik.rtm.gov.my/', color: '#0891b2', color2: '#083344', text: 'RTMKlik' },
  { id: 'bilibili', name: 'Bilibili TV', url: 'https://www.bilibili.tv/', color: '#00a1d6', color2: '#00384d', text: 'bilibili' },
  { id: 'plex', name: 'Plex Free TV', url: 'https://watch.plex.tv/', color: '#e5a00d', color2: '#422006', text: 'plex' },
];

export const AVATARS = ['😀', '😎', '🦊', '🐼', '🦁', '🐙', '🚀', '🎮', '🎬', '🌈', '👑', '🐯'];
export const AVATAR_COLORS = ['#8b5cf6', '#3b82f6', '#22d3ee', '#ec4899', '#f59e0b', '#10b981', '#ef4444', '#6366f1'];

export const RATING_ORDER = ['G', 'PG', 'PG-13', 'R', 'all'];
