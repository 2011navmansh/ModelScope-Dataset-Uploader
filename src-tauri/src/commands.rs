use std::{
    collections::HashMap,
    process::Command,
    sync::{
        atomic::{AtomicBool, AtomicI64, Ordering},
        Arc, Mutex,
    },
};

use tauri::{ipc::Channel, AppHandle, Manager, State};

use crate::{
    batching,
    modelscope,
    models::{
        AppSettings, AuthSession, BatchFile, CloudDataset, DatasetLookup, DatasetStats, SavedAccount,
        SavedDataset,
        UploadCheckpoint, UploadHistoryEntry, UploadPlan, UploadProgress,
    },
    persistence,
};

pub struct AppState {
    pub upload_cancellations: Mutex<HashMap<String, Arc<AtomicBool>>>,
    pub speed_limit: Arc<AtomicI64>,
}

impl AppState {
    pub fn new() -> Self {
        Self {
            upload_cancellations: Mutex::new(HashMap::new()),
            speed_limit: Arc::new(AtomicI64::new(0)),
        }
    }
}

#[cfg(windows)]
#[link(name = "shell32")]
extern "system" {
    fn IsUserAnAdmin() -> i32;
}

pub fn is_elevated() -> bool {
    #[cfg(windows)]
    {
        unsafe { IsUserAnAdmin() != 0 }
    }
    #[cfg(not(windows))]
    {
        true
    }
}

const CREATE_NO_WINDOW: u32 = 0x0800_0000;

pub fn relaunch_as_admin(app: &AppHandle) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        if let Ok(exe) = std::env::current_exe() {
            let path = exe.to_string_lossy().replace('\'', "''");
            let script = format!("Start-Process -FilePath '{}' -Verb RunAs", path);
            let _ = Command::new("powershell")
                .arg("-NoProfile")
                .arg("-WindowStyle")
                .arg("Hidden")
                .arg("-Command")
                .arg(script)
                .creation_flags(CREATE_NO_WINDOW)
                .spawn();
        }
        app.exit(0);
    }
    #[cfg(not(windows))]
    {
        let _ = app;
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

    let speed_limit = state.speed_limit.clone();
    let hashes = Arc::new(Mutex::new(persistence::load_hashes(&app)));

    let result = modelscope::upload_file(
        &upload_id,
        &token,
        &site,
        &owner,
        &dataset_name,
        &file_path,
        &file_name,
        &hashes,
        channel,
        speed_limit,
        cancel,
    )
    .await
    .map_err(clean);
    persistence::save_hashes(
        &app,
        &hashes.lock().map_err(|e| e.to_string())?.clone(),
    );

    state
        .upload_cancellations
        .lock()
        .map_err(|e| e.to_string())?
        .remove(&upload_id);
    result
}

/// Pre-upload scan: file count, total bytes, batch size and commit estimate.
#[tauri::command]
pub fn plan_upload(files: Vec<BatchFile>) -> Result<UploadPlan, String> {
    Ok(batching::plan_upload(&files))
}

#[allow(clippy::too_many_arguments)]
#[tauri::command]
pub async fn upload_batch(
    app: AppHandle,
    state: State<'_, AppState>,
    upload_id: String,
    token: String,
    site: String,
    owner: String,
    dataset_name: String,
    files: Vec<BatchFile>,
    plan: UploadPlan,
    batch_index: usize,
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
    let speed_limit = state.speed_limit.clone();
    let cooldown_seconds = settings.commit_cooldown_seconds.min(60);
    let hashes = Arc::new(Mutex::new(persistence::load_hashes(&app)));
    let key = persistence::checkpoint_key(&site, &owner, &dataset_name);

    let checkpoints = persistence::load_checkpoints(&app);
    let existing = checkpoints.iter().position(|item| item.key == key);
    let already_committed: Vec<String> = match existing {
        Some(position) => {
            let checkpoint = &checkpoints[position];
            checkpoint
                .committed_batches
                .iter()
                .filter_map(|index| checkpoint.batches.get(*index))
                .flatten()
                .map(|file| file.path.clone())
                .collect()
        }
        None => Vec::new(),
    };

    // Persist the plan before streaming so an interrupted first batch can
    // still be resumed after an app restart.
    if existing.is_none() {
        persistence::upsert_checkpoint(
            &app,
            UploadCheckpoint {
                key: key.clone(),
                owner: owner.clone(),
                dataset: dataset_name.clone(),
                site: site.clone(),
                total_files: plan.total_files,
                batch_size: plan.batch_size,
                batches: plan
                    .batches
                    .iter()
                    .map(|indices| {
                        indices
                            .iter()
                            .filter_map(|index| files.get(*index).cloned())
                            .collect()
                    })
                    .collect(),
                committed_batches: Vec::new(),
                updated_at: chrono::Utc::now().to_rfc3339(),
            },
        );
    }

    let result = modelscope::upload_batch(
        &upload_id,
        &token,
        &site,
        &owner,
        &dataset_name,
        &files,
        &plan,
        batch_index,
        cooldown_seconds,
        &already_committed,
        &hashes,
        channel,
        speed_limit,
        cancel,
    )
    .await
    .map_err(clean);
    persistence::save_hashes(
        &app,
        &hashes.lock().map_err(|e| e.to_string())?.clone(),
    );

    if result.is_ok() {
        persistence::mark_batch_committed(&app, &key, batch_index);
    }

    state
        .upload_cancellations
        .lock()
        .map_err(|e| e.to_string())?
        .remove(&upload_id);
    result
}

#[tauri::command]
pub fn get_checkpoints(app: AppHandle) -> Result<Vec<UploadCheckpoint>, String> {
    Ok(persistence::load_checkpoints(&app))
}

#[tauri::command]
pub fn clear_checkpoint(app: AppHandle, key: String) -> Result<(), String> {
    persistence::clear_checkpoint(&app, &key);
    Ok(())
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

/// Pulls all datasets from the signed-in ModelScope account.
#[tauri::command]
pub async fn list_account_datasets(
    token: String,
    site: String,
    owner: String,
) -> Result<Vec<CloudDataset>, String> {
    modelscope::list_account_datasets(&token, &site, &owner)
        .await
        .map_err(clean)
}

#[tauri::command]
pub fn save_datasets(app: AppHandle, datasets: Vec<SavedDataset>) -> Result<(), String> {
    persistence::save_datasets(&app, &datasets);
    Ok(())
}

/// Checks whether a dataset name already exists on ModelScope and reads its license.
#[tauri::command]
pub async fn inspect_dataset(
    token: String,
    site: String,
    owner: String,
    dataset_name: String,
) -> Result<DatasetLookup, String> {
    modelscope::inspect_dataset(&token, &site, &owner, &dataset_name)
        .await
        .map_err(clean)
}

/// Live file count and size for a dataset, read from the signed-in account.
#[tauri::command]
pub async fn dataset_stats(
    token: String,
    site: String,
    owner: String,
    dataset_name: String,
) -> Result<DatasetStats, String> {
    modelscope::dataset_stats(&token, &site, &owner, &dataset_name)
        .await
        .map_err(clean)
}

// ---------------------------------------------------------------------------
// Local settings, accounts and history
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn get_settings(app: AppHandle) -> Result<AppSettings, String> {
    Ok(persistence::load_settings(&app))
}

#[tauri::command]
pub fn save_settings(
    app: AppHandle,
    state: State<'_, AppState>,
    settings: AppSettings,
) -> Result<(), String> {
    persistence::save_settings(&app, &settings);
    state
        .speed_limit
        .store(settings.effective_speed_limit(), Ordering::Relaxed);
    if settings.run_as_admin && !is_elevated() {
        relaunch_as_admin(&app);
    }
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
