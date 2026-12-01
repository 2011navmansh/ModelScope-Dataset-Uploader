mod batching;
mod commands;
mod modelscope;
mod models;
mod persistence;
mod updates;

use tauri::Manager;

use commands::{
    add_account, cancel_upload, clear_checkpoint, clear_history, create_dataset, dataset_stats,
    expand_paths, file_info, get_accounts, get_checkpoints, get_datasets, get_history, get_settings,
    inspect_dataset, list_account_datasets, save_datasets,
    plan_upload, record_dataset, record_history, remove_account, remove_history, save_settings,
    upload_batch, upload_file, validate_token, AppState,
};
use updates::{app_version, check_for_update, download_and_install_update};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .manage(AppState::new())
        .invoke_handler(tauri::generate_handler![
            validate_token,
            create_dataset,
            plan_upload,
            upload_file,
            upload_batch,
            get_checkpoints,
            clear_checkpoint,
            cancel_upload,
            file_info,
            expand_paths,
            dataset_stats,
            get_settings,
            save_settings,
            get_accounts,
            add_account,
            remove_account,
            get_history,
            record_history,
            remove_history,
            clear_history,
            get_datasets,
            inspect_dataset,
            list_account_datasets,
            save_datasets,
            app_version,
            check_for_update,
            download_and_install_update,
            record_dataset
        ])
        .setup(|app| {
            updates::reset_data_on_version_change(app.handle());
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running ModelScope Dataset Uploader");
}
