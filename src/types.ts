export type UploadStatus =
  | "queued"
  | "hashing"
  | "uploading"
  | "completed"
  | "canceled"
  | "paused"
  | "failed";

export type ViewId = "uploader" | "datasets" | "logs" | "bandwidth" | "settings";
export type UploadFilter = "all" | "active" | "finished";

export interface AuthSession {
  method: string;
  token: string;
  login: string;
  site: string;
}

export interface SavedAccount {
  Method: string;
  Login: string;
  Token: string;
  Site: string;
  AddedAt: string;
}

export interface Settings {
  RunAtStartup: boolean;
  MinimizeToTray: boolean;
  SpeedLimitEnabled: boolean;
  SpeedLimitKBps: number;
  Site: string;
  CommitCooldownSeconds: number;
  SpeedUnit: "bytes" | "bits";
}

export interface BatchFile {
  path: string;
  name: string;
  size: number;
}

export interface UploadPlan {
  totalFiles: number;
  totalSize: number;
  batchSize: number;
  maxBatchBytes: number;
  estimatedCommits: number;
  batches: number[][];
}

export interface UploadCheckpoint {
  key: string;
  owner: string;
  dataset: string;
  site: string;
  totalFiles: number;
  batchSize: number;
  batches: BatchFile[][];
  committedBatches: number[];
  updatedAt: string;
}

export interface HistoryEntry {
  FilePath: string;
  FileName: string;
  DatasetName: string;
  Namespace: string;
  Site: string;
  FileSizeBytes: number;
  Progress: number;
  Status: number;
  ErrorMessage: string;
  FinishedAt: string;
}

export interface SavedDataset {
  Id: string;
  Name: string;
  Owner: string;
  License: string;
  Url: string;
  Site: string;
  FileCount: number;
  TotalBytes: number;
  CreatedAt: string;
}

export interface DatasetStats {
  fileCount: number;
  totalBytes: number;
}

export interface DatasetSyncProgress {
  completed: number;
  total: number;
  phase: string;
}

export interface DiskUsage {
  drive: string;
  readBytesPerSecond: number;
  totalReadBytes: number;
  totalBytes: number;
  freeBytes: number;
  usedBytes: number;
  usedPercent: number;
}

export interface CloudDataset {
  id: string;
  name: string;
  owner: string;
  license: string;
  url: string;
  site: string;
  fileCount: number;
  totalBytes: number;
  createdAt: string;
}

export interface DatasetLookup {
  exists: boolean;
  id: string;
  name: string;
  owner: string;
  license: string;
  visibility: number;
  url: string;
}

export interface UpdateInfo {
  available: boolean;
  version: string;
  currentVersion: string;
  assetName: string;
  downloadUrl: string;
  updatedAt: string;
  size: number;
  notes: string;
  installedAt: string;
  releasedAt: string;
}

export interface UploadItem {
  id: string;
  filePath: string;
  fileName: string;
  fileSizeBytes: number;
  datasetName: string;
  namespace: string;
  license: string;
  site: string;
  progress: number;
  status: UploadStatus;
  bytesPerSecond: number;
  remainingBytes: number;
  etaSeconds: number;
  hashProgress: number;
  hashBytesPerSecond: number;
  hashEtaSeconds: number;
  activeFileName?: string;
  /** Backend phase while uploading: "committing" once blobs are done and only the commit is pending. */
  activePhase?: string;
  errorMessage: string;
  startedAt?: number;
  datasetUrl: string;
  /** Present for adaptive batch uploads; absent for legacy single-file jobs. */
  batchIndex?: number;
  batchCount?: number;
  batchFiles?: BatchFile[];
  allFiles?: BatchFile[];
  plan?: UploadPlan;
  checkpointKey?: string;
}

export interface UploadProgressPayload {
  uploadId: string;
  phase?: string;
  fileName?: string;
  progress: number;
  bytesPerSecond: number;
  remainingBytes: number;
  etaSeconds: number;
  cancelled: boolean;
}

export interface SetupFile {
  path: string;
  name: string;
  sizeText: string;
  sizeBytes: number;
}

export interface SuccessState {
  datasetName: string;
  namespace: string;
  url: string;
  fileName: string;
}

export interface Toast {
  id: string;
  title: string;
  message: string;
  link?: string;
}

export const STATUS_NUMBERS: Record<UploadStatus, number> = {
  queued: 0,
  uploading: 1,
  completed: 2,
  canceled: 3,
  paused: 4,
  failed: 5,
  hashing: 6,
};

export const STATUS_LABEL: Record<UploadStatus, string> = {
  queued: "Queued",
  uploading: "Uploading",
  completed: "Completed",
  canceled: "Canceled",
  paused: "Paused",
  failed: "Failed",
  hashing: "Hashing",
};

export const SITES = [{ label: "modelscope.ai", value: "https://www.modelscope.ai" }];
