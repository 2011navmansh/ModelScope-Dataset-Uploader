import { create } from "zustand";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { openUrl } from "@tauri-apps/plugin-opener";

import { api, progressChannel } from "./lib/api";
import { isRenderPaused, setRenderPaused } from "./lib/renderPause";
import { isTauri } from "./lib/tauri";
import { errorMessage, formatSize } from "./lib/format";
import { LICENSES, LICENSE_SPDX, normalizeDatasetName, randomDatasetName, randomLicense } from "./lib/names";
import {
  STATUS_NUMBERS,
  type AuthSession,
  type BatchFile,
  type DatasetLookup,
  type DatasetSyncProgress,
  type DiskUsage,
  type HistoryEntry,
  type SavedAccount,
  type SavedDataset,
  type Settings,
  type SetupFile,
  type SuccessState,
  type Toast,
  type UpdateInfo,
  type UploadCheckpoint,
  type UploadFilter,
  type UploadItem,
  type UploadPlan,
  type UploadProgressPayload,
  type UploadStatus,
  type ViewId,
} from "./types";

const DEFAULT_SETTINGS: Settings = {
  RunAtStartup: false,
  MinimizeToTray: false,
  SpeedLimitEnabled: false,
  SpeedLimitKBps: 1024,
  Site: "https://www.modelscope.ai",
  CommitCooldownSeconds: 1,
  SpeedUnit: "bytes",
};

const CLOSE_TO_TRAY_KEY = "msdu.closeToTray";
const PROGRESS_INTERVAL_MS = 1000;
const UPDATE_CHECK_INTERVAL_MS = 30 * 60 * 1000;
const SPEED_SAMPLE_MS = 1000;
const SPEED_SAMPLES = 40;
const DISK_SAMPLE_MS = 1000;
const DISK_SAMPLES = 40;
const ACCOUNT_SYNC_INTERVAL_MS = 5 * 60 * 1000;
const ACCOUNT_SYNC_CACHE_MS = 60 * 1000;

let activeId: string | null = null;
let lastCloudSyncAt = 0;
let lastCloudSyncKey = "";
let pendingIds: string[] = [];
let progressTimer = 0;
let lastProgressAt = 0;
let speedTimer = 0;
let diskTimer = 0;
let sampledDrive = "";
let pendingProgress: UploadProgressPayload | null = null;
let initialized = false;

/** Drops the latest progress update on restore, after a minimized pause. */
function flushDeferredTelemetry(): void {
  const pending = pendingProgress;
  pendingProgress = null;
  if (pending) useStore.getState().applyProgress(pending);
}

/** Applies upload telemetry at most once per second, never per animation frame. */
function scheduleProgress(payload: UploadProgressPayload) {
  if (isRenderPaused()) {
    pendingProgress = payload;
    return;
  }
  if (payload.progress >= 100) {
    // Final states (hash done, blob done, committing) must land immediately,
    // and any older throttled payload still queued must not overwrite them.
    pendingProgress = null;
    if (progressTimer) {
      window.clearTimeout(progressTimer);
      progressTimer = 0;
    }
    lastProgressAt = Date.now();
    useStore.getState().applyProgress(payload);
    return;
  }
  pendingProgress = payload;
  if (progressTimer) return;
  const wait = Math.max(0, PROGRESS_INTERVAL_MS - (Date.now() - lastProgressAt));
  progressTimer = window.setTimeout(() => {
    progressTimer = 0;
    lastProgressAt = Date.now();
    const value = pendingProgress;
    pendingProgress = null;
    if (value) useStore.getState().applyProgress(value);
  }, wait);
}

/** One global speed sample per second, shared by every speed display and graph. */
function startSpeedSampler() {
  if (speedTimer) return;
  const sample = () => {
    if (isRenderPaused()) return;
    const state = useStore.getState();
    const bytesPerSecond = state.uploads
      .filter((item) => item.status === "uploading")
      .reduce((sum, item) => sum + item.bytesPerSecond, 0);
    const speedHistory = [...state.speedHistory.slice(-(SPEED_SAMPLES - 1)), bytesPerSecond];
    useStore.setState({ displaySpeed: bytesPerSecond, speedHistory });
  };
    sample();
    speedTimer = window.setInterval(sample, SPEED_SAMPLE_MS);
}

function startDiskSampler() {
  if (diskTimer) return;
  const emptyHistory = () => new Array<number>(DISK_SAMPLES).fill(0);
  const sample = async () => {
    if (isRenderPaused()) return;
    const active = useStore.getState().uploads.find((item) => item.status === "uploading");
    if (!active) {
      if (sampledDrive || useStore.getState().diskUsage) {
        sampledDrive = "";
        useStore.setState({ diskUsage: null, diskReadHistory: emptyHistory() });
      }
      return;
    }
    const paths = active.batchFiles?.length
      ? active.batchFiles.map((file) => file.path)
      : [active.filePath];
    try {
      const usage = await api.diskUsage(paths);
      const state = useStore.getState();
      const history =
        usage.drive === sampledDrive
          ? [...state.diskReadHistory.slice(-(DISK_SAMPLES - 1)), usage.readBytesPerSecond]
          : [...emptyHistory().slice(0, -1), usage.readBytesPerSecond];
      sampledDrive = usage.drive;
      useStore.setState({ diskUsage: usage, diskReadHistory: history });
    } catch {
      return;
    }
  };
  void sample();
  diskTimer = window.setInterval(() => void sample(), DISK_SAMPLE_MS);
}

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** Files inside a folder keep their sub-paths in the dataset. */
function relativeNames(paths: string[]): string[] {
  const normalized = paths.map((path) => path.replace(/\\/g, "/"));
  if (!normalized.length) return [];
  const segments = normalized.map((path) => path.split("/"));
  let root = segments[0].slice(0, -1);
  for (const parts of segments.slice(1)) {
    let index = 0;
    while (index < root.length && index < parts.length - 1 && root[index] === parts[index]) index += 1;
    root = root.slice(0, index);
  }
  return normalized.map((path) => path.split("/").slice(root.length).join("/"));
}

function checkpointKey(site: string, owner: string, dataset: string): string {
  return `${site.replace(/\/$/, "")}|${owner}|${dataset}`;
}

function batchItems(params: {
  batches: BatchFile[][];
  allFiles: BatchFile[];
  plan: UploadPlan;
  owner: string;
  datasetName: string;
  site: string;
  license: string;
  datasetUrl: string;
}): UploadItem[] {
  return params.batches.map((batchFiles, batchIndex) => ({
    id: newId(),
    filePath: batchFiles[0]?.path ?? "",
    fileName:
      batchFiles.length === 1
        ? batchFiles[0].name
        : `${batchFiles[0].name} +${batchFiles.length - 1} more`,
    fileSizeBytes: batchFiles.reduce((sum, file) => sum + file.size, 0),
    datasetName: params.datasetName,
    namespace: params.owner,
    license: params.license,
    site: params.site,
    progress: 0,
    status: "queued",
    bytesPerSecond: 0,
    remainingBytes: 0,
    etaSeconds: 0,
    hashProgress: 0,
    hashBytesPerSecond: 0,
    hashEtaSeconds: 0,
    errorMessage: "",
    datasetUrl: params.datasetUrl,
    batchIndex,
    batchCount: params.batches.length,
    batchFiles,
    allFiles: params.allFiles,
    plan: params.plan,
    checkpointKey: checkpointKey(params.site, params.owner, params.datasetName),
  }));
}

function toHistoryEntry(item: UploadItem): HistoryEntry {
  return {
    FilePath: item.filePath,
    FileName: item.fileName,
    DatasetName: item.datasetName,
    Namespace: item.namespace,
    Site: item.site,
    FileSizeBytes: item.fileSizeBytes,
    Progress: item.progress,
    Status: STATUS_NUMBERS[item.status],
    ErrorMessage: item.errorMessage,
    FinishedAt: new Date().toISOString(),
  };
}

interface AppState {
  session: AuthSession | null;
  accounts: SavedAccount[];
  settings: Settings;
  history: HistoryEntry[];
  datasets: SavedDataset[];
  uploads: UploadItem[];

  view: ViewId;
  filter: UploadFilter;
  theme: "dark" | "light";
  accentColor: string;
  privacyMode: boolean;
  /** True while the desktop window is minimized; rendering is fully suspended. */
  windowMinimized: boolean;
  /** True once every dataset on the account has been read from ModelScope. */
  cloudSynced: boolean;
  /** Live progress of the account dataset sync. */
  syncProgress: DatasetSyncProgress | null;
  /** Opt-in: keep transfers running in the tray when the window is closed. */
  closeToTray: boolean;
  searchQuery: string;
  dragging: boolean;
  signingIn: boolean;
  loginStatus: string;
  /** Sampled once per second; shared by the speed cards so both match. */
  displaySpeed: number;
  /** Last 40 one-second speed samples, in bytes per second. */
  speedHistory: number[];
  diskUsage: DiskUsage | null;
  diskReadHistory: number[];
  appVersion: string;
  setupFiles: SetupFile[] | null;
  existingDataset: DatasetLookup | null;
  checkingDataset: boolean;
  datasetLookupError: string;
  uploadPlan: UploadPlan | null;
  checkpoints: UploadCheckpoint[];
  update: UpdateInfo | null;
  updateDismissed: boolean;
  checkingUpdate: boolean;
  updating: boolean;
  updateError: string;
  setupName: string;
  setupLicense: string;
  creatingDataset: boolean;
  success: SuccessState | null;
  toasts: Toast[];

  initialize: () => Promise<void>;
  setView: (view: ViewId) => void;
  setSearchQuery: (query: string) => void;
  setFilter: (filter: UploadFilter) => void;
  setTheme: (theme: "dark" | "light") => void;
  setAccentColor: (color: string) => void;
  togglePrivacy: () => void;
  setCloseToTray: (enabled: boolean) => void;
  setWindowMinimized: (minimized: boolean) => void;
  syncWindowMinimized: () => Promise<void>;

  loginWithToken: (token: string, site: string) => Promise<void>;
  switchAccount: (account: SavedAccount) => Promise<void>;
  removeSavedAccount: (token: string) => Promise<void>;
  logout: () => void;

  openFilePicker: () => Promise<void>;
  openFolderPicker: () => Promise<void>;
  addFilesFromPaths: (paths: string[]) => Promise<void>;
  setDisplaySpeed: (bytesPerSecond: number) => void;
  setSetupName: (name: string) => void;
  randomName: () => void;
  setSetupLicense: (license: string) => void;
  cancelSetup: () => void;
  startSetup: () => Promise<void>;
  inspectDatasetName: (name: string) => Promise<void>;
  resumeCheckpoint: (key: string) => void;
  forgetCheckpoint: (key: string) => Promise<void>;
  refreshDatasetCounts: () => Promise<void>;
  syncCloudDatasets: (force?: boolean) => Promise<void>;
  syncingDatasets: boolean;
  syncError: string;
  checkForUpdate: () => Promise<void>;
  installUpdate: () => Promise<void>;
  dismissUpdate: () => void;

  enqueue: (id: string) => void;
  processQueue: () => void;
  runUpload: (id: string) => Promise<void>;
  applyProgress: (payload: UploadProgressPayload) => void;
  pauseUpload: (id: string) => void;
  resumeUpload: (id: string) => void;
  retryUpload: (id: string) => void;
  cancelUploadById: (id: string) => void;
  removeUpload: (id: string) => void;
  clearFinished: () => void;
  clearAll: () => void;

  saveSettings: (patch: Partial<Settings>) => Promise<void>;
  copyLink: (link: string) => Promise<void>;
  openLink: (link: string) => Promise<void>;
  dismissSuccess: () => void;
  uploadAnother: () => void;
  addToast: (title: string, message: string, link?: string) => void;
  removeToast: (id: string) => void;
}

export const useStore = create<AppState>((set, get) => ({
  session: null,
  accounts: [],
  settings: DEFAULT_SETTINGS,
  history: [],
  datasets: [],
  uploads: [],

  view: "uploader",
  filter: "all",
  theme: "dark",
  accentColor: localStorage.getItem("msdu.accent") ?? "",
  privacyMode: localStorage.getItem("msdu.privacy") !== "off",
  windowMinimized: false,
  cloudSynced: false,
  syncProgress: null,
  closeToTray: localStorage.getItem(CLOSE_TO_TRAY_KEY) === "on",
  searchQuery: "",
  dragging: false,
  signingIn: false,
  loginStatus: "Enter a ModelScope SDK token to connect your account.",
  displaySpeed: 0,
  speedHistory: new Array<number>(SPEED_SAMPLES).fill(0),
  diskUsage: null,
  diskReadHistory: new Array<number>(DISK_SAMPLES).fill(0),
  appVersion: "1.09.12.26",
  setupFiles: null,
  existingDataset: null,
  checkingDataset: false,
  datasetLookupError: "",
  uploadPlan: null,
  checkpoints: [],
  update: null,
  updateDismissed: false,
  checkingUpdate: false,
  updating: false,
  updateError: "",
  syncingDatasets: false,
  syncError: "",
  setupName: randomDatasetName(),
  setupLicense: randomLicense(),
  creatingDataset: false,
  success: null,
  toasts: [],

  async initialize() {
    if (initialized) return;
    initialized = true;

    try {
      const [settings, accounts, history, datasets, checkpoints, appVersion] = await Promise.all([
        api.getSettings(),
        api.getAccounts(),
        api.getHistory(),
        api.getDatasets(),
        api.getCheckpoints(),
        api.appVersion(),
      ]);
      localStorage.setItem("msdu.version", appVersion);
      const storedTheme = localStorage.getItem("msdu.theme") as "dark" | "light" | null;
      const normalizedDatasets = datasets.map((dataset) => {
        const clean = dataset.Url.replace(/\/$/, "");
        return {
          ...dataset,
          Url: clean.endsWith("/files") ? clean : `${clean}/files`,
        };
      });
      set({
        settings,
        accounts,
        history,
        datasets: normalizedDatasets,
        checkpoints,
        appVersion,
        theme: storedTheme === "light" ? "light" : "dark",
        privacyMode: localStorage.getItem("msdu.privacy") !== "off",
      });

      const last = accounts[0];
      if (last?.Token) {
        const session: AuthSession = {
          method: last.Method || "token",
          token: last.Token,
          login: last.Login,
          site: last.Site || settings.Site || DEFAULT_SETTINGS.Site,
        };
        set({ session, loginStatus: `Restored ${session.login}. Verifying token…` });
        // The dashboard shows account-wide storage, so load all datasets now.
        void get().syncCloudDatasets();
        // Revalidate in the background. A revoked token drops back to the login screen.
        void api.validateToken(session.token, session.site).then(
          (valid) => set({ session: valid, loginStatus: `Connected as ${valid.login}.` }),
          (error: unknown) => {
            const message = errorMessage(error);
            const rejected = message.includes("(401") || message.includes("(403") || /invalid token|unauthor/i.test(message);
            if (rejected) {
              set({ session: null, loginStatus: "Your saved token is no longer valid. Sign in again." });
            } else {
              set({ loginStatus: "Using your saved session. Could not revalidate right now." });
            }
          },
        );
      }
    } catch (error) {
      get().addToast("Could not load local data", errorMessage(error));
    }

    startSpeedSampler();
    startDiskSampler();

    if (isTauri()) {
      await listen<{ paths: string[] }>("msdu-open-files", (event) => {
        if (event.payload?.paths?.length) void get().addFilesFromPaths(event.payload.paths);
      });
      await listen<DatasetSyncProgress>("msdu-dataset-sync-progress", (event) => {
        set({ syncProgress: event.payload });
      });

      const window = getCurrentWindow();
      // A minimized window stops every animation frame and telemetry update.
      // Uploads live in the Rust backend and keep running unaffected.
      const syncWindowState = () => {
        void window.isMinimized().then((minimized) => get().setWindowMinimized(minimized));
      };
      syncWindowState();
      void window.onResized(() => syncWindowState());
      void window.onFocusChanged(({ payload: focused }) => {
        if (focused) syncWindowState();
      });

      await window.onCloseRequested((event) => {
        // Closing must always work by default. Only keep the window alive when
        // the user explicitly opted into background transfers via the tray.
        if (!get().closeToTray) return;
        const busy = get().uploads.some((item) => ["queued", "hashing", "uploading", "paused"].includes(item.status));
        if (!busy) return;
        event.preventDefault();
        void window.hide();
      });

      await window.onDragDropEvent((event) => {
        const payload = event.payload;
        if (payload.type === "enter" || payload.type === "over") set({ dragging: true });
        else if (payload.type === "leave") set({ dragging: false });
        else if (payload.type === "drop") {
          set({ dragging: false });
          if (!payload.paths?.length) return;
          void (async () => {
            if (!get().session) {
              get().addToast("Sign in first", "Connect your ModelScope account before adding files.");
              return;
            }
            try {
              // A dropped folder arrives as a single directory path; expand it
              // into real files the same way the folder picker does.
              const expanded = await api.expandPaths(payload.paths);
              if (!expanded.length) {
                get().addToast("Nothing to add", "The dropped folder contains no files.");
                return;
              }
              await get().addFilesFromPaths(expanded);
            } catch (error) {
              get().addToast("Could not add dropped files", errorMessage(error));
            }
          })();
        }
      });
    }

    // Check GitHub on launch and every 30 minutes while the app is open.
    void get().checkForUpdate();
    window.setInterval(() => {
      if (!isRenderPaused()) void get().checkForUpdate();
    }, UPDATE_CHECK_INTERVAL_MS);
    window.setInterval(() => {
      if (!isRenderPaused()) void get().syncCloudDatasets();
    }, ACCOUNT_SYNC_INTERVAL_MS);
  },

  setDisplaySpeed: (bytesPerSecond) => set({ displaySpeed: bytesPerSecond }),

  setView: (view) => set({ view }),
  setSearchQuery: (query) => set({ searchQuery: query }),
  setFilter: (filter) => set({ filter }),
  setTheme: (theme) => {
    localStorage.setItem("msdu.theme", theme);
    set({ theme });
  },
  setAccentColor: (accentColor) => {
    localStorage.setItem("msdu.accent", accentColor);
    set({ accentColor });
  },
  togglePrivacy: () => {
    const privacyMode = !get().privacyMode;
    localStorage.setItem("msdu.privacy", privacyMode ? "on" : "off");
    set({ privacyMode });
  },
  setCloseToTray: (enabled) => {
    localStorage.setItem(CLOSE_TO_TRAY_KEY, enabled ? "on" : "off");
    set({ closeToTray: enabled });
  },

  setWindowMinimized: (minimized) => {
    if (get().windowMinimized === minimized) return;
    set({ windowMinimized: minimized });
    setRenderPaused(minimized);
    if (!minimized) flushDeferredTelemetry();
  },

  syncWindowMinimized: async () => {
    if (!isTauri()) return;
    const minimized = await getCurrentWindow().isMinimized();
    get().setWindowMinimized(minimized);
  },

  async loginWithToken(token, site) {
    const trimmed = token.trim();
    if (!trimmed) {
      set({ loginStatus: "Paste your ModelScope SDK token first." });
      return;
    }
    set({ signingIn: true, loginStatus: "Validating token with ModelScope…" });
    try {
      const session = await api.validateToken(trimmed, site);
      const accounts = await api.addAccount("token", session.login, session.token, site);
      set({
        session,
        accounts,
        loginStatus: `Connected as ${session.login}.`,
        settings: { ...get().settings, Site: site },
      });
      await api.saveSettings({ ...get().settings, Site: site }).catch(() => undefined);
      lastCloudSyncKey = "";
      void get().syncCloudDatasets(true);
      get().addToast("Connected to ModelScope", `${session.login} · ${new URL(site).hostname}`);
    } catch (error) {
      set({ loginStatus: `Validation failed: ${errorMessage(error)}` });
    } finally {
      set({ signingIn: false });
    }
  },

  async switchAccount(account) {
    set({ view: "uploader" });
    lastCloudSyncKey = "";
    try {
      const session = await api.validateToken(account.Token, account.Site || get().settings.Site);
      set({ session });
    } catch {
      set({
        session: {
          method: account.Method || "token",
          token: account.Token,
          login: account.Login,
          site: account.Site || get().settings.Site,
        },
      });
    }
    void get().syncCloudDatasets(true);
  },

  async removeSavedAccount(token) {
    set({ accounts: await api.removeAccount(token) });
  },

  logout() {
    lastCloudSyncKey = "";
    set({ session: null, uploads: [], success: null, cloudSynced: false, syncProgress: null });
  },

  async openFilePicker() {
    const picked = await openDialog({
      multiple: true,
      filters: [{ name: "All files", extensions: ["*"] }],
    });
    if (!picked || !picked.length) return;
    await get().addFilesFromPaths(picked);
  },

  async openFolderPicker() {
    const picked = await openDialog({ directory: true, multiple: true });
    if (!picked || !picked.length) return;
    const paths = await api.expandPaths(picked as string[]);
    if (!paths.length) {
      get().addToast("Folder is empty", "No files were found in the selected folder.");
      return;
    }
    await get().addFilesFromPaths(paths);
  },

  async addFilesFromPaths(paths) {
    if (!paths.length) return;
    const unique = Array.from(new Set(paths));
    const names = relativeNames(unique);
    const sizes = await Promise.all(unique.map((path) => api.fileInfo(path)));
    const files = unique.map((path, index) => ({
      path,
      name: names[index],
      sizeText: formatSize(sizes[index][1]),
      sizeBytes: sizes[index][1],
    }));
    // Pre-upload scan — the plan is displayed in the setup dialog before any
    // dataset is created or blob is streamed.
    const plan = await api.planUpload(
      files.map((file) => ({ path: file.path, name: file.name, size: file.sizeBytes })),
    );
    set({
      setupFiles: files,
      uploadPlan: plan,
      setupName: randomDatasetName(),
      setupLicense: randomLicense(),
      success: null,
      view: "uploader",
    });
  },

  setSetupName: (name) => set({ setupName: name }),
  randomName: () => set({ setupName: randomDatasetName() }),
  setSetupLicense: (license) => set({ setupLicense: license }),
  cancelSetup: () => set({ setupFiles: null, uploadPlan: null, existingDataset: null }),

  async inspectDatasetName(name) {
    const session = get().session;
    const normalized = normalizeDatasetName(name);
    if (!session || !normalized) {
      set({ existingDataset: null, datasetLookupError: "" });
      return;
    }
    set({ checkingDataset: true, datasetLookupError: "" });
    try {
      const lookup = await api.inspectDataset({
        token: session.token,
        site: session.site,
        owner: session.login,
        datasetName: normalized,
      });
      if (!lookup.exists || normalizeDatasetName(lookup.name) !== normalized) {
        set({ existingDataset: null });
        return;
      }
      const spdx = lookup.license.trim().toLowerCase();
      const display = LICENSES.find((item) => LICENSE_SPDX[item] === spdx)
        ?? LICENSES.find((item) => item.toLowerCase() === spdx);
      set({
        existingDataset: lookup,
        setupLicense: display ?? get().setupLicense,
      });
    } catch (error) {
      set({ existingDataset: null, datasetLookupError: errorMessage(error) });
    } finally {
      set({ checkingDataset: false });
    }
  },

  async startSetup() {
    const files = get().setupFiles;
    const session = get().session;
    if (!files?.length || !session || get().creatingDataset) return;

    const name = normalizeDatasetName(get().setupName) || randomDatasetName();
    const license = get().setupLicense;
    const lookup = get().existingDataset;
    const reuse = lookup?.exists && normalizeDatasetName(lookup.name) === name ? lookup : null;
    const batchFiles: BatchFile[] = files.map((file) => ({
      path: file.path,
      name: file.name,
      size: file.sizeBytes,
    }));
    const plan =
      get().uploadPlan ??
      (await api.planUpload(batchFiles));
    set({ creatingDataset: true });
    try {
      const spdx = LICENSE_SPDX[license as keyof typeof LICENSE_SPDX] ?? license.toLowerCase();
      const dataset = reuse
        ? {
            Id: reuse.id || `${reuse.owner}/${reuse.name}`,
            Name: reuse.name,
            Owner: reuse.owner,
            License: license,
            Url: reuse.url,
            Site: session.site,
            FileCount: 0,
            TotalBytes: 0,
            CreatedAt: new Date().toISOString(),
          }
        : await api.createDataset({
            token: session.token,
            site: session.site,
            owner: session.login,
            name,
            license: spdx,
          });
      const datasets = await api.recordDataset(dataset);
      const datasetName = dataset.Name || name;
      const owner = dataset.Owner || session.login;
      const datasetUrl = dataset.Url || `${session.site}/datasets/${owner}/${datasetName}/files`;
      const batches = plan.batches.map((indices) => indices.map((index) => batchFiles[index]));
      const items = batchItems({
        batches,
        allFiles: batchFiles,
        plan,
        owner,
        datasetName,
        site: session.site,
        license,
        datasetUrl,
      });
      set((state) => ({
        uploads: [...state.uploads, ...items],
        datasets,
        setupFiles: null,
        uploadPlan: null,
        existingDataset: null,
        checkpoints: [
          {
            key: checkpointKey(session.site, owner, datasetName),
            owner,
            dataset: datasetName,
            site: session.site,
            totalFiles: plan.totalFiles,
            batchSize: plan.batchSize,
            batches,
            committedBatches: [],
            updatedAt: new Date().toISOString(),
          },
          ...state.checkpoints.filter(
            (item) => item.key !== checkpointKey(session.site, owner, datasetName),
          ),
        ],
        setupName: randomDatasetName(),
        setupLicense: randomLicense(),
        filter: "all",
      }));
      items.forEach((item) => get().enqueue(item.id));
      get().addToast(
        reuse ? "Uploading to existing dataset" : "Dataset created",
        `${owner}/${datasetName} · ${plan.estimatedCommits} commit${plan.estimatedCommits === 1 ? "" : "s"} planned.`,
        datasetUrl,
      );
    } catch (error) {
      get().addToast(reuse ? "Could not upload to dataset" : "Could not create dataset", errorMessage(error));
    } finally {
      set({ creatingDataset: false });
    }
  },

  resumeCheckpoint(key) {
    const checkpoint = get().checkpoints.find((item) => item.key === key);
    const session = get().session;
    if (!checkpoint || !session) return;
    const pending = checkpoint.batches
      .map((_, index) => index)
      .filter((index) => !checkpoint.committedBatches.includes(index));
    if (!pending.length) {
      get().addToast("Nothing to resume", "Every batch in this dataset is already committed.");
      return;
    }

    const files = checkpoint.batches.flat();
    const plan: UploadPlan = {
      totalFiles: checkpoint.totalFiles || files.length,
      totalSize: files.reduce((sum, file) => sum + file.size, 0),
      batchSize: checkpoint.batchSize,
      maxBatchBytes: 3 * 1024 * 1024 * 1024,
      estimatedCommits: checkpoint.batches.length,
      batches: checkpoint.batches.map((_, index) => [index]),
    };
    const license =
      get().datasets.find(
        (dataset) => dataset.Owner === checkpoint.owner && dataset.Name === checkpoint.dataset,
      )?.License ?? "MIT License";
    const items = batchItems({
      batches: checkpoint.batches,
      allFiles: files,
      plan,
      owner: checkpoint.owner,
      datasetName: checkpoint.dataset,
      site: checkpoint.site || session.site,
      license,
      datasetUrl: `${checkpoint.site}/datasets/${checkpoint.owner}/${checkpoint.dataset}/files`,
    }).filter((item) => pending.includes(item.batchIndex!));

    set((state) => ({ uploads: [...state.uploads, ...items], filter: "all" }));
    items.forEach((item) => get().enqueue(item.id));
    get().addToast(
      "Resuming upload",
      `${pending.length} batch${pending.length === 1 ? "" : "es"} left · committed batches are skipped.`,
    );
  },

  async forgetCheckpoint(key) {
    await api.clearCheckpoint(key);
    set((state) => ({ checkpoints: state.checkpoints.filter((item) => item.key !== key) }));
  },

  async refreshDatasetCounts() {
    const session = get().session;
    const datasets = get().datasets;
    if (!session || !datasets.length) return;

    const localStats = (dataset: SavedDataset) => {
      const checkpoint = get().checkpoints.find(
        (item) => item.key === checkpointKey(dataset.Site || session.site, dataset.Owner, dataset.Name),
      );
      if (checkpoint) {
        return checkpoint.committedBatches.reduce(
          (stats, index) => {
            for (const file of checkpoint.batches[index] ?? []) {
              stats.fileCount += 1;
              stats.totalBytes += file.size;
            }
            return stats;
          },
          { fileCount: 0, totalBytes: 0 },
        );
      }
      return get()
        .history.filter((entry) => entry.DatasetName === dataset.Name && entry.Status === 2)
        .reduce(
          (stats, entry) => ({
            fileCount: stats.fileCount + 1,
            totalBytes: stats.totalBytes + entry.FileSizeBytes,
          }),
          { fileCount: 0, totalBytes: 0 },
        );
    };

    const results = await Promise.all(
      datasets.map(async (dataset) => {
        const stats = await api
          .datasetStats({
            token: session.token,
            site: dataset.Site || session.site,
            owner: dataset.Owner,
            datasetName: dataset.Name,
          })
          .catch(() => localStats(dataset));
        return { dataset, stats };
      }),
    );

    let next = datasets;
    for (const { dataset, stats } of results) {
      if (stats.fileCount !== dataset.FileCount || stats.totalBytes !== (dataset.TotalBytes ?? 0)) {
        next = await api.recordDataset({
          ...dataset,
          FileCount: stats.fileCount,
          TotalBytes: stats.totalBytes,
        });
      }
    }
    set({ datasets: next });
  },

  async syncCloudDatasets(force = false) {
    const session = get().session;
    if (!session || get().syncingDatasets) return;
    const key = `${session.site}|${session.login}|${session.token}`;
    const now = Date.now();
    if (!force && key === lastCloudSyncKey && now - lastCloudSyncAt < ACCOUNT_SYNC_CACHE_MS) return;
    lastCloudSyncKey = key;
    lastCloudSyncAt = now;
    set({
      syncingDatasets: true,
      syncError: "",
      cloudSynced: false,
      syncProgress: { completed: 0, total: 0, phase: "Connecting to ModelScope…" },
    });
    try {
      const cloud = await api.listAccountDatasets({
        token: session.token,
        site: session.site,
        owner: session.login,
      });
      if (!cloud.length && get().datasets.some((item) => item.TotalBytes > 0)) {
        set({
          syncingDatasets: false,
          cloudSynced: false,
          syncError: "ModelScope returned no datasets; showing saved account data",
          syncProgress: null,
        });
        return;
      }
      const datasets: SavedDataset[] = cloud.map((item) => ({
        Id: item.id,
        Name: item.name,
        Owner: item.owner,
        License: item.license,
        Url: item.url,
        Site: item.site,
        FileCount: item.fileCount,
        TotalBytes: item.totalBytes,
        CreatedAt: item.createdAt || new Date().toISOString(),
      }));
      await api.saveDatasets(datasets);
      set({ datasets, syncingDatasets: false, cloudSynced: true, syncProgress: null });
    } catch (error) {
      const message = errorMessage(error);
      set({ syncingDatasets: false, syncError: message, syncProgress: null });
      if (force) get().addToast("Sync failed", message);
    }
  },

  async checkForUpdate() {
    if (get().checkingUpdate) return;
    set({ checkingUpdate: true, updateError: "" });
    try {
      const info = await api.checkForUpdate();
      const state = get();
      const stillDismissed = state.updateDismissed && state.update?.version === info.version;
      set({ update: info, updateDismissed: !info.available || stillDismissed });
    } catch (error) {
      set({ updateError: errorMessage(error) });
    } finally {
      set({ checkingUpdate: false });
    }
  },

  async installUpdate() {
    const info = get().update;
    if (!info?.available || get().updating) return;
    set({ updating: true, updateError: "" });
    try {
      await api.installUpdate(info);
    } catch (error) {
      set({ updating: false, updateError: errorMessage(error) });
    }
  },

  dismissUpdate: () => set({ updateDismissed: true }),

  enqueue(id) {
    if (!pendingIds.includes(id)) pendingIds.push(id);
    set((state) => ({
      uploads: state.uploads.map((item) =>
        item.id === id && (item.status === "paused" || item.status === "failed")
          ? {
              ...item,
              status: "queued" as UploadStatus,
              errorMessage: "",
              progress: 0,
              hashProgress: 0,
              hashBytesPerSecond: 0,
              hashEtaSeconds: 0,
              activeFileName: undefined,
            }
          : item,
      ),
    }));
    get().processQueue();
  },

  processQueue() {
    if (activeId || pendingIds.length === 0) return;
    const id = pendingIds.shift()!;
    const item = get().uploads.find((upload) => upload.id === id);
    if (!item || ["completed", "canceled"].includes(item.status)) {
      get().processQueue();
      return;
    }
    activeId = id;
    void get().runUpload(id);
  },

  async runUpload(id) {
    const started = get().uploads.find((item) => item.id === id);
    const session = get().session;
    if (!started || !session) {
      activeId = null;
      get().processQueue();
      return;
    }

    set((state) => ({
      uploads: state.uploads.map((item) =>
        item.id === id
          ? {
              ...item,
              status: "uploading" as UploadStatus,
              errorMessage: "",
              progress: 0,
              hashProgress: 0,
              hashBytesPerSecond: 0,
              hashEtaSeconds: 0,
              activeFileName: undefined,
              startedAt: Date.now(),
            }
          : item,
      ),
    }));

    try {
      const channel = progressChannel();
      channel.onmessage = (payload) => scheduleProgress(payload);
      if (started.batchFiles && started.plan && started.batchIndex !== undefined) {
        await api.uploadBatch({
          uploadId: id,
          token: session.token,
          site: started.site || session.site,
          owner: started.namespace,
          datasetName: started.datasetName,
          files: started.allFiles ?? started.batchFiles,
          plan: started.plan,
          batchIndex: started.batchIndex,
          channel,
        });
      } else {
        await api.uploadFile({
          uploadId: id,
          token: session.token,
          site: session.site,
          owner: started.namespace,
          datasetName: started.datasetName,
          filePath: started.filePath,
          fileName: started.fileName,
          channel,
        });
      }

      const current = get().uploads.find((item) => item.id === id);
      // The backend only resolves after the commit has landed, so completion
      // is real even if pause/cancel was pressed during the commit cooldown
      // or the commit request itself. Swallowing it here left the row stuck
      // at 100% "paused" with no success popup until a manual resume.
      if (!current) return;

      set((state) => ({
        uploads: state.uploads.map((item) =>
          item.id === id
            ? {
                ...item,
                status: "completed" as UploadStatus,
                progress: 100,
                bytesPerSecond: 0,
                remainingBytes: 0,
                etaSeconds: 0,
                activePhase: undefined,
              }
            : item,
        ),
      }));

      const finished = get().uploads.find((item) => item.id === id)!;
      set({ history: await api.recordHistory(toHistoryEntry(finished)) });
      if (started.batchIndex !== undefined) {
        void api.getCheckpoints().then((checkpoints) => set({ checkpoints }));
      }
      // Show the popup once this dataset has nothing actively left to do.
      // Paused rows (including other datasets) must not suppress it forever;
      // a paused batch of this dataset shows the popup again when resumed
      // and finished.
      const datasetKey = (item: UploadItem) => item.checkpointKey ?? item.datasetUrl;
      const moreWork = get().uploads.some(
        (item) =>
          item.id !== id &&
          datasetKey(item) === datasetKey(finished) &&
          ["queued", "hashing", "uploading"].includes(item.status),
      );
      if (!moreWork) {
        set({
          success: {
            datasetName: finished.datasetName,
            namespace: finished.namespace,
            url: finished.datasetUrl,
            fileName: finished.fileName,
          },
        });
        void get().syncCloudDatasets(true);
      }
      get().addToast("Upload complete", `${finished.fileName} → ${finished.datasetName}`, finished.datasetUrl);
    } catch (error) {
      const message = errorMessage(error);
      if (message === "cancelled") return;
      const current = get().uploads.find((item) => item.id === id);
      if (current && current.status !== "canceled") {
        set((state) => ({
          uploads: state.uploads.map((item) =>
            item.id === id
              ? {
                  ...item,
                  status: "failed" as UploadStatus,
                  errorMessage: message,
                  bytesPerSecond: 0,
                  etaSeconds: 0,
                }
              : item,
          ),
        }));
        const failed = get().uploads.find((item) => item.id === id);
        if (failed) {
          set({ history: await api.recordHistory(toHistoryEntry(failed)).catch(() => get().history) });
        }
        get().addToast("Upload failed", `${started.fileName}: ${message}`);
      }
    } finally {
      if (activeId === id) activeId = null;
      get().processQueue();
    }
  },

  applyProgress(payload) {
    const current = get().uploads.find((item) => item.id === payload.uploadId);
    if (!current || !["uploading", "hashing"].includes(current.status)) return;
    const hashing = payload.phase === "hashing";
    const progress = Math.max(0, Math.min(100, payload.progress));
    const fileName = payload.fileName?.trim() ? payload.fileName : undefined;
    set((state) => ({
      uploads: state.uploads.map((item) => {
        if (item.id !== payload.uploadId) return item;
        if (hashing) {
          const sameFile = !!fileName && fileName === item.activeFileName;
          return {
            ...item,
            status: "hashing" as UploadStatus,
            hashProgress: sameFile && progress > 0 ? Math.max(item.hashProgress, progress) : progress,
            hashBytesPerSecond: payload.bytesPerSecond,
            hashEtaSeconds: payload.etaSeconds,
            activePhase: undefined,
            ...(fileName ? { activeFileName: fileName } : {}),
          };
        }
        if (payload.phase === "committing") {
          // Blobs are fully uploaded; only the commit request/waits remain.
          return {
            ...item,
            status: "uploading" as UploadStatus,
            progress,
            bytesPerSecond: 0,
            remainingBytes: payload.remainingBytes,
            etaSeconds: payload.etaSeconds,
            activePhase: "committing",
            ...(fileName ? { activeFileName: fileName } : {}),
          };
        }
        return {
          ...item,
          status: "uploading" as UploadStatus,
          progress,
          bytesPerSecond: payload.bytesPerSecond,
          remainingBytes: payload.remainingBytes,
          etaSeconds: payload.etaSeconds,
          activePhase: undefined,
          ...(fileName ? { activeFileName: fileName } : {}),
        };
      }),
    }));
  },

  pauseUpload(id) {
    pendingIds = pendingIds.filter((pending) => pending !== id);
    set((state) => ({
      uploads: state.uploads.map((item) => (item.id === id ? { ...item, status: "paused" as UploadStatus } : item)),
    }));
    if (activeId === id) void api.cancelUpload(id);
  },

  resumeUpload(id) {
    const item = get().uploads.find((upload) => upload.id === id);
    if (!item) return;
    set((state) => ({
      uploads: state.uploads.map((upload) =>
        upload.id === id
          ? {
              ...upload,
              progress: 0,
              errorMessage: "",
              bytesPerSecond: 0,
              etaSeconds: 0,
              hashProgress: 0,
              hashBytesPerSecond: 0,
              hashEtaSeconds: 0,
              activeFileName: undefined,
              activePhase: undefined,
            }
          : upload,
      ),
    }));
    get().enqueue(id);
  },

  retryUpload(id) {
    get().resumeUpload(id);
  },

  cancelUploadById(id) {
    pendingIds = pendingIds.filter((pending) => pending !== id);
    set((state) => ({
      uploads: state.uploads.map((item) => (item.id === id ? { ...item, status: "canceled" as UploadStatus } : item)),
    }));
    if (activeId === id) void api.cancelUpload(id);
  },

  removeUpload(id) {
    pendingIds = pendingIds.filter((pending) => pending !== id);
    const item = get().uploads.find((upload) => upload.id === id);
    if (activeId === id) void api.cancelUpload(id);
    set((state) => ({ uploads: state.uploads.filter((upload) => upload.id !== id) }));
    if (item) void api.removeHistory(item.filePath, item.datasetName).then((history) => set({ history }));
  },

  clearFinished() {
    const finished = get().uploads.filter((item) =>
      ["completed", "failed", "canceled"].includes(item.status),
    );
    for (const item of finished) void api.removeHistory(item.filePath, item.datasetName);
    const ids = new Set(finished.map((item) => item.id));
    pendingIds = pendingIds.filter((id) => !ids.has(id));
    set((state) => ({
      uploads: state.uploads.filter((item) => !ids.has(item.id)),
      history: state.history.filter((entry) => !ids.has(`${entry.FilePath}:${entry.DatasetName}`)),
    }));
    get().addToast("Finished uploads cleared", `${finished.length} item(s) removed from the queue.`);
  },

  async clearAll() {
    if (activeId) void api.cancelUpload(activeId);
    pendingIds = [];
    set({ uploads: [], history: await api.clearHistory() });
    get().addToast("Upload list cleared", "All uploads and saved history were removed.");
  },

  async saveSettings(patch) {
    const settings = { ...get().settings, ...patch };
    set({ settings });
    try {
      await api.saveSettings(settings);
      if (patch.Site && get().session) {
        set({ session: { ...get().session!, site: patch.Site } });
      }
    } catch (error) {
      get().addToast("Could not save settings", errorMessage(error));
    }
  },

  async copyLink(link) {
    await writeText(link).catch(() => undefined);
    get().addToast("Link copied", link);
  },

  async openLink(link) {
    try {
      await openUrl(link);
    } catch (error) {
      get().addToast("Could not open link", errorMessage(error));
    }
  },

  dismissSuccess() {
    set({ success: null });
  },

  uploadAnother() {
    set({ success: null, view: "uploader" });
    void get().openFilePicker();
  },

  addToast(title, message, link) {
    const toast: Toast = { id: newId(), title, message, link };
    set((state) => ({ toasts: [...state.toasts, toast] }));
    setTimeout(() => get().removeToast(toast.id), 6500);
  },

  removeToast(id) {
    set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) }));
  },
}));
