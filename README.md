# ModelScope Dataset Uploader

> **Publish public ModelScope datasets from one focused desktop window.**
>
> Drop files, review the upload plan, pick a license, and watch live speed, progress, ETA and disk usage — while the Rust engine keeps commits safely below ModelScope's rate limit.

[![Version](https://img.shields.io/badge/version-3.5.12.26-blue.svg)](https://github.com/2011navmansh/ModelScope-Dataset-Uploader/releases)
[![Platform](https://img.shields.io/badge/platform-Windows%2010%2F11%20x64-lightgrey.svg)](https://github.com/2011navmansh/ModelScope-Dataset-Uploader/releases)
[![Stack](https://img.shields.io/badge/stack-Tauri%202%20%C2%B7%20Rust%20%C2%B7%20React%2018-0a3a6b.svg)](#architecture)

---

## Screenshots

Every screen is available in **dark** and **light** themes. These captures were taken at **1920 × 1080 (16:9)** while a multi-batch upload was actually in progress at **10.48 MB/s**, so the dashboard, live transfer and uploads activity show real streaming state.

### Dashboard — upload in progress

| Dark | Light |
| --- | --- |
| ![Dashboard in dark mode with a live upload](docs/screenshots/01-dashboard-dark.webp) | ![Dashboard in light mode with a live upload](docs/screenshots/02-dashboard-light.webp) |

The dashboard shows the account card, four live metrics (datasets created, total uploaded, total speed and **disk usage**), the drop zone, live transfer telemetry, the uploads queue with copy-link actions, quick settings, bandwidth control and dataset telemetry.

### Sign in

| Dark | Light |
| --- | --- |
| ![Login screen in dark mode](docs/screenshots/03-login-dark.webp) | ![Login screen in light mode](docs/screenshots/04-login-light.webp) |

### Create & upload dialog (pre-upload scan)

| Dark | Light |
| --- | --- |
| ![Upload plan dialog in dark mode](docs/screenshots/05-setup-dark.webp) | ![Upload plan dialog in light mode](docs/screenshots/06-setup-light.webp) |

### Datasets

| Dark | Light |
| --- | --- |
| ![Datasets list in dark mode](docs/screenshots/07-datasets-dark.webp) | ![Datasets list in light mode](docs/screenshots/08-datasets-light.webp) |

### Transfer logs

| Dark | Light |
| --- | --- |
| ![Transfer logs in dark mode](docs/screenshots/09-transfer-logs-dark.webp) | ![Transfer logs in light mode](docs/screenshots/10-transfer-logs-light.webp) |

### Bandwidth

| Dark | Light |
| --- | --- |
| ![Bandwidth control in dark mode](docs/screenshots/11-bandwidth-dark.webp) | ![Bandwidth control in light mode](docs/screenshots/12-bandwidth-light.webp) |

### Account & settings

| Dark | Light |
| --- | --- |
| ![Settings in dark mode](docs/screenshots/13-settings-dark.webp) | ![Settings in light mode](docs/screenshots/14-settings-light.webp) |

The settings screen includes the new **Theme color** picker with eight presets and a custom hex field, plus the 1-second commit cooldown default.

### Moments

| Upload complete | Drag & drop |
| --- | --- |
| ![Upload complete overlay](docs/screenshots/15-success-dark.webp) | ![Drag and drop overlay](docs/screenshots/16-drag-dark.webp) |

| Update available |
| --- |
| ![Update available banner](docs/screenshots/17-update-banner-dark.webp) |

---

| | |
| --- | --- |
| **Application** | ModelScope Dataset Uploader |
| **Version** | 3.5.12.26 |
| **Platform** | Windows 10 / 11 (x64), plus a web UI via Vite |
| **Built with** | Tauri 2 · Rust · React 18 · TypeScript · Tailwind CSS · Framer Motion · Zustand |
| **Site** | `https://www.modelscope.ai` |
| **Developer / Credit** | **Navmansh sen** |

---

## Features

### Authentication
- Token sign-in with a real connection test: `GET /openapi/v1/users/me` with `Authorization: Bearer <token>`.
- The token is stored in the Tauri app-data directory and restored on launch; privacy mode hides it in the UI.
- Use a **Write-permission SDK token**. Read-only tokens cannot upload, and admin/fine-grained tokens may lack repository write scope. Get one at `{site}/my/settings/token`.
- The login-screen "Get your ModelScope Access Token here" link, the Settings "Manage SDK tokens" link and the account card link all open that token page.

### Window and tray
- Opens maximized on every launch and reopens maximized from the system tray.
- Closing the window always quits the app by default, even while a transfer is running. Enable **Close to tray during uploads** in Settings if you want a queued, hashing, paused or uploading transfer to keep running in the background instead — the window then hides to the tray and the tray menu can quit the app.
- **F5** and **Ctrl/Cmd+R** are blocked, and the app warns before unloading while a job is queued, paused or uploading, so an accidental refresh cannot interrupt a transfer.

### Appearance
- Light and dark themes, plus a **Theme color** section in Account & settings.
- Eight presets (default blue, purple, pink, red, orange, green, cyan and the built-in default) or any custom hex color.
- The accent choice is applied instantly to buttons, highlights, charts, badges and links, and is stored in browser localStorage.
- **Speed units** can be switched between bytes (MB/s) and bits (Mbps) in Settings; every speed readout, peak and configured cap follows the selected unit.

### Pre-upload scan
Before any dataset is created or a blob is streamed, the setup dialog shows:
- **Total files** and **total size**
- **Files per commit** and the number of planned commits
- Cooldown, E1021 protection and checkpoint-resume note

Pasting the name of an existing dataset looks it up on ModelScope, auto-detects its license and adds files to that dataset instead of creating a duplicate.

### Adaptive batch commits
The engine groups files so a normal upload needs about five commits:

| Total files | Files per commit |
| --- | --- |
| 1 | 1 |
| 2–15 | 2 |
| 16–100 | `max(5, ceil(n / 5))` |
| 101–500 | `ceil(n / 5)` |
| > 500 | 200–400 |

A **3 GB per-commit size cap** splits batches further so no single commit becomes too large or times out. Every batch is uploaded with one multi-action commit request instead of `upload_file` per file.

### Rate-limit protection and resume
- Configurable cooldown between commits (**default 1 s**, adjustable in Settings).
- HTTP 429 / `E1021` → pause 60 s and retry the current batch without losing progress; repeated hits back off further.
- `checkpoints.json` records committed batches; interrupted uploads resume cleanly and never re-commit finished batches.
- The **Resume N batch(es)** button continues uncommitted batches, and **Forget** discards local checkpoints.

### Large-file engine
- SHA-256 + Git-LFS batch presigning and streaming blob PUT for binary/large files.
- Git-LFS Basic authentication (`oauth2:<token>`) with the SDK-style fallback chain.
- The SDK token is never sent to the external presigned storage host.
- SHA-256 cache, 30-minute login-session cache, and inline files that skip hashing/login entirely keep startup fast.
- Large sequential reads use 4 MiB buffers and the Windows `FILE_FLAG_SEQUENTIAL_SCAN` hint for both hashing and blob streaming, so HDDs and SSDs are no longer limited by small 64 KiB reads.

### Live dashboard
- **Disk usage** replaces the old Active / queued counter. It shows the drive holding the active upload's source files (for example `C:`), the read throughput produced there by the uploader, and that drive's used / free capacity.
- Read speed, sparkline and capacity note refresh **once per second**, on the same cadence as speed and ETA. When the queue advances from a job on drive C to a job on drive D, the card switches to D and starts a fresh history.
- **Live transfer** shows real-time speed graph, progress, ETA and size for the active job.
- **Uploads activity** lists every job with status, progress, speed, ETA, pause/resume/cancel/retry/remove actions and a **Copy dataset link** button on each row.
- **Copy last link** in quick settings resolves the dataset URL from the upload queue first (the first commit's dataset), then saved datasets, then transfer history.

### Bandwidth control
- Unlimited mode or 5 / 10 MB/s presets, plus any custom MB/s value with decimals.
- The cap is enforced between chunks inside the Rust upload worker. A shared limit is updated the moment settings are saved, so a preset or custom value takes effect on the active transfer in one click without restarting it.

### Updates
- Checks the GitHub releases feed on launch and every 30 minutes while the app is open, for a newer version or a replaced installer asset; notifications and Settings show only the release date. A dismissed banner stays hidden until a different version appears.
- The in-app banner offers **Update now**, downloads the NSIS installer, waits for the app to exit, installs silently and relaunches the app.
- User data (token, settings, history, checkpoints) is preserved across updates.

---

## Install & build

Download the latest installer from [Releases](https://github.com/2011navmansh/ModelScope-Dataset-Uploader/releases):

- `ModelScope Dataset Uploader_3.5.12_x64-setup.exe` — NSIS installer (app version v3.5.12.26)
- `ModelScope Dataset Uploader_3.5.12_x64_en-US.msi` — MSI installer (app version v3.5.12.26)
- `Portable.zip` — no-install portable build

The NSIS and MSI installers place the application under `C:\Program Files\ModelScope Dataset Uploader` and register uninstall/update information in the Windows registry (HKLM). All user data stays in the AppData directory and is preserved across updates. The portable build only needs the WebView2 Runtime (preinstalled on Windows 11 and most Windows 10 installs).

From source:

```powershell
npm install
npm run build          # TypeScript + Vite production bundle
npm run typecheck      # TypeScript only
npm run tauri dev      # desktop app in development mode
npm run tauri:build    # installers + portable copy (recommended)
```

The screenshot capture setup is development-only: `src/main.tsx` exposes the Zustand store as `window.__msduStore` in Vite dev mode so the UI can be rendered with sample telemetry while a transfer is simulated.

---

## Architecture

| Layer | Role |
| --- | --- |
| `src-tauri/src/lib.rs` | Tauri app, command registration and window setup |
| `src-tauri/src/modelscope.rs` | Login, dataset creation, LFS presigning, blob streaming and commits |
| `src-tauri/src/batching.rs` | Adaptive file grouping and 3 GB split logic |
| `src-tauri/src/disk_usage.rs` | Per-drive read counters, 1 s sampler and disk capacity query |
| `src-tauri/src/persistence.rs` | JSON storage for accounts, settings, history, datasets and checkpoints |
| `src-tauri/src/updates.rs` | GitHub release check and silent installer flow |
| `src/store.ts` | Zustand state, upload queue, speed sampler and disk sampler |
| `src/components/` | Dashboard, views, overlays and reusable UI |

### Network flow

| Step | Request |
| --- | --- |
| Validate token | `GET /openapi/v1/users/me` |
| Create dataset | `POST /api/v1/datasets` |
| Login session | `POST /api/v1/login` |
| Presign blobs | Git-LFS batch API |
| Stream blob | `PUT <presigned href>` |
| Commit files | `POST …/commit/master` (one request per batch) |

### Local data

| File | Contents |
| --- | --- |
| `accounts.json` | Saved SDK tokens, usernames and sites |
| `settings.json` | Site, speed limit, cooldown and startup flag |
| `datasets.json` | Datasets shown in the Datasets view |
| `uploads.json` | Transfer history |
| `checkpoints.json` | Committed and pending batches per dataset |
| `hashes.json` | Cached SHA-256 values |
| `update_state.json` | Installed release signature and install date |

Theme, privacy and accent color are UI preferences stored in browser localStorage.

---

## Credits

Developed by **Navmansh sen**. Built with Tauri 2, Rust and React.

Site: `https://www.modelscope.ai`
