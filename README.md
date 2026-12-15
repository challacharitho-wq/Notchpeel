# Notchpeel

Windows desktop teleprompter anchored to the top center of the screen so presenters can read scripts near the webcam without losing eye contact.

Release installer: https://github.com/challacharitho-wq/Notchpeel/releases/tag/v1.0.0

## Problem it solves

Standard teleprompter windows sit below the top bezel or overlap slides, forcing your eyes away from the camera lens on video calls and recordings. Browser-based prompters also struggle with staying above fullscreen apps and importing formatted presenter scripts locally.

## How it works

Electron runs the main process (`electron/`) to manage a frameless, always-on-top window positioned at the top edge of the primary display, keeping text right beneath the webcam. The renderer is a React + Vite app (`src/`) styled with Tailwind CSS and Framer Motion. Script text is parsed client-side by `src/utils/textParser.ts`, which splits lines, calculates script metrics, and detects inline cues such as `[LOOK AT CAMERA]`, `[PAUSE 3s]`, and `[SLIDE 2: ...]`. File imports run offline in-process using `pdfjs-dist` for PDFs and `mammoth`/`jszip` for DOCX documents.

```mermaid
flowchart LR
  File["PDF / DOCX / Text"] --> Parser["src/utils/textParser.ts"]
  Parser --> Renderer["React + Vite Renderer"]
  Renderer --> Overlay["Electron Always-on-Top Window"]
```

## Stack

- Electron 33: needed for a frameless, always-on-top Windows overlay that sits above other apps.
- React 18 + TypeScript + Vite: fast HMR for the renderer UI and type safety across IPC boundaries.
- Tailwind CSS + Framer Motion: predictable scroll and overlay transitions without a heavy component library.
- `pdfjs-dist`, `mammoth`, `jszip`: local document extraction so scripts never leave the machine.
- `esbuild` (`build-electron.mjs`) + `electron-builder`: bundles the main process and packages the Windows installer in `.github/workflows/`.

## Run it locally

Prerequisites: Node.js 20+, npm. Windows is required for testing native window placement and installer builds.

```bash
npm ci
npm run dev
```

Type-check and build:

```bash
npm run lint
npm run build:renderer
npm run build:electron
npm run build
```

Environment variables: none required.

## Screenshot

Capture the overlay running above a video call or slide deck and save it as `docs/notchpeel-overlay.png`.

## Status and known limitations

- Active desktop app with a GitHub Actions workflow (`Release Windows Installer`) that builds on `v*` tags.
- `tests/verify-all.mjs` verifies text parsing and cue markers, but it is not wired into an `npm test` script or run on every pull request.
- Built and tested for Windows only; macOS/Linux window positioning has not been verified.

## What I would build next

- Add an `npm test` script and a PR workflow in `.github/workflows/` running `npm run lint` and `tests/verify-all.mjs`.
- Add global hotkeys for play, pause, and scroll speed so presenters never need to click into the overlay.
- Package a portable binary alongside the installer for users without admin rights.

