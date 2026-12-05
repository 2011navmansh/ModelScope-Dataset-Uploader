import { Channel, invoke } from "@tauri-apps/api/core";
import type {
  AuthSession,
  BatchFile,
  CloudDataset,
  DatasetLookup,
  DatasetStats,
  DiskUsage,
  HistoryEntry,
  SavedAccount,
  SavedDataset,
  Settings,
  UpdateInfo,
  UploadCheckpoint,
  UploadPlan,
  UploadProgressPayload,
} from "../types";

export const api = {
  validateToken: (token: string, site: string) =>
    invoke<AuthSession>("validate_token", { token, site }),

  getSettings: () => invoke<Settings>("get_settings"),
  saveSettings: (settings: Settings) => invoke<void>("save_settings", { settings }),

  getAccounts: () => invoke<SavedAccount[]>("get_accounts"),
  addAccount: (method: string, login: string, token: string, site: string) =>
    invoke<SavedAccount[]>("add_account", { method, login, token, site }),
  removeAccount: (token: string) => invoke<SavedAccount[]>("remove_account", { token }),

  getHistory: () => invoke<HistoryEntry[]>("get_history"),
  recordHistory: (entry: HistoryEntry) => invoke<HistoryEntry[]>("record_history", { entry }),
  removeHistory: (filePath: string, datasetName: string) =>
    invoke<HistoryEntry[]>("remove_history", { filePath, datasetName }),
  clearHistory: () => invoke<HistoryEntry[]>("clear_history"),

  listAccountDatasets: (params: { token: string; site: string; owner: string }) =>
    invoke<CloudDataset[]>("list_account_datasets", params),
  saveDatasets: (datasets: SavedDataset[]) => invoke<void>("save_datasets", { datasets }),

  getDatasets: () => invoke<SavedDataset[]>("get_datasets"),
  recordDataset: (dataset: SavedDataset) => invoke<SavedDataset[]>("record_dataset", { dataset }),

  createDataset: (params: {
    token: string;
    site: string;
    owner: string;
    name: string;
    license: string;
  }) => invoke<SavedDataset>("create_dataset", params),

  uploadFile: (params: {
    uploadId: string;
    token: string;
    site: string;
    owner: string;
    datasetName: string;
    filePath: string;
    fileName: string;
    channel: Channel<UploadProgressPayload>;
  }) => invoke<number>("upload_file", params),

  planUpload: (files: BatchFile[]) => invoke<UploadPlan>("plan_upload", { files }),

  uploadBatch: (params: {
    uploadId: string;
    token: string;
    site: string;
    owner: string;
    datasetName: string;
    files: BatchFile[];
    plan: UploadPlan;
    batchIndex: number;
    channel: Channel<UploadProgressPayload>;
  }) => invoke<number>("upload_batch", params),

  datasetStats: (params: {
    token: string;
    site: string;
    owner: string;
    datasetName: string;
  }) => invoke<DatasetStats>("dataset_stats", params),

  diskUsage: (paths: string[]) => invoke<DiskUsage>("disk_usage", { paths }),

  inspectDataset: (params: {
    token: string;
    site: string;
    owner: string;
    datasetName: string;
  }) => invoke<DatasetLookup>("inspect_dataset", params),

  appVersion: () => invoke<string>("app_version"),
  forceExit: () => invoke<void>("force_exit"),
  checkForUpdate: () => invoke<UpdateInfo>("check_for_update"),
  installUpdate: (info: UpdateInfo) => invoke<void>("download_and_install_update", { info }),

  getCheckpoints: () => invoke<UploadCheckpoint[]>("get_checkpoints"),
  clearCheckpoint: (key: string) => invoke<void>("clear_checkpoint", { key }),

  cancelUpload: (uploadId: string) => invoke<void>("cancel_upload", { uploadId }),
  fileInfo: (path: string) => invoke<[string, number]>("file_info", { path }),
  expandPaths: (paths: string[]) => invoke<string[]>("expand_paths", { paths }),
};

export function progressChannel(): Channel<UploadProgressPayload> {
  return new Channel<UploadProgressPayload>();
}
