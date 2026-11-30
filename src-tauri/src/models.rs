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
    #[serde(rename = "CloseToTray", default)]
    pub close_to_tray: bool,
    #[serde(rename = "SpeedLimitEnabled", default)]
    pub speed_limit_enabled: bool,
    #[serde(rename = "SpeedLimitKBps", default = "default_speed_limit")]
    pub speed_limit_kbps: u64,
    #[serde(rename = "Site", default = "default_site")]
    pub site: String,
}

fn default_speed_limit() -> u64 {
    1024
}

pub fn default_site() -> String {
    "https://www.modelscope.ai".to_string()
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            run_at_startup: false,
            minimize_to_tray: false,
            close_to_tray: false,
            speed_limit_enabled: false,
            speed_limit_kbps: default_speed_limit(),
            site: default_site(),
        }
    }
}

impl AppSettings {
    pub fn effective_speed_limit(&self) -> i64 {
        if self.speed_limit_enabled {
            (self.speed_limit_kbps.saturating_mul(1024)) as i64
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
    #[serde(rename = "CreatedAt")]
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UploadProgress {
    #[serde(rename = "uploadId")]
    pub upload_id: String,
    pub progress: f64,
    #[serde(rename = "bytesPerSecond")]
    pub bytes_per_second: f64,
    #[serde(rename = "remainingBytes")]
    pub remaining_bytes: u64,
    #[serde(rename = "etaSeconds")]
    pub eta_seconds: f64,
    pub cancelled: bool,
}
