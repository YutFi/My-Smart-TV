# MY SMART TV

**Download the Windows installer:** [latest release](https://github.com/YutFi/My-Smart-TV/releases/latest) (GitHub Releases)

Turn a Windows 10/11 PC into a Smart TV box. Connect it to your television over HDMI, pick that input, and MY SMART TV opens full screen with Live TV (IPTV + guide), movies & series, sports, YouTube, streaming-app shortcuts, music and your own media — all navigable from a sofa with a keyboard, air mouse, game controller or a phone remote such as **Unified Remote**.

## Anime & universal search

The **Anime** tab searches anime, movies and series from one box (remote, controller, air mouse or keyboard), groups matches by title and shows where to look for each one.

| Shown as | Meaning |
|---|---|
| **Title page listed by AniList** / **Listed by TMDB** | That information service lists the title on that website. Regional availability and subscriptions still apply |
| **Video found by YouTube** | A video found on Muse Asia or Ani-One Asia (needs your optional YouTube API key) |
| **Search this website** / **Open the website** | The website's own search or home page. Availability is **not** confirmed |

* Anime information, trending, popular and recommendations come from **AniList** (no key; what you type is sent to anilist.co). Movie and TV details need a free **TMDB** key.
* Settings → **Streaming sources**: switch websites on or off, relabel them, test the connection, add your own https websites (with an optional `{q}` search address) and reset the defaults. Your changes survive updates.
* Websites open in the streaming browser (Brave first). Search is turned off for Kids profiles.
* Nothing is scraped, downloaded or unlocked. Only add websites you are allowed to use.

## Install (end user)

1. Run `MY-SMART-TV-Setup-<version>.exe` (installs per user, adds Desktop + Start-menu shortcuts). If the **Brave** browser is missing, setup also downloads it from Brave and installs it (needs internet; Windows may ask for permission). If that step fails the app still installs, and Settings → Network offers it again.
2. The **first-run wizard** walks through: TV display → picture size/overscan → audio output → remote test → internet → IPTV playlist → streaming apps → profile.
3. Settings → General → **Start with Windows (TV mode)** launches it full screen at every sign-in. Turn it off any time. Power menu (⏻ top-right) → *Exit TV mode* returns to the desktop; *Quit* closes the app.

Windows SmartScreen may warn because the installer is not code-signed; choose *More info → Run anyway*.

## Build from source

Requires Node.js 22+ (portable copy used during development lives in `_tools\`).

```powershell
npm install
npm run start      # build + launch in development
npm run dist       # build the NSIS installer into release\
npm test           # tests (Node's test runner inside Electron's Node.js)
node scripts/smoke.mjs release/win-unpacked   # test the packaged app as a new user (needs internet, uses Brave)
```

Layout: `electron/` (main process: SQLite via `node:sqlite`, IPTV/M3U/XMLTV, TMDB, sports, launcher, library scanner), `src/` (React + TypeScript + Tailwind UI, spatial-navigation engine in `src/lib/nav.ts`, player in `src/components/PlayerHost.tsx`), `shared/` (types).

## Remote control

| Input | Action |
|---|---|
| Arrow keys / D-pad / left stick | move focus |
| Enter / A | select |
| Esc / Backspace / BrowserBack / B | back |
| Space, Media Play/Pause | play / pause |
| PageUp / PageDown, Media Next/Prev | channel up / down (live) |
| Number keys | jump to a channel number |
| ← → in player | seek ±10 s; media FF/Rewind ±30 s |
| F (on a channel/station) | toggle favorite |
| Menu / Tab | context action |
| Home, **Ctrl+Alt+H** | return to MY SMART TV from a streaming app |

**Movement sensitivity:** Settings → Remote & Controller sets how fast the highlight travels while a direction is held, how far a controller stick must be pushed, and how readily the highlight follows an air mouse or touchpad.

**Touchpad / air mouse / phone remote with no Esc key:** every screen has an on-screen **◀ Back** button (top-left), **right-click = Back**, and while a streaming app or VLC is on screen a small **⌂ MY SMART TV** button is available in the top-left corner. It shows for 5 seconds, then hides so it does not cover the picture; push the pointer into the top-left corner to bring it back, then click it to come straight back.

**Unified Remote:** use *Basic Input* (arrows/Enter/Esc), *Media* (play/pause, seek), *Keyboard* and the touchpad (air mouse — hovering focuses items). Add a custom button that sends Ctrl+Alt+H to jump back from Netflix etc.

## What needs your own setup

* **Live TV** – bring an M3U/M3U8 playlist you are entitled to use (URL, file, USB, network). Optional XMLTV guide URL. The *Public channel lists* button offers community iptv-org lists of publicly available channels; nothing is bundled.
* **Movies & series metadata** – free TMDB API key (Settings → Network). Without it the Movies/Series tabs show setup prompts plus your local library.
* **YouTube in-app search/trending** – optional YouTube Data API key; otherwise search opens YouTube's own page.
* **Netflix, YouTube, Disney+, Prime Video, etc.** – open in **Brave** (or Edge/Chrome, Settings → Network) in a fullscreen app window with its own persistent profile; you sign in with your own accounts. In Brave, allow **Widevine** when asked, otherwise protected video will not play. DRM, regional limits and subscriptions are never bypassed.
* **Spotify + Spicetify** (optional, Settings → Spotify) – once installed it stays: Spotify's self-update is blocked (switchable), and if the customisation is ever lost the app puts it back while Spotify is closed.
* **Sports** – live scores/fixtures via ESPN's public scoreboard feed and BBC Sport RSS (free, unofficial, may change). No free feed exists for badminton/cricket in-app, so those show news + official broadcaster links.
* **Official free services** – Muse Asia and Ani-One Asia (anime on YouTube), tonton, RTMKlik and Plex Free TV are built-in tiles. They open in the streaming browser (Brave by default); some content is limited by country or needs a sign-in.
* **VLC** – optional external engine (Settings → Player) for formats Chromium cannot play (AVI, some MKV codecs).

## Known limits (honest list)

* Built-in player = Chromium: MP4/H.264/AAC, WebM, HLS, MPEG-TS, MP3/AAC/FLAC and many MKVs. Embedded subtitle tracks in MKV are not read; external `.srt/.vtt` files are (with sync adjust). Use VLC for the rest.
* Refresh rate and resolution are detected and shown, but changed in Windows Display settings.
* UI language: metadata and navigation bar are translated (English, Malay, Chinese, Tamil); other screens are English.
* Voice search: no built-in speech engine; use Windows voice typing (**Win + H**) in the search box.
* Catch-up works only for channels whose playlist advertises `catchup` attributes.
* UPnP/DLNA browsing is not built in; use SMB/UNC shares or mapped drives in *My Media*.
* Auto-update uses `electron-updater` against an update-server URL you provide (Settings → Network); none is preconfigured.
* Streaming-app tiles are stylized wordmarks, not official logos.
* Installer is unsigned.

Data lives in `%APPDATA%\MY SMART TV` (SQLite database, logs). PINs are stored as salted scrypt hashes; API keys are encrypted with Windows DPAPI.

*This product uses the TMDB API but is not endorsed or certified by TMDB.*
