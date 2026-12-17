<div align="center">

<img src="docs/assets/banner.png" alt="MY SMART TV: Your PC. Your TV. Your sofa." width="100%" />

<br />

# MY SMART TV

**Turn a Windows 10/11 PC into a Smart TV box, controlled from the sofa.**
Connect the PC to your television over HDMI, pick that input, and MY SMART TV opens full screen with Live TV (IPTV and guide), movies and series, sports, YouTube, streaming-app shortcuts, music and your own media. Use a keyboard, air mouse, game controller or a phone remote such as Unified Remote.

<br />

[![Download for Windows](https://img.shields.io/badge/Download-Windows_installer-0078d4?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/YutFi/My-Smart-TV/releases/latest)
[![Version](https://img.shields.io/badge/Version-1.9.1-8b5cf6?style=for-the-badge)](https://github.com/YutFi/My-Smart-TV/releases)
[![Platform](https://img.shields.io/badge/Windows-10_and_11-0078d4?style=for-the-badge&logo=windows11&logoColor=white)](#install)

![Electron](https://img.shields.io/badge/Electron_45-47848f?style=flat-square&logo=electron&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232a?style=flat-square&logo=react&logoColor=61dafb)
![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_3-06b6d4?style=flat-square&logo=tailwindcss&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646cff?style=flat-square&logo=vite&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003b57?style=flat-square&logo=sqlite&logoColor=white)

[Features](#features) · [How it works](#how-it-works) · [Install](#install) · [Remote control](#remote-control) · [Bring your own setup](#bring-your-own-setup) · [Build from source](#build-from-source) · [Known limits](#known-limits)

<sub>Windows SmartScreen may warn because the installer is not code-signed. Choose <b>More info</b>, then <b>Run anyway</b>.</sub>

</div>

<br />

## Screenshots

<p align="center">
  <img src="docs/assets/screenshot-home.png" alt="MY SMART TV home screen with Live TV, movies and apps tiles" width="100%" />
</p>

## Features

| | |
| --- | --- |
| 📺 **Live TV** | Bring your own M3U/M3U8 playlist (URL, file, USB or network) and an optional XMLTV guide. Channel up and down, number-key jumps, favorites, and catch-up for channels whose playlist advertises `catchup`. |
| 🎬 **Movies and series** | Details, trending and recommendations from TMDB with a free API key, plus your own local library. |
| 🔎 **Anime and universal search** | One search box for anime, movies and series. Matches are grouped by title and show where to look for each one. |
| ⚽ **Sports** | Live scores and fixtures from ESPN's public scoreboard feed and BBC Sport RSS, plus news and official broadcaster links. |
| ▶️ **YouTube and streaming apps** | Netflix, YouTube, Disney+, Prime Video and more open in a fullscreen Brave window (or Edge or Chrome) with their own persistent profile. You sign in with your own accounts. |
| 🎵 **Music and your media** | A music page, a media library scanner, SMB/UNC shares and mapped drives in **My Media**, and optional Spotify with Spicetify. |
| 🎮 **Built for the sofa** | A spatial-navigation engine, an on-screen keyboard, controller and air-mouse support, and an on-screen Back button on every screen. |
| 👪 **Profiles and PIN** | Per-person profiles, with search turned off for Kids profiles. PINs are stored as salted scrypt hashes. |
| 🧙 **First-run wizard** | TV display, picture size and overscan, audio output, remote test, internet, IPTV playlist, streaming apps, then profile. |

### Anime and universal search

The **Anime** tab searches from one box (remote, controller, air mouse or keyboard) and labels each result honestly.

| Shown as | Meaning |
| --- | --- |
| **Title page listed by AniList** / **Listed by TMDB** | That information service lists the title on that website. Regional availability and subscriptions still apply. |
| **Video found by YouTube** | A video found on Muse Asia or Ani-One Asia (needs your optional YouTube API key). |
| **Search this website** / **Open the website** | The website's own search or home page. Availability is **not** confirmed. |

- Anime information, trending, popular and recommendations come from **AniList**. It needs no key, and what you type is sent to anilist.co. Movie and TV details need a free **TMDB** key.
- **Settings → Streaming sources** lets you switch websites on or off, relabel them, test the connection, add your own https websites (with an optional `{q}` search address) and reset the defaults. Your changes survive updates.
- Websites open in the streaming browser (Brave first).
- Nothing is scraped, downloaded or unlocked. Only add websites you are allowed to use.

## How it works

```mermaid
flowchart LR
  A["Remote, keyboard,<br/>controller or air mouse"] --> B["React UI<br/>spatial navigation"]
  B <-- "IPC" --> C["Electron main process"]
  C --> D[("SQLite<br/>profiles, settings, library")]
  C --> E["IPTV: M3U and XMLTV"]
  C --> F["TMDB, AniList,<br/>ESPN and BBC Sport"]
  C --> G["Launcher<br/>Brave, VLC, streaming apps"]
```

1. The React interface runs full screen and moves focus with the spatial-navigation engine in `src/lib/nav.ts`.
2. It talks to the Electron main process over IPC.
3. The main process keeps your data in a local SQLite database, loads playlists and guides, fetches metadata and scores, and launches streaming apps in their own browser window.

Data lives in `%APPDATA%\MY SMART TV` (SQLite database and logs). API keys are encrypted with Windows DPAPI.

## Install

1. Download `MY-SMART-TV-Setup-<version>.exe` from the [latest release](https://github.com/YutFi/My-Smart-TV/releases/latest) and run it. It installs per user and adds Desktop and Start-menu shortcuts. If the **Brave** browser is missing, setup also downloads it from Brave and installs it (needs internet, and Windows may ask for permission). If that step fails the app still installs, and **Settings → Network** offers it again.
2. The **first-run wizard** walks you through the setup.
3. In **Settings → General**, turn on **Start with Windows (TV mode)** to launch full screen at every sign-in. You can turn it off any time.
4. Power menu (⏻ top-right): *Exit TV mode* returns to the desktop and *Quit* closes the app.

## Remote control

| Input | Action |
| --- | --- |
| Arrow keys / D-pad / left stick | Move focus |
| Enter / A | Select |
| Esc / Backspace / BrowserBack / B | Back |
| Space, Media Play/Pause | Play or pause |
| PageUp / PageDown, Media Next/Prev | Channel up or down (live) |
| Number keys | Jump to a channel number |
| ← → in player | Seek ±10 s, media FF/Rewind ±30 s |
| F (on a channel or station) | Toggle favorite |
| Menu / Tab | Context action |
| Home, **Ctrl+Alt+H** | Return to MY SMART TV from a streaming app |

**Movement sensitivity.** **Settings → Remote & Controller** sets how fast the highlight travels while a direction is held, how far a controller stick must be pushed, and how readily the highlight follows an air mouse or touchpad.

**Touchpad, air mouse or phone remote with no Esc key.** Every screen has an on-screen **◀ Back** button (top-left), and right-click is Back. While a streaming app or VLC is on screen, a small **⌂ MY SMART TV** button shows in the top-left corner for 5 seconds, then hides so it does not cover the picture. Push the pointer into the top-left corner to bring it back, then click it to return.

**Unified Remote.** Use *Basic Input* (arrows, Enter, Esc), *Media* (play/pause, seek), *Keyboard* and the touchpad (air mouse, where hovering focuses items). Add a custom button that sends Ctrl+Alt+H to jump back from Netflix and similar apps.

## Bring your own setup

| Feature | What you need |
| --- | --- |
| **Live TV** | An M3U/M3U8 playlist you are entitled to use, and an optional XMLTV guide URL. The *Public channel lists* button offers community iptv-org lists of publicly available channels. Nothing is bundled. |
| **Movies and series** | A free TMDB API key (Settings → Network). Without it, the Movies and Series tabs show setup prompts plus your local library. |
| **YouTube search and trending** | An optional YouTube Data API key. Otherwise search opens YouTube's own page. |
| **Netflix, YouTube, Disney+, Prime Video and others** | Your own accounts. Allow **Widevine** in Brave when asked, otherwise protected video will not play. DRM, regional limits and subscriptions are never bypassed. |
| **Spotify with Spicetify** (optional) | Settings → Spotify. Once installed it stays: Spotify's self-update is blocked (switchable), and if the customisation is ever lost the app puts it back while Spotify is closed. |
| **Official free services** | Muse Asia and Ani-One Asia (anime on YouTube), tonton, RTMKlik and Plex Free TV are built-in tiles. They open in the streaming browser. Some content is limited by country or needs a sign-in. |
| **VLC** (optional) | An external engine (Settings → Player) for formats Chromium cannot play, such as AVI and some MKV codecs. |

## Build from source

Requires Node.js 22 or later.

```powershell
npm install
npm run start      # build and launch in development
npm run dist       # build the NSIS installer into release\ (no upload)
npm run release    # build and upload the installer, latest.yml and blockmap to a GitHub draft release (needs GH_TOKEN)
npm test           # tests, run with Node's test runner inside Electron's Node.js
node scripts/smoke.mjs release/win-unpacked   # test the packaged app as a new user (needs internet, uses Brave)
```

### Publishing a release

Installed copies update from the newest **published** GitHub release, so each release needs these steps:

1. Bump `version` in `package.json` and merge the change to `main`. Check out that commit.
2. Set `GH_TOKEN` to a GitHub token with `repo` access, then run `npm run release`. This uploads `MY-SMART-TV-Setup-<version>.exe`, its `.blockmap` and `latest.yml` to a **draft** release.
3. On GitHub, open the draft, check the notes, and click **Publish release**. Installed apps find it at their next check, within a few hours or at the next start.

## Project structure

```text
electron/
├── main.ts, ipc.ts, preload.ts   # Main process, IPC and the bridge to the UI
├── db.ts                         # SQLite through node:sqlite
├── search/                       # AniList, other providers, streaming sources
├── services/                     # IPTV, M3U, XMLTV, TMDB, sports, launcher, library, Brave, Spicetify, security ...
└── ps/                           # PowerShell helpers
src/
├── pages/                        # Home, Live TV, Anime search, Sports, YouTube, Music, My Media, Apps, Settings ...
├── components/                   # Shell, player (PlayerHost), on-screen keyboard, profiles, screensaver ...
└── lib/                          # nav.ts (spatial navigation), store, search, subtitles, sounds ...
shared/                         # Types and URLs shared by both sides
scripts/                        # Build, test, icon and smoke-test scripts
tests/                          # Test files for the app and IPTV parsing
build/                          # Icon and installer resources
```

## Known limits

- The built-in player is Chromium. It plays MP4 (H.264/AAC), WebM, HLS, MPEG-TS, MP3, AAC, FLAC and many MKVs. Embedded subtitle tracks in MKV are not read, while external `.srt` and `.vtt` files are (with sync adjust). Use VLC for the rest.
- Refresh rate and resolution are detected and shown, but changed in Windows Display settings.
- UI language: metadata and the navigation bar are translated (English, Malay, Chinese, Tamil). Other screens are English.
- Voice search has no built-in speech engine. Use Windows voice typing (**Win + H**) in the search box.
- Catch-up works only for channels whose playlist advertises `catchup` attributes.
- UPnP/DLNA browsing is not built in. Use SMB/UNC shares or mapped drives in **My Media**.
- Auto-update checks the GitHub releases of this repo at start and every few hours (Settings → Updates, switchable). A new version downloads in the background and installs when you close the app. Versions released before this updater need one manual install of the newest setup file. Updates only find published releases, not drafts. An optional custom update server can be set in Settings → Network.
- Sports feeds are free and unofficial and may change. There is no free in-app feed for badminton or cricket, so those show news and official broadcaster links.
- Streaming-app tiles are stylized wordmarks, not official logos.
- The installer is unsigned.

<div align="center">

<br />

<sub>This product uses the TMDB API but is not endorsed or certified by TMDB.</sub>

<br />

**MY SMART TV** · Your PC, your TV, your sofa.

</div>
