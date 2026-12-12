# Notch 
> **Aesthetic MacBook-Style Dynamic Island Teleprompter for Windows**

**Notch** is a desktop teleprompter for Windows engineered to dock directly at the top-center bezel of your screen right under your webcam. It lets you deliver speeches, YouTube videos, webinars, and executive presentations with complete confidence while maintaining eye contact with your camera.

---

## Download

[![Download for Windows](https://img.shields.io/github/v/release/challacharitho-wq/Notchpeel?label=Download%20for%20Windows&style=for-the-badge&color=111111&logo=windows)](https://github.com/challacharitho-wq/Notchpeel/releases/latest)

1. Go to the [Latest Release](https://github.com/challacharitho-wq/Notchpeel/releases/latest).
2. Download **`Notch Setup 1.0.0.exe`** (Windows 10/11, 64-bit).
3. Run the installer. *(If Windows SmartScreen appears because the installer is unsigned, click **More info → Run anyway**.)*

---

## Features

### 1. The Dynamic Notch Overlay
- **Docked at Top-Center**: Sits right below your physical webcam lens so your audience perceives direct eye contact.
- **Dynamic Island State Transitions**: Collapses into an unobtrusive pill when idle, and expands with smooth spring animations when teleprompting begins.
- **Glassmorphic Aesthetics**: Modern dark blur glass, soft drop shadow, custom corner radius, and flat top flush against the display bezel.
- **Content Protection**: One-click toggle that excludes the teleprompter window from screen captures, Zoom, OBS Studio, and Microsoft Teams sharing.
- **Click-Through Mode**: Pass mouse clicks directly through the prompter to underlying apps.
- **Reposition & Snap**: Drag anywhere on screen, with a one-click "Snap to Top Center" reset.
- **Multi-Monitor Support**: Switch docking to any connected display with automatic resolution scaling.

### 2.  60FPS Teleprompter Engine
- **Pixel-Perfect Auto-Scroll**: Driven by sub-pixel `requestAnimationFrame` at 60fps for zero flicker and stutter-free pacing.
- **Spotlight Line Focus**: Current line highlighted with subtle glow; past lines dimmed and upcoming lines softened.
- **3-2-1 Visual Countdown**: Pulse countdown before scrolling begins to ensure composure.
- **Voice-Following Mode**: Speech recognition matches spoken words against your script to dynamically advance the teleprompter.
- **Mirror / Flip Mode**: Horizontal and vertical flip support for physical beam-splitter prompter glass.
- **Live Metrics**: Elapsed timer, estimated time remaining, words-per-minute (WPM), and progress bar.
- **Cue Markers**: Beautiful color-coded pill badges for presentation cues:
  - `[LOOK AT CAMERA]` (Emerald)
  - `[PAUSE 2s]` (Amber)
  - `[SLIDE 2: Title]` (Cyan)
  - `[SMILE]` (Pink)
  - `[EMPHASIZE]` (Violet)

### 3. AI Speechwriter & Presentation Coach
- **Multi-Provider Support**: Google Gemini (1.5 Flash), OpenAI (GPT-4o), and Anthropic Claude (3.5 Haiku).
- **Windows SafeStorage Encryption**: API keys encrypted via native OS credential APIs (`safeStorage`).
- **File to Spoken Script Generator**: Ingest PPTX (extracts slides and speaker notes), PDF, DOCX, Markdown, or TXT and transform them into spoken-style scripts with customizable tone, duration, audience, and slide markers.
- **Interactive AI Assistant**: Built-in chat to shorten, expand, boost energy, simplify, or fix cadence with one-click script insertion.

### 4.  Settings Studio & Script Library
- **Live Interactive Preview**: Real-time preview card reflects size, fonts, dimming, and colors instantly.
- **Font & Size Customization**: Inter, Poppins, Roboto Mono, OpenDyslexic, and System UI fonts with line height and letter spacing sliders.
- **Presets**: Small, Medium, Large, and Custom notch sizes.
- **Script Library**: Save, tag, edit, rename, and organize multiple scripts with word and time estimates.

---

## Global Shortcuts

| Action | Hotkey | Description |
| :--- | :--- | :--- |
| **Panic / Instant Hide** | `Esc` | Immediately closes and hides the Notch window |
| **Play / Pause** | `Space` / `Ctrl+P` | Toggles teleprompter scrolling |
| **Show / Hide Notch** | `Ctrl+H` | Toggles overlay visibility |
| **Open Settings Studio** | `Ctrl+Shift+S` | Opens configuration center and script studio |
| **Scroll Up / Down** | `↑` / `↓` | Manually step back or forward one line |
| **Speed Up / Down** | `Ctrl+Shift+↑` / `Ctrl+Shift+↓` | Increase or decrease scrolling velocity |
| **Dim Up / Down** | `Alt+=` / `Alt+-` | Adjust glass opacity / transparency |
| **Quit Application** | `Ctrl+Shift+Q` | Fully quits Notch and cleans up tray process |

---

## Tech Stack

- **Electron 33+**: Desktop windowing, multi-monitor display metrics, global hotkeys, Windows tray, safe storage, and native file dialogue.
- **React 18 + TypeScript**: Strict type safety and reactive UI state.
- **Tailwind CSS**: Modern design system and glassmorphic aesthetic tokens.
- **Framer Motion**: Smooth spring layout transitions between collapsed pill and expanded notch.
- **JSZip & Mammoth**: Clean extraction of PPTX slide text, speaker notes, and DOCX documents.
- **Vite & Esbuild**: High-speed compilation and bundling.
- **Electron Builder**: Production packaging for Windows NSIS installer (`.exe`).

---

## Project Structure

```
Notchpeel/
├── electron/
│   ├── main.ts         # App lifecycle, window manager, tray, shortcuts, safeStorage, IPC
│   └── preload.ts      # ContextBridge exposing secure APIs to renderer
├── src/
│   ├── components/
│   │   ├── NotchOverlay.tsx    # Aesthetic notch prompter, 60fps scroller, voice tracker
│   │   └── SettingsStudio.tsx  # Settings studio, script library, AI coach, live preview
│   ├── types/
│   │   ├── index.ts            # TypeScript interfaces (AppSettings, ScriptItem, etc.)
│   │   └── electron.d.ts       # Global window.electronAPI declarations
│   ├── utils/
│   │   └── textParser.ts       # Cue marker regex, WPM duration calculator, line chunker
│   ├── App.tsx                 # Hash-based router (#overlay vs #settings)
│   ├── main.tsx                # React root mount
│   └── index.css               # Tailwind directives, animations & glass styles
├── tests/
│   └── verify-all.mjs          # Complete 6-phase test suite
├── package.json
├── vite.config.ts
├── tailwind.config.js
└── README.md
```

---

##  How to Run & Develop

### Prerequisites
- Node.js v20+ (tested on Node 20 & 26)
- npm v10+

### 1. Install Dependencies
```bash
npm install
```

### 2. Run in Development Mode
```bash
npm run dev
```
*Spawns the Vite development server and launches the transparent Notch overlay docked at your top bezel.*

### 3. Run Test Suite
```bash
node tests/verify-all.mjs
```

---

## How to Build Windows Installer (.exe)

To generate the standalone Windows installer:
```bash
npm run build
```

This will:
1. Build the React renderer with Vite (`dist/`)
2. Bundle the Electron main & preload scripts with esbuild (`dist-electron/`)
3. Run `electron-builder` to produce the Windows installer (`release/Notch Setup 1.0.0.exe`)

---

##  Presenter Tips

1. **Camera Alignment**: Align the Notch's top cutout directly under your physical webcam lens.
2. **Speed Calibration**: Set your reading pace to **130–150 WPM** for natural spoken delivery.
3. **Screen Sharing**: Keep **Content Protection** enabled so your audience or meeting participants see your presentation slides without ever seeing the teleprompter overlay!
4. **Panic Dismissal**: If you need to quickly clear your screen during an unexpected screen-share, press `Esc` for instant zero-latency dismissal.
