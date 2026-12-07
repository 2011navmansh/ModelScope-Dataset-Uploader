use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthSession {
    pub method: String,
    pub token: String,
    pub login: String,
    pub site: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SavedAccount {
    #[serde(rename = "Method")]
    pub method: String,
    #[serde(rename = "Login")]
    pub login: String,
    #[serde(rename = "Token")]
    pub token: String,
    #[serde(rename = "Site")]
    pub site: String,
    #[serde(rename = "AddedAt")]
    pub added_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppSettings {
    #[serde(rename = "RunAtStartup", default)]
    pub run_at_startup: bool,
    #[serde(rename = "MinimizeToTray", default)]
    pub minimize_to_tray: bool,
    #[serde(rename = "SpeedLimitEnabled", default)]
    pub speed_limit_enabled: bool,
    #[serde(rename = "SpeedLimitKBps", default = "default_speed_limit")]
    pub speed_limit_kbps: f64,
    #[serde(rename = "Site", default = "default_site")]
    pub site: String,
    #[serde(rename = "CommitCooldownSeconds", default = "default_cooldown")]
    pub commit_cooldown_seconds: u64,
    #[serde(rename = "SpeedUnit", default = "default_speed_unit")]
    pub speed_unit: String,
}

fn default_speed_limit() -> f64 {
    1024.0
}

fn default_cooldown() -> u64 {
    1
}

pub fn default_speed_unit() -> String {
    "bytes".to_string()
}

pub fn default_site() -> String {
    "https://www.modelscope.ai".to_string()
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            run_at_startup: false,
            minimize_to_tray: false,
            speed_limit_enabled: false,
            speed_limit_kbps: default_speed_limit(),
            site: default_site(),
            commit_cooldown_seconds: default_cooldown(),
            speed_unit: default_speed_unit(),
        }
    }
}

impl AppSettings {
    pub fn effective_speed_limit(&self) -> i64 {
        if self.speed_limit_enabled && self.speed_limit_kbps.is_finite() && self.speed_limit_kbps > 0.0 {
            (self.speed_limit_kbps * 1024.0).round() as i64
        } else {
            0
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UploadHistoryEntry {
    #[serde(rename = "FilePath")]
    pub file_path: String,
    #[serde(rename = "FileName")]
    pub file_name: String,
    #[serde(rename = "DatasetName")]
    pub dataset_name: String,
    #[serde(rename = "Namespace")]
    pub namespace: String,
    #[serde(rename = "Site")]
    pub site: String,
    #[serde(rename = "FileSizeBytes")]
    pub file_size_bytes: u64,
    #[serde(rename = "Progress")]
    pub progress: f64,
    #[serde(rename = "Status")]
    pub status: i32,
    #[serde(rename = "ErrorMessage")]
    pub error_message: String,
    #[serde(rename = "FinishedAt")]
    pub finished_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SavedDataset {
    #[serde(rename = "Id")]
    pub id: String,
    #[serde(rename = "Name")]
    pub name: String,
    #[serde(rename = "Owner")]
    pub owner: String,
    #[serde(rename = "License")]
    pub license: String,
    #[serde(rename = "Url")]
    pub url: String,
    #[serde(rename = "Site")]
    pub site: String,
    #[serde(rename = "FileCount")]
    pub file_count: u64,
    #[serde(rename = "TotalBytes", default)]
    pub total_bytes: u64,
    #[serde(rename = "CreatedAt")]
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DatasetStats {
    pub file_count: u64,
    pub total_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HashEntry {
    pub size: u64,
    pub modified: i64,
    pub sha256: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CloudDataset {
    pub id: String,
    pub name: String,
    pub owner: String,
    pub license: String,
    pub url: String,
    pub site: String,
    pub file_count: u64,
    pub total_bytes: u64,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DatasetSyncProgress {
    pub completed: usize,
    pub total: usize,
    pub phase: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DatasetLookup {
    pub exists: bool,
    pub id: String,
    pub name: String,
    pub owner: String,
    pub license: String,
    pub visibility: i64,
    pub url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BatchFile {
    pub path: String,
    pub name: String,
    pub size: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UploadPlan {
    pub total_files: usize,
    pub total_size: u64,
    pub batch_size: usize,
    pub max_batch_bytes: u64,
    pub estimated_commits: usize,
    /// Indices into the scanned file list, in upload order.
    pub batches: Vec<Vec<usize>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UploadCheckpoint {
    pub key: String,
    pub owner: String,
    pub dataset: String,
    pub site: String,
    pub total_files: usize,
    pub batch_size: usize,
    pub batches: Vec<Vec<BatchFile>>,
    pub committed_batches: Vec<usize>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UploadProgress {
    #[serde(rename = "uploadId")]
    pub upload_id: String,
    pub phase: String,
    #[serde(rename = "fileName")]
    pub file_name: String,
    pub progress: f64,
    #[serde(rename = "bytesPerSecond")]
    pub bytes_per_second: f64,
    #[serde(rename = "remainingBytes")]
    pub remaining_bytes: u64,
    #[serde(rename = "etaSeconds")]
    pub eta_seconds: f64,
    pub cancelled: bool,
}
