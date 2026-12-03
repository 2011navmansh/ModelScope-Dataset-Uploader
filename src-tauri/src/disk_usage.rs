use std::{
    collections::HashMap,
    sync::{Mutex, OnceLock},
    time::{Duration, Instant},
};

use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiskUsage {
    pub drive: String,
    pub read_bytes_per_second: u64,
    pub total_read_bytes: u64,
    pub total_bytes: u64,
    pub free_bytes: u64,
    pub used_bytes: u64,
    pub used_percent: f64,
}

#[derive(Default)]
struct DriveStats {
    total: u64,
    rate: u64,
    last: u64,
}

struct Monitor {
    drives: HashMap<String, DriveStats>,
    tick: Instant,
}

static MONITOR: OnceLock<Mutex<Monitor>> = OnceLock::new();

fn monitor() -> &'static Mutex<Monitor> {
    MONITOR.get_or_init(|| {
        Mutex::new(Monitor {
            drives: HashMap::new(),
            tick: Instant::now(),
        })
    })
}

fn drive_of(path: &str) -> Option<String> {
    let value = path.replace('/', "\\");
    let bytes = value.as_bytes();
    if bytes.len() >= 2 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' {
        return Some(value[..2].to_ascii_uppercase());
    }
    if value.starts_with("\\\\") {
        let parts: Vec<&str> = value[2..].split('\\').filter(|part| !part.is_empty()).collect();
        if parts.len() >= 2 {
            return Some(format!("\\\\{}\\{}", parts[0], parts[1]));
        }
    }
    None
}

pub fn record_read(path: &str, bytes: usize) {
    if bytes == 0 {
        return;
    }
    if let Some(drive) = drive_of(path) {
        if let Ok(mut monitor) = monitor().lock() {
            let stats = monitor.drives.entry(drive).or_default();
            stats.total = stats.total.saturating_add(bytes as u64);
        }
    }
}

pub fn start_sampler() {
    let _ = std::thread::Builder::new()
        .name("msdu-disk-sampler".to_string())
        .spawn(|| loop {
            std::thread::sleep(Duration::from_secs(1));
            let Ok(mut monitor) = monitor().lock() else {
                continue;
            };
            let seconds = monitor.tick.elapsed().as_secs_f64().max(0.001);
            monitor.tick = Instant::now();
            for stats in monitor.drives.values_mut() {
                let delta = stats.total.saturating_sub(stats.last);
                stats.last = stats.total;
                stats.rate = (delta as f64 / seconds) as u64;
            }
        });
}

#[cfg(windows)]
#[link(name = "kernel32")]
extern "system" {
    fn GetDiskFreeSpaceExW(
        directory: *const u16,
        free_available: *mut u64,
        total: *mut u64,
        total_free: *mut u64,
    ) -> i32;
}

#[cfg(windows)]
fn capacity(drive: &str) -> (u64, u64) {
    use std::{ffi::OsString, os::windows::ffi::OsStrExt};

    let root = format!("{drive}\\");
    let wide: Vec<u16> = OsString::from(root)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let mut free: u64 = 0;
    let mut total: u64 = 0;
    let mut total_free: u64 = 0;
    let ok = unsafe { GetDiskFreeSpaceExW(wide.as_ptr(), &mut free, &mut total, &mut total_free) };
    if ok == 0 {
        (0, 0)
    } else {
        (total, free)
    }
}

#[cfg(not(windows))]
fn capacity(_drive: &str) -> (u64, u64) {
    (0, 0)
}

#[tauri::command]
pub fn disk_usage(paths: Vec<String>) -> Result<DiskUsage, String> {
    let drive = paths
        .iter()
        .find_map(|path| drive_of(path))
        .unwrap_or_default();
    let (total_read_bytes, read_bytes_per_second) = {
        let monitor = monitor().lock().map_err(|error| error.to_string())?;
        monitor
            .drives
            .get(&drive)
            .map(|stats| (stats.total, stats.rate))
            .unwrap_or((0, 0))
    };
    let (total_bytes, free_bytes) = if drive.is_empty() {
        (0, 0)
    } else {
        capacity(&drive)
    };
    let used_bytes = total_bytes.saturating_sub(free_bytes);
    let used_percent = if total_bytes == 0 {
        0.0
    } else {
        used_bytes as f64 * 100.0 / total_bytes as f64
    };

    Ok(DiskUsage {
        drive,
        read_bytes_per_second,
        total_read_bytes,
        total_bytes,
        free_bytes,
        used_bytes,
        used_percent,
    })
}
