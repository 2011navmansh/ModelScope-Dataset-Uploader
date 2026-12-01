use std::{collections::HashMap, path::PathBuf};

use serde::{de::DeserializeOwned, Serialize};
use tauri::{AppHandle, Manager};

use crate::models::{
    AppSettings, HashEntry, SavedAccount, SavedDataset, UploadCheckpoint, UploadHistoryEntry,
};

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

// ---------------------------------------------------------------------------
// Batch commit checkpoints
// ---------------------------------------------------------------------------

pub fn checkpoint_key(site: &str, owner: &str, dataset: &str) -> String {
    format!("{}|{}|{}", site.trim_end_matches('/'), owner, dataset)
}

pub fn load_hashes(app: &AppHandle) -> HashMap<String, HashEntry> {
    load_json(app, "hashes.json").unwrap_or_default()
}

pub fn save_hashes(app: &AppHandle, hashes: &HashMap<String, HashEntry>) {
    save_json(app, "hashes.json", hashes);
}

pub fn load_checkpoints(app: &AppHandle) -> Vec<UploadCheckpoint> {
    load_json(app, "checkpoints.json").unwrap_or_default()
}

pub fn save_checkpoints(app: &AppHandle, checkpoints: &[UploadCheckpoint]) {
    save_json(app, "checkpoints.json", checkpoints);
}

pub fn upsert_checkpoint(app: &AppHandle, checkpoint: UploadCheckpoint) {
    let mut checkpoints = load_checkpoints(app);
    if let Some(existing) = checkpoints.iter_mut().find(|item| item.key == checkpoint.key) {
        *existing = checkpoint;
    } else {
        checkpoints.push(checkpoint);
    }
    save_checkpoints(app, &checkpoints);
}

/// Marks a batch as committed. Used after the single commit request succeeds,
/// so a retry or an app restart never re-commits the same files.
pub fn mark_batch_committed(app: &AppHandle, key: &str, batch_index: usize) {
    let mut checkpoints = load_checkpoints(app);
    if let Some(checkpoint) = checkpoints.iter_mut().find(|item| item.key == key) {
        if !checkpoint.committed_batches.contains(&batch_index) {
            checkpoint.committed_batches.push(batch_index);
            checkpoint.committed_batches.sort_unstable();
        }
        checkpoint.updated_at = chrono::Utc::now().to_rfc3339();
        save_checkpoints(app, &checkpoints);
    }
}

pub fn clear_checkpoint(app: &AppHandle, key: &str) {
    let mut checkpoints = load_checkpoints(app);
    checkpoints.retain(|item| item.key != key);
    save_checkpoints(app, &checkpoints);
}
