mod batching;
mod commands;
mod disk_usage;
mod modelscope;
mod models;
mod persistence;
mod updates;

use std::sync::atomic::Ordering;

use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Manager,
};

use commands::{
    add_account, cancel_upload, clear_checkpoint, clear_history, create_dataset, dataset_stats,
    expand_paths, file_info, get_accounts, get_checkpoints, get_datasets, get_history, get_settings,
    inspect_dataset, list_account_datasets, save_datasets, plan_upload, record_dataset,
    record_history, remove_account, remove_history, save_settings, upload_batch, upload_file,
    validate_token, AppState,
};
use updates::{app_version, check_for_update, download_and_install_update};

fn show_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.maximize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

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
            disk_usage::disk_usage,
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
            updates::record_app_version(app.handle());
            disk_usage::start_sampler();

            let settings = persistence::load_settings(app.handle());
            if let Some(state) = app.try_state::<AppState>() {
                state
                    .speed_limit
                    .store(settings.effective_speed_limit(), Ordering::Relaxed);
            }
            if settings.run_as_admin && !commands::is_elevated() {
                commands::relaunch_as_admin(app.handle());
                return Ok(());
            }

            if let Some(window) = app.get_webview_window("main") {
                let _ = window.maximize();
                let _ = window.show();
                let handle = app.handle().clone();
                window.on_window_event(move |event| {
                    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                        if persistence::load_settings(&handle).close_to_tray {
                            api.prevent_close();
                            if let Some(window) = handle.get_webview_window("main") {
                                let _ = window.hide();
                            }
                        }
                    }
                });
            }

            let show_item = MenuItem::with_id(app, "show", "Show window", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &quit_item])?;
            let icon = app.default_window_icon().cloned();

            let mut builder = TrayIconBuilder::new()
                .tooltip("ModelScope Dataset Uploader")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "show" => show_main_window(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main_window(tray.app_handle());
                    }
                });
            if let Some(icon) = icon {
                builder = builder.icon(icon);
            }
            let tray = builder.build(app)?;
            app.manage(tray);

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running ModelScope Dataset Uploader");
}
