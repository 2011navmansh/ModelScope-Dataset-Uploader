use std::{fs, path::PathBuf, process::Command};

use chrono::{DateTime, Utc};
use reqwest::header;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{AppHandle, Manager};

const RELEASES_API: &str =
    "https://api.github.com/repos/2011navmansh/ModelScope-Dataset-Uploader/releases/latest";
/// User-facing version shown in the UI (GitHub tag is `v2`).
pub const DISPLAY_VERSION: &str = "3.0.0";
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub available: bool,
    pub version: String,
    pub current_version: String,
    pub asset_name: String,
    pub download_url: String,
    pub updated_at: String,
    pub size: u64,
    pub notes: String,
    /// When this copy of the app was installed (exe creation time).
    pub installed_at: String,
    /// When the release asset on GitHub was last uploaded.
    pub released_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct InstalledRelease {
    version: String,
    asset_name: String,
    updated_at: String,
    size: u64,
    installed_at: String,
}

fn data_dir(app: &AppHandle) -> PathBuf {
    app.path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir().join("ModelScopeDatasetUploader"))
}

fn state_path(app: &AppHandle) -> PathBuf {
    let dir = data_dir(app);
    let _ = fs::create_dir_all(&dir);
    dir.join("update_state.json")
}

fn load_installed(app: &AppHandle) -> InstalledRelease {
    fs::read_to_string(state_path(app))
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default()
}

fn save_installed(app: &AppHandle, release: &InstalledRelease) {
    if let Ok(text) = serde_json::to_string_pretty(release) {
        let _ = fs::write(state_path(app), text);
    }
}

fn version_tuple(value: &str) -> (u64, u64, u64) {
    let cleaned = value.trim().trim_start_matches(['v', 'V']);
    let mut parts = cleaned.split('.');
    let number = |part: Option<&str>| -> u64 {
        part.unwrap_or("0")
            .chars()
            .take_while(|c| c.is_ascii_digit())
            .collect::<String>()
            .parse()
            .unwrap_or(0)
    };
    (
        number(parts.next()),
        number(parts.next()),
        number(parts.next()),
    )
}

/// The app's own install date, taken from the executable's creation time.
fn app_installed_at() -> String {
    std::env::current_exe()
        .ok()
        .and_then(|path| fs::metadata(path).ok())
        .and_then(|meta| meta.created().ok())
        .and_then(|time| {
            let date: DateTime<Utc> = time.into();
            Some(date.to_rfc3339())
        })
        .unwrap_or_else(|| Utc::now().to_rfc3339())
}

/// True when a GitHub asset was uploaded after this copy was installed.
fn uploaded_after_install(released_at: &str, installed_at: &str) -> bool {
    let released = released_at.parse::<DateTime<Utc>>().ok();
    let installed = installed_at.parse::<DateTime<Utc>>().ok();
    match (released, installed) {
        (Some(released), Some(installed)) => released > installed,
        _ => false,
    }
}

fn pick_asset(assets: &[Value]) -> Option<(String, String, String, u64)> {
    let executables: Vec<&Value> = assets
        .iter()
        .filter(|asset| {
            asset
                .get("name")
                .and_then(|value| value.as_str())
                .map(|name| name.to_ascii_lowercase().ends_with(".exe"))
                .unwrap_or(false)
        })
        .collect();
    let installer = executables
        .iter()
        .copied()
        .find(|asset| {
            asset
                .get("name")
                .and_then(|value| value.as_str())
                .map(|name| name.to_ascii_lowercase().contains("setup"))
                .unwrap_or(false)
        })
        .or_else(|| executables.first().copied())?;
    Some((
        installer.get("name")?.as_str()?.to_string(),
        installer.get("browser_download_url")?.as_str()?.to_string(),
        installer
            .get("updated_at")
            .and_then(|value| value.as_str())
            .unwrap_or("")
            .to_string(),
        installer
            .get("size")
            .and_then(|value| value.as_u64())
            .unwrap_or(0),
    ))
}

/// Checks the public GitHub release feed. An update is reported when the tag
/// is newer, or when the NSIS asset of the current tag was replaced.
#[tauri::command]
pub async fn check_for_update(app: AppHandle) -> Result<UpdateInfo, String> {
    let client = reqwest::Client::builder()
        .user_agent("ModelScopeDatasetUploader/1.0")
        .timeout(std::time::Duration::from_secs(20))
        .build()
        .map_err(|e| e.to_string())?;
    let response = client
        .get(RELEASES_API)
        .header(header::ACCEPT, "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("Could not reach GitHub: {}", e))?;
    if !response.status().is_success() {
        return Err(format!("GitHub releases check failed ({})", response.status()));
    }
    let body: Value = response
        .json()
        .await
        .map_err(|e| format!("Invalid GitHub response: {}", e))?;

    let current = env!("CARGO_PKG_VERSION").to_string();
    let version = body
        .get("tag_name")
        .and_then(|value| value.as_str())
        .unwrap_or("")
        .trim_start_matches(['v', 'V'])
        .to_string();
    let assets = body
        .get("assets")
        .and_then(|value| value.as_array())
        .cloned()
        .unwrap_or_default();
    let (asset_name, download_url, updated_at, size) = pick_asset(&assets)
        .ok_or_else(|| "The latest release has no Windows installer asset".to_string())?;
    let notes = body
        .get("body")
        .and_then(|value| value.as_str())
        .unwrap_or("")
        .chars()
        .take(500)
        .collect();

    let installed = load_installed(&app);
    let installed_at = if installed.installed_at.is_empty() {
        app_installed_at()
    } else {
        installed.installed_at.clone()
    };

    // Compare against the release we actually installed, not the compiled
    // version — a `v2` tag can still be built from a binary that reports 1.0.0.
    let baseline = if installed.version.is_empty() {
        current.clone()
    } else {
        installed.version.clone()
    };
    let signature_same = installed.version == version
        && installed.asset_name == asset_name
        && installed.updated_at == updated_at
        && installed.size == size;
    let newer = version_tuple(&version) > version_tuple(&baseline);
    let replaced = installed.version == version && !signature_same;
    let newer_file = uploaded_after_install(&updated_at, &installed_at);
    let available = if signature_same {
        false
    } else {
        newer || replaced || newer_file
    };

    if installed.version.is_empty() {
        save_installed(
            &app,
            &InstalledRelease {
                version: current.clone(),
                asset_name: String::new(),
                updated_at: String::new(),
                size: 0,
                installed_at: installed_at.clone(),
            },
        );
    }

    Ok(UpdateInfo {
        available,
        version,
        current_version: DISPLAY_VERSION.to_string(),
        asset_name,
        download_url,
        updated_at: updated_at.clone(),
        size,
        notes,
        installed_at,
        released_at: updated_at,
    })
}

#[tauri::command]
pub fn app_version() -> String {
    DISPLAY_VERSION.to_string()
}

/// Every version change starts clean: saved tokens, settings, transfer
/// history, datasets and batch checkpoints are removed before the new build
/// is used. The updater's own state is kept so it does not re-offer the same
/// release.
pub fn reset_data_on_version_change(app: &AppHandle) {
    let dir = data_dir(app);
    let marker = dir.join("app_version.txt");
    let current = env!("CARGO_PKG_VERSION");
    let previous = fs::read_to_string(&marker).ok();
    if previous.as_deref() == Some(current) {
        return;
    }
    for name in [
        "accounts.json",
        "settings.json",
        "uploads.json",
        "datasets.json",
        "checkpoints.json",
        "hashes.json",
    ] {
        let _ = fs::remove_file(dir.join(name));
    }
    let _ = fs::write(&marker, current);
}

fn powershell_quote(value: &str) -> String {
    value.replace('\'', "''")
}

/// Downloads the NSIS installer, then starts a detached helper that waits for
/// this process to exit, installs silently, and relaunches the application.
#[tauri::command]
pub async fn download_and_install_update(app: AppHandle, info: UpdateInfo) -> Result<(), String> {
    let client = reqwest::Client::builder()
        .user_agent("ModelScopeDatasetUploader/1.0")
        .timeout(std::time::Duration::from_secs(900))
        .build()
        .map_err(|e| e.to_string())?;
    let response = client
        .get(&info.download_url)
        .send()
        .await
        .map_err(|e| format!("Download failed: {}", e))?;
    if !response.status().is_success() {
        return Err(format!("Download failed ({})", response.status()));
    }
    let bytes = response
        .bytes()
        .await
        .map_err(|e| format!("Could not read installer: {}", e))?;

    let folder = std::env::temp_dir().join("msdu-updates");
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let installer = folder.join(&info.asset_name);
    fs::write(&installer, &bytes).map_err(|e| e.to_string())?;

    // Wipe local auth/data before the new version is launched. Keep the
    // updater state so it does not immediately offer this release again.
    for name in [
        "accounts.json",
        "settings.json",
        "uploads.json",
        "datasets.json",
        "checkpoints.json",
        "hashes.json",
    ] {
        let _ = fs::remove_file(data_dir(&app).join(name));
    }

    save_installed(
        &app,
        &InstalledRelease {
            version: info.version.clone(),
            asset_name: info.asset_name.clone(),
            updated_at: info.updated_at.clone(),
            size: info.size,
            installed_at: chrono::Utc::now().to_rfc3339(),
        },
    );

    let app_name = "ModelScope Dataset Uploader";
    let exe_name = format!("{}.exe", app_name);
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Some(local) = std::env::var_os("LOCALAPPDATA") {
        candidates.push(
            PathBuf::from(local)
                .join("Programs")
                .join(app_name)
                .join(&exe_name),
        );
    }
    for variable in ["ProgramFiles", "ProgramFiles(x86)"] {
        if let Some(root) = std::env::var_os(variable) {
            candidates.push(PathBuf::from(root).join(app_name).join(&exe_name));
        }
    }
    if let Ok(current) = std::env::current_exe() {
        candidates.push(current);
    }
    let paths = candidates
        .iter()
        .map(|path| format!("'{}'", powershell_quote(&path.to_string_lossy())))
        .collect::<Vec<_>>()
        .join(", ");

    let script_path = folder.join("install-update.ps1");
    let script = format!(
        "$ErrorActionPreference = 'SilentlyContinue'\n\
         $targetPid = {}\n\
         for ($i = 0; $i -lt 240; $i++) {{ if (-not (Get-Process -Id $targetPid -ErrorAction SilentlyContinue)) {{ break }}; Start-Sleep -Milliseconds 250 }}\n\
         Start-Process -FilePath '{}' -ArgumentList '/S' -Wait\n\
         foreach ($candidate in @({})) {{ if (Test-Path $candidate) {{ Start-Process -FilePath $candidate; break }} }}\n",
        std::process::id(),
        powershell_quote(&installer.to_string_lossy()),
        paths,
    );
    fs::write(&script_path, script).map_err(|e| e.to_string())?;

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        Command::new("powershell")
            .arg("-NoProfile")
            .arg("-WindowStyle")
            .arg("Hidden")
            .arg("-File")
            .arg(&script_path)
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| format!("Could not start updater: {}", e))?;
    }
    #[cfg(not(windows))]
    {
        Command::new("pwsh")
            .arg("-NoProfile")
            .arg("-File")
            .arg(&script_path)
            .spawn()
            .map_err(|e| format!("Could not start updater: {}", e))?;
    }

    // The detached helper waits for this PID to disappear before installing.
    app.exit(0);
    Ok(())
}
