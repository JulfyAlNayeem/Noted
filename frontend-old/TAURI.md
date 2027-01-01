# Tauri setup

`frontend-old` is the Vite web app packaged by Tauri v2. The Expo app in
`frontend` remains a separate project.

## Install the Tauri CLI

From this directory, run:

```powershell
pnpm add -D @tauri-apps/cli@^2
```

Then start the desktop app with `pnpm tauri dev`, or create a desktop build
with `pnpm tauri build`.

## Android

Install the Android prerequisites from the Tauri v2 documentation, including
Android Studio, its SDK and NDK, Java, and the Android Rust targets. Then run
these commands from this directory:

```powershell
pnpm tauri android init
pnpm tauri android dev
```

Build an Android package with `pnpm tauri android build`.

## Backend URL

The Vite development server proxies `/api` to `http://localhost:3001`. For a
deployed web app or an Android build, set `VITE_API_URL` to the reachable
backend URL when building. A packaged webview cannot use the development
server proxy.

## Requirements

- Tauri v2: https://v2.tauri.app/start/prerequisites/
- Vite integration: https://v2.tauri.app/start/frontend/vite/
- Android distribution: https://v2.tauri.app/distribute/google-play/

