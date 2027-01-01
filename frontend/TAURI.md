# Tauri setup

This Vite/React app is packaged by Tauri v2. The native shell lives in
`src-tauri/`.

## Desktop

The Tauri CLI is installed as a development dependency. Start the desktop app
with `pnpm tauri dev`, or create a desktop build with `pnpm tauri build`.

## Android builds in GitHub Actions

The workflow at `.github/workflows/android.yml` prepares the Android SDK, NDK,
Java, and Rust target on a GitHub-hosted Ubuntu runner. It initializes Android
only when `src-tauri/gen/android` is absent, then uploads a debug APK artifact.
If you later customize the generated Android project, commit it so CI can
reuse it. Debug APKs are for testing; Play Store builds need a release signing
key.

Before running the workflow, add a repository Actions variable named
`VITE_API_URL` containing the deployed API base URL (for example,
`https://api.example.com/api`). The local `.env` points to localhost, which
cannot be reached from an installed Android app.

For a Play Store AAB, configure Android release signing as described in the
[Tauri Android signing guide](https://v2.tauri.app/distribute/sign/android/),
then build with:

```powershell
pnpm tauri android build --aab
```

## Backend URL

The Vite development server proxies `/api` to `http://localhost:3001`. For a
deployed web app or an Android build, set `VITE_API_URL` to the reachable
backend URL when building. A packaged webview cannot use the development
server proxy.

## Requirements

- Tauri v2: https://v2.tauri.app/start/prerequisites/
- Vite integration: https://v2.tauri.app/start/frontend/vite/
- Android distribution: https://v2.tauri.app/distribute/google-play/

