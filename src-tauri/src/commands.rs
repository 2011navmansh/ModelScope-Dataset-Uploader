use std::{
    collections::HashMap,
    sync::{atomic::AtomicBool, Arc, Mutex},
};

use tauri::{ipc::Channel, AppHandle, State};

use crate::{
    modelscope,
    models::{AppSettings, AuthSession, SavedAccount, SavedDataset, UploadHistoryEntry, UploadProgress},
    persistence,
};

pub struct AppState {
    pub upload_cancellations: Mutex<HashMap<String, Arc<AtomicBool>>>,
}

impl AppState {
    pub fn new() -> Self {
        Self {
            upload_cancellations: Mutex::new(HashMap::new()),
        }
    }
}

fn clean(error: String) -> String {
    modelscope::describe(&error)
}

#[tauri::command]
pub async fn validate_token(token: String, site: String) -> Result<AuthSession, String> {
    modelscope::whoami(&token, &site).await.map_err(clean)
}

#[tauri::command]
pub async fn create_dataset(
    token: String,
    site: String,
    owner: String,
    name: String,
    license: String,
) -> Result<SavedDataset, String> {
    modelscope::create_dataset(&token, &site, &owner, &name, &license)
        .await
        .map_err(clean)
}

#[allow(clippy::too_many_arguments)]
#[tauri::command]
pub async fn upload_file(
    app: AppHandle,
    state: State<'_, AppState>,
    upload_id: String,
    token: String,
    site: String,
    owner: String,
    dataset_name: String,
    file_path: String,
    file_name: String,
    channel: Channel<UploadProgress>,
) -> Result<u64, String> {
    let cancel = Arc::new(AtomicBool::new(false));
    {
        state
            .upload_cancellations
            .lock()
            .map_err(|e| e.to_string())?
            .insert(upload_id.clone(), cancel.clone());
    }

    let settings = persistence::load_settings(&app);
    let speed_limit = Arc::new(std::sync::atomic::AtomicI64::new(
        settings.effective_speed_limit(),
    ));

    let result = modelscope::upload_file(
        &upload_id,
        &token,
        &site,
        &owner,
        &dataset_name,
        &file_path,
        &file_name,
        channel,
        speed_limit,
        cancel,
    )
    .await
    .map_err(clean);

    state
        .upload_cancellations
        .lock()
        .map_err(|e| e.to_string())?
        .remove(&upload_id);
    result
}

#[tauri::command]
pub fn cancel_upload(state: State<'_, AppState>, upload_id: String) -> Result<(), String> {
    if let Some(cancel) = state
        .upload_cancellations
        .lock()
        .map_err(|e| e.to_string())?
        .get(&upload_id)
    {
        cancel.store(true, std::sync::atomic::Ordering::Relaxed);
    }
    Ok(())
}

#[tauri::command]
pub fn file_info(path: String) -> Result<(String, u64), String> {
    modelscope::file_info(&path)
}

#[tauri::command]
pub fn expand_paths(paths: Vec<String>) -> Result<Vec<String>, String> {
    modelscope::expand_paths(paths)
}

// ---------------------------------------------------------------------------
// Local settings, accounts and history
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn get_settings(app: AppHandle) -> Result<AppSettings, String> {
    Ok(persistence::load_settings(&app))
}

#[tauri::command]
pub fn save_settings(app: AppHandle, settings: AppSettings) -> Result<(), String> {
    persistence::save_settings(&app, &settings);
    Ok(())
}

#[tauri::command]
pub fn get_accounts(app: AppHandle) -> Result<Vec<SavedAccount>, String> {
    Ok(persistence::load_accounts(&app))
}

#[tauri::command]
pub fn add_account(
    app: AppHandle,
    method: String,
    login: String,
    token: String,
    site: String,
) -> Result<Vec<SavedAccount>, String> {
    let mut accounts = persistence::load_accounts(&app);
    accounts.retain(|account| account.token != token);
    accounts.insert(
        0,
        SavedAccount {
            method,
            login,
            token,
            site,
            added_at: chrono::Utc::now().to_rfc3339(),
        },
    );
    accounts.truncate(8);
    persistence::save_accounts(&app, &accounts);
    Ok(accounts)
}

#[tauri::command]
pub fn remove_account(app: AppHandle, token: String) -> Result<Vec<SavedAccount>, String> {
    let mut accounts = persistence::load_accounts(&app);
    accounts.retain(|account| account.token != token);
    persistence::save_accounts(&app, &accounts);
    Ok(accounts)
}

#[tauri::command]
pub fn get_history(app: AppHandle) -> Result<Vec<UploadHistoryEntry>, String> {
    Ok(persistence::load_history(&app))
}

#[tauri::command]
pub fn record_history(
    app: AppHandle,
    entry: UploadHistoryEntry,
) -> Result<Vec<UploadHistoryEntry>, String> {
    let mut history = persistence::load_history(&app);
    history.retain(|existing| {
        !(existing.file_path == entry.file_path && existing.dataset_name == entry.dataset_name)
    });
    history.push(entry);
    history.truncate(200);
    persistence::save_history(&app, &history);
    Ok(history)
}

#[tauri::command]
pub fn remove_history(
    app: AppHandle,
    file_path: String,
    dataset_name: String,
) -> Result<Vec<UploadHistoryEntry>, String> {
    let mut history = persistence::load_history(&app);
    history.retain(|entry| !(entry.file_path == file_path && entry.dataset_name == dataset_name));
    persistence::save_history(&app, &history);
    Ok(history)
}

#[tauri::command]
pub fn clear_history(app: AppHandle) -> Result<Vec<UploadHistoryEntry>, String> {
    persistence::save_history(&app, &[]);
    Ok(Vec::new())
}

#[tauri::command]
pub fn get_datasets(app: AppHandle) -> Result<Vec<SavedDataset>, String> {
    Ok(persistence::load_datasets(&app))
}

#[tauri::command]
pub fn record_dataset(app: AppHandle, dataset: SavedDataset) -> Result<Vec<SavedDataset>, String> {
    let mut datasets = persistence::load_datasets(&app);
    datasets.retain(|existing| existing.id != dataset.id);
    datasets.push(dataset);
    datasets.truncate(100);
    persistence::save_datasets(&app, &datasets);
    Ok(datasets)
}
