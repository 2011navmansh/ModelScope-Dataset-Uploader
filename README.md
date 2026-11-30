# ModelScope Dataset Uploader

> **Publish public ModelScope datasets from a fast, focused desktop window.**
>
> Drop files, roll a dataset name, pick a license, and watch live speed, progress and ETA.

| | |
| --- | --- |
| **Application** | ModelScope Dataset Uploader |
| **Version** | 1.0.0 |
| **Platform** | Windows 10 / 11 (x64), plus web UI via Vite |
| **Built with** | Tauri 2 · Rust · React 18 · TypeScript · Tailwind CSS · Framer Motion · Zustand |
| **Site** | `https://www.modelscope.ai` |
| **Developer / Credit** | **Navmansh sen** |

The interface is an intentional adaptation of `Github-release-uploader`: the same semantic colour tokens, Inter typography, split login card, frameless title bar, spring-animated modal and drag overlay, live transfer card and activity table — repointed at the ModelScope Hub.

---

## Features

- **Token sign-in with a real connection test** — `GET /openapi/v1/users/me` with `Authorization: Bearer <token>`; the token is saved in the Tauri app-data directory and restored on launch. Privacy mode hides it in the UI.
- **Single ModelScope site** — modelscope.ai. Each saved account remembers the token used for it.
- **Window-wide drag and drop**, native file picker and recursive folder picker for single files, multiple files or whole directories.
- **Create & upload modal** opened immediately on drop/selection:
  - random, catchy, valid dataset name with a 🎲 shuffle button and free manual editing;
  - random license from the strict 15-item allowlist, with a searchable dropdown;
  - visibility hardcoded to **Public** (`visibility: "public"`);
  - **Enter** or **Create & Upload** to start, **Escape** or **Cancel** to abort.
- **Pre-upload scan and adaptive batch commits** — the setup dialog shows file count, total size, files per commit and the commit estimate before anything is uploaded. Files per commit follow the bucketing rules (1 / 2 / `max(5, ceil(n/5))` / `ceil(n/5)` / 200–400) and a 3 GB per-commit size cap, normally keeping a multi-file upload to about five commits.
- **Rate-limit protection** — blobs are streamed first, then each batch is committed once with a single multi-action commit request. A configurable cooldown (default 6 s) separates commits; HTTP 429 / `E1021` pauses for 60 seconds and retries the same batch without re-uploading blobs.
- **Resumable checkpoints** — committed batches are recorded in `checkpoints.json`. Interrupted uploads can be resumed from the Uploads activity bar, and already-committed batches are skipped.
- **Fast SDK-compatible uploads** — SHA-256 + git-lfs batch presigning and streaming blob PUT for binary/large files; inline base64 commit for small text files. Transfers are retried automatically on network errors and 5xx responses.
- **Live telemetry** — per-file progress, speed, uploaded/total size and ETA, coalesced to one React update per animation frame.
- **Completion state** — success animation, dataset URL, one-click copy with feedback, open in browser and upload-another actions.
- **Queue controls** — pause, resume, retry, cancel, remove and clear; local transfer history.
- **Bandwidth cap** — presets and custom KB/s, enforced between chunks in the Rust worker.

---

## Architecture

```
React 18 + TypeScript + Vite
        ├── Zustand store         all UI state, queue and orchestration
        ├── Tailwind CSS          semantic design tokens (same as the reference app)
        ├── Framer Motion         modal, overlay, toast and success motion
        └── Tauri invoke/Channel  typed commands + streamed progress
                    │
Rust / Tauri 2 backend
        ├── batching.rs           pre-upload scan and batch-size rules (unit-tested)
        ├── commands.rs           command surface, cancellation map, checkpoints
        ├── modelscope.rs         REST client, LFS upload engine, batch commits, E1021 backoff
        ├── models.rs             serde contracts
        └── persistence.rs        JSON accounts / settings / history / datasets
```

### ModelScope endpoints used

| Purpose | Request |
| --- | --- |
| Validate token / get username | `GET {site}/openapi/v1/users/me` |
| Create public dataset | `POST {site}/openapi/v1/datasets` with `{owner, repo_name, visibility:"public", license:"<spdx>"}`; falls back to legacy `POST {site}/api/v1/datasets` with `Visibility: 5` |
| Presign blob | `POST {site}/api/v1/repos/datasets/{owner}/{name}/info/lfs/objects/batch` |
| Stream blob | `PUT <presigned href>` with `Authorization: Bearer` and `m_session_id` cookie |
| Commit file | `POST {site}/api/v1/repos/datasets/{owner}/{name}/commit/master` |
| Dataset URL | `{site}/datasets/{owner}/{name}/files` (opens the Files and versions tab) |

Display license names are translated to the SPDX identifiers the Hub backend expects (`Apache License 2.0` → `apache-2.0`, `MIT License` → `mit`, etc.), matching the official SDK's conversion table. Files above 64 KB — or with dataset data suffixes such as `.jsonl`, `.parquet`, `.zip`, `.png` — use LFS mode; everything else is committed inline.

A Python SDK equivalent of the same flow is in `scripts/modelscope_sdk_example.py`.

---

## Install & build

```powershell
npm install
npm run build          # TypeScript + Vite production bundle
npm run tauri dev       # desktop app in development mode
npm run tauri:build     # installers + portable copy (recommended)
npm run tauri build     # installers only
```

`npm run tauri:build` runs the release build and then always prepares the portable package:

```text
src-tauri/target/release/bundle/Portable/          (exe + README)
src-tauri/target/release/bundle/Portable.zip       (release-ready ZIP of that folder)
```

The frontend assets are embedded in the exe, so the ZIP only needs the executable plus its README. Windows 10/11 with WebView2 Runtime (preinstalled on modern Windows) can run it directly.

Web UI preview (`npm run dev`) renders the complete interface; real authentication and uploads require the Tauri backend because file paths, native dialogs and the REST client live in Rust.

Regenerate app icons with `python scripts/generate-icons.py` (Pillow).

---

## Local data

Stored in the Tauri app-data directory:

| File | Contents |
| --- | --- |
| `accounts.json` | Saved SDK tokens, usernames and sites |
| `settings.json` | Site, speed limit and tray/startup flags |
| `datasets.json` | Datasets created from this device |
| `uploads.json` | Transfer history |
| `checkpoints.json` | Per-dataset committed batch indices and their files |

UI-only preferences (theme, privacy mode) use `localStorage` keys `msdu.theme` and `msdu.privacy`.

---

## Notes

- An SDK token needs **write** permission to create datasets and upload files. Get one at `{site}/my/myaccesstoken`.
- Use a token issued by modelscope.ai; the app validates it before entering the dashboard.

---

## Credits

**Developed by Navmansh sen.**

ModelScope Dataset Uploader — publish datasets with confidence.
- Dataset deletion is restricted to the ModelScope web console by the platform, so this app never attempts it.
