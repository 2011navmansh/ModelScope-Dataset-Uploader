use std::path::PathBuf;

use serde::{de::DeserializeOwned, Serialize};
use tauri::{AppHandle, Manager};

use crate::models::{AppSettings, SavedAccount, SavedDataset, UploadHistoryEntry};

fn data_dir(app: &AppHandle) -> PathBuf {
    let dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir().join("ModelScopeDatasetUploader"));
    let _ = std::fs::create_dir_all(&dir);
    dir
}

fn load_json<T: DeserializeOwned>(app: &AppHandle, file_name: &str) -> Option<T> {
    let text = std::fs::read_to_string(data_dir(app).join(file_name)).ok()?;
    serde_json::from_str(&text).ok()
}

fn save_json<T: Serialize + ?Sized>(app: &AppHandle, file_name: &str, value: &T) {
    if let Ok(text) = serde_json::to_string_pretty(value) {
        let _ = std::fs::write(data_dir(app).join(file_name), text);
    }
}

pub fn load_accounts(app: &AppHandle) -> Vec<SavedAccount> {
    load_json(app, "accounts.json").unwrap_or_default()
}

pub fn save_accounts(app: &AppHandle, accounts: &[SavedAccount]) {
    save_json(app, "accounts.json", accounts);
}

pub fn load_settings(app: &AppHandle) -> AppSettings {
    load_json(app, "settings.json").unwrap_or_default()
}

pub fn save_settings(app: &AppHandle, settings: &AppSettings) {
    save_json(app, "settings.json", settings);
}

pub fn load_history(app: &AppHandle) -> Vec<UploadHistoryEntry> {
    load_json(app, "uploads.json").unwrap_or_default()
}

pub fn save_history(app: &AppHandle, entries: &[UploadHistoryEntry]) {
    save_json(app, "uploads.json", entries);
}

pub fn load_datasets(app: &AppHandle) -> Vec<SavedDataset> {
    load_json(app, "datasets.json").unwrap_or_default()
}

pub fn save_datasets(app: &AppHandle, datasets: &[SavedDataset]) {
    save_json(app, "datasets.json", datasets);
}
