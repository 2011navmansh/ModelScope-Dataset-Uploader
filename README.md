# ModelScope Dataset Uploader

> **Publish public ModelScope datasets from a fast, focused desktop window.**
>
> Drop files, review a pre-upload plan, pick a license, and watch live speed, progress and ETA — while the upload engine keeps commits safely below ModelScope's rate limit.

[![Version](https://img.shields.io/badge/version-4.12.26-blue.svg)](https://github.com/2011navmansh/ModelScope-Dataset-Uploader/releases)
[![Platform](https://img.shields.io/badge/platform-Windows%2010%2F11%20x64-lightgrey.svg)](https://github.com/2011navmansh/ModelScope-Dataset-Uploader/releases)
[![Stack](https://img.shields.io/badge/stack-Tauri%202%20%C2%B7%20Rust%20%C2%B7%20React%2018-0a3a6b.svg)](#architecture)
[![License](https://img.shields.io/badge/credit-Navmansh%20sen-green.svg)](#credits)

## Screenshots

Every screen is available in **dark** and **light** themes. Dashboard, datasets, transfer logs, bandwidth, settings and live-transfer captures were refreshed from the maximized v4.12.26 window while a transfer was in progress; the sign-in, setup, success, drag and update-banner images show the same UI from an earlier session.

### Sign in

| Dark | Light |
| --- | --- |
| ![Login screen in dark mode](docs/screenshots/01-login-dark.png) | ![Login screen in light mode](docs/screenshots/02-login-light.png) |

### Dashboard

| Dark | Light |
| --- | --- |
| ![Dashboard in dark mode](docs/screenshots/03-dashboard-dark.png) | ![Dashboard in light mode](docs/screenshots/04-dashboard-light.png) |

### Create & upload dialog (pre-upload scan)

| Dark | Light |
| --- | --- |
| ![Upload plan dialog in dark mode](docs/screenshots/05-setup-dark.png) | ![Upload plan dialog in light mode](docs/screenshots/06-setup-light.png) |

### Datasets

| Dark | Light |
| --- | --- |
| ![Datasets list in dark mode](docs/screenshots/07-datasets-dark.png) | ![Datasets list in light mode](docs/screenshots/08-datasets-light.png) |

### Other screens

| Transfer logs | Bandwidth |
| --- | --- |
| ![Transfer logs](docs/screenshots/09-transfer-logs-dark.png) | ![Bandwidth control](docs/screenshots/10-bandwidth-dark.png) |

| Account & settings (dark) | Account & settings (light) |
| --- | --- |
| ![Settings in dark mode](docs/screenshots/11-settings-dark.png) | ![Settings in light mode](docs/screenshots/12-settings-light.png) |

### Moments

| Success | Drag & drop |
| --- | --- |
| ![Upload complete overlay](docs/screenshots/13-success-dark.png) | ![Drag and drop overlay](docs/screenshots/14-drag-dark.png) |

| Live transfer | Uploads activity |
| --- | --- |
| ![Live transfer card](docs/screenshots/15-live-transfer-dark.png) | ![Uploads activity table](docs/screenshots/16-uploads-activity-dark.png) |

![Update available banner](docs/screenshots/17-update-banner-dark.png)

**Full-size captures:** [Sign in (dark)](docs/screenshots/01-login-dark.png) · [Sign in (light)](docs/screenshots/02-login-light.png) · [Dashboard (dark)](docs/screenshots/03-dashboard-dark.png) · [Dashboard (light)](docs/screenshots/04-dashboard-light.png) · [Pre-upload scan (dark)](docs/screenshots/05-setup-dark.png) · [Pre-upload scan (light)](docs/screenshots/06-setup-light.png) · [Datasets (dark)](docs/screenshots/07-datasets-dark.png) · [Datasets (light)](docs/screenshots/08-datasets-light.png) · [Transfer logs](docs/screenshots/09-transfer-logs-dark.png) · [Bandwidth](docs/screenshots/10-bandwidth-dark.png) · [Settings (dark)](docs/screenshots/11-settings-dark.png) · [Settings (light)](docs/screenshots/12-settings-light.png) · [Success](docs/screenshots/13-success-dark.png) · [Drag & drop](docs/screenshots/14-drag-dark.png) · [Live transfer](docs/screenshots/15-live-transfer-dark.png) · [Uploads activity](docs/screenshots/16-uploads-activity-dark.png) · [Update banner](docs/screenshots/17-update-banner-dark.png)

---

| | |
| --- | --- |
| **Application** | ModelScope Dataset Uploader |
| **Version** | 4.12.26 |
| **Platform** | Windows 10 / 11 (x64), plus a web UI via Vite |
| **Built with** | Tauri 2 · Rust · React 18 · TypeScript · Tailwind CSS · Framer Motion · Zustand |
| **Site** | `https://www.modelscope.ai` |
| **Developer / Credit** | **Navmansh sen** |

---

## Features

### Authentication
- Token sign-in with a real connection test: `GET /openapi/v1/users/me` with `Authorization: Bearer <token>`.
- Token is stored in the Tauri app-data directory and restored on launch; privacy mode hides it in the UI.
- Use a **Write-permission SDK token**. Read-only tokens cannot upload, and admin/fine-grained tokens may lack repository write scope. Get one at `{site}/my/settings/token`.

### Window and tray
- The app opens maximized on every launch and reopens maximized from the system tray.
- The close button hides it to the tray by default so transfers keep running; change this in Settings → Privacy & preferences.

### Appearance
- Light and dark themes, plus a **Theme color** setting in Account & settings. Pick one of eight presets (default blue included) or any custom hex color; buttons, highlights, charts and badges recolor instantly and the choice is stored locally.

### Live dashboard
- The **Disk usage** card replaces the old Active / queued count. It shows the drive that holds the active upload's source files, the read throughput produced there by the uploader, and that drive's capacity used / free space.
- Read usage and the sparkline refresh once per second, on the same cadence as speed and ETA. When the queue advances from a job on drive C to a job on drive D, the card switches to D and starts a fresh history.

### Pre-upload scan
Before any dataset is created or blob is streamed, the setup dialog shows:
- **Total files** and **total size**
- **Files per commit** and the number of planned commits
- Cooldown, E1021 protection and checkpoint-resume note

Pasting the name of an existing dataset looks it up on ModelScope, auto-detects its license, and adds files to that dataset instead of creating a duplicate.

### Adaptive batch commits
The engine groups files so a normal upload needs about five commits:

| Total files | Files per commit |
| --- | --- |
| 1 | 1 |
| 2–15 | 2 |
| 16–100 | `max(5, ceil(n / 5))` |
| 101–500 | `ceil(n / 5)` |
| > 500 | 200–400 |

A **3 GB per-commit size cap** splits batches further so no single commit becomes too large or times out. Every batch is uploaded with one multi-action commit request instead of `upload_file` per file. The Python reference script uses `HubApi.upload_folder` with staged symlinks and `allow_patterns` for the same behaviour.

### Rate-limit protection and resume
- Configurable cooldown between commits (default 1 s, adjustable in Settings).
- HTTP 429 / `E1021` → pause 60 s and retry the current batch without losing progress; repeated hits back off further.
- `checkpoints.json` records committed batches; interrupted uploads resume cleanly and never re-commit finished batches.
- Blob retries re-validate to get a fresh presigned URL, so pausing or changing VPN/proxy/DNS does not strand an upload with a stale URL.

### Large-file engine
- SHA-256 + Git-LFS batch presigning and streaming blob PUT for binary/large files.
- Git-LFS Basic authentication (`oauth2:<token>`) with the SDK-style fallback chain.
- The SDK token is never sent to the external presigned storage host.
- SHA-256 cache, 30-minute login-session cache, and inline files that skip hashing/login entirely keep startup fast.

### Live telemetry
- Per-file progress, speed, uploaded/total size and ETA, applied at most once per second.
- A shared one-second speed sample drives the Total Speed card and the Live transfer graph, so both numbers match.
- Theme-aware: the speed card adapts to both dark and light mode.

### Bandwidth control
- Presets for Unlimited, 5 MB/s and 10 MB/s, plus a custom MB/s field that accepts decimals such as **22.5**.
- Fractional values are stored with KB/s precision and enforced inside the Rust upload worker.

### Datasets and cloud sync
- **Sync** fetches every dataset on the signed-in ModelScope account and shows real file count and total size.
- Generated files — `.gitattributes`, `README.md`, `.gitignore`, `.gitmodules`, `.gitkeep` — are excluded from every count and size.
- Completion state with success animation, dataset URL, one-click copy, open in browser and upload-another actions.
- Queue controls: pause, resume, retry, cancel, remove and clear; local transfer history.

### Auto-updater
- Checks GitHub releases on launch and from Settings → Software updates.
- A small top banner announces a new version with installed and released dates.
- Clicking it downloads the NSIS installer, closes the app, installs silently and relaunches the new version.
- Update detection compares the installed release tag and asset timestamp, so the same release is never offered twice.
- Updates keep saved accounts, settings, history and datasets in the AppData directory.

---

## Architecture

```text
React 18 + TypeScript + Vite
        ├── Zustand store         UI state, queue, orchestration, sampled telemetry
        ├── Tailwind CSS          semantic design tokens, light/dark themes
        ├── Framer Motion         modal, overlays, toasts, success motion
        └── Tauri invoke/Channel  typed commands + streamed progress
                    │
Rust / Tauri 2 backend
        ├── batching.rs           pre-upload scan and batch-size rules (unit-tested)
        ├── commands.rs           command surface, cancellation map, checkpoints
        ├── modelscope.rs         REST client, LFS engine, auth negotiation, E1021 backoff
        ├── persistence.rs        JSON state, hash cache
        ├── updates.rs            GitHub release check, silent installer, version marker
        └── models.rs             serde contracts
```

### ModelScope endpoints used

| Purpose | Request |
| --- | --- |
| Validate token / username | `GET /openapi/v1/users/me` |
| Create public dataset | `POST /openapi/v1/datasets` (legacy fallback `POST /api/v1/datasets`) |
| List account datasets | `GET /openapi/v1/datasets?owner=…` |
| Dataset files / sizes | `GET /api/v1/datasets/{id}/repo/tree` |
| Presign blob | `POST …/info/lfs/objects/batch` |
| Stream blob | `PUT <presigned href>` |
| Commit files | `POST …/commit/master` (one request per batch) |

---

## Install & build

Download the latest installer from [Releases](https://github.com/2011navmansh/ModelScope-Dataset-Uploader/releases):

- `ModelScope Dataset Uploader_4.12.26_x64-setup.exe` — NSIS installer
- `ModelScope Dataset Uploader_4.12.26_x64_en-US.msi` — MSI installer
- `Portable.zip` — no-install portable build

The NSIS and MSI installers place the application under `C:\Program Files\ModelScope Dataset Uploader` and register uninstall/update information in the Windows registry (HKLM). All user data stays in the AppData directory and is preserved across updates.

From source:

```powershell
npm install
npm run build          # TypeScript + Vite production bundle
npm run tauri dev      # desktop app in development mode
npm run tauri:build    # installers + portable copy (recommended)
```

`npm run tauri:build` also prepares:

```text
src-tauri/target/release/bundle/Portable/          (exe + README)
src-tauri/target/release/bundle/Portable.zip
```

The frontend assets are embedded in the exe, so only the executable and its README are needed to run portable. Windows 10/11 with WebView2 Runtime (preinstalled on modern Windows) is required.

The web UI preview (`npm run dev`) renders the complete interface; real authentication, uploads and cloud sync require the Tauri backend.

---

## Local data

Stored in the Tauri app-data directory (`%APPDATA%\com.modelscope.datasetuploader.desktop`):

| File | Contents |
| --- | --- |
| `accounts.json` | Saved SDK tokens, usernames and sites |
| `settings.json` | Site, speed limit, cooldown and tray/startup flags |
| `datasets.json` | Datasets shown in the Datasets view |
| `uploads.json` | Transfer history |
| `checkpoints.json` | Committed batch indices and their files |
| `hashes.json` | Cached SHA-256 values for retry/resume |
| `update_state.json` / `app_version.txt` | Updater baseline and version marker |

UI-only preferences use `localStorage` keys `msdu.theme` and `msdu.privacy`. Updates never clear these files or keys, so you stay signed in after installing a new version.

---

## Credits

**Developed by Navmansh sen.**

ModelScope Dataset Uploader — publish datasets with confidence.
