use std::{
    collections::HashMap,
    path::Path,
    sync::{
        atomic::{AtomicBool, AtomicI64, Ordering},
        Arc, Mutex, OnceLock,
    },
    time::{Duration, Instant},
};

use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use chrono::Utc;
use futures_util::stream;
use reqwest::{header, Body, Client, Response, Url};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use tauri::ipc::Channel;
use tokio::io::AsyncReadExt;

use crate::models::{
    AuthSession, BatchFile, CloudDataset, DatasetLookup, DatasetStats, HashEntry, SavedDataset,
    UploadPlan, UploadProgress,
};

type HashCache = Arc<Mutex<HashMap<String, HashEntry>>>;

const CHUNK_SIZE: usize = 4 * 1024 * 1024;
const HASH_BUFFER_SIZE: usize = 4 * 1024 * 1024;
const FILE_FLAG_SEQUENTIAL_SCAN: u32 = 0x0800_0000;
const PROGRESS_INTERVAL: f64 = 1.0;
/// Per-attempt cap for commit requests. The shared API client allows 3600s
/// (for slow reads), which made a stalled commit hang at 100% for up to an
/// hour with no way for pause/cancel to interrupt it.
const COMMIT_TIMEOUT: Duration = Duration::from_secs(120);
const LFS_FORCE_THRESHOLD: u64 = 64 * 1024;

/// Suffixes the official SDK treats as LFS objects for datasets.
const DATASET_LFS_SUFFIX: &[&str] = &[
    "7z", "aac", "arrow", "audio", "bmp", "bin", "bz2", "flac", "ftz", "gif", "gz", "h5", "jack",
    "jpeg", "jpg", "png", "jsonl", "joblib", "lz4", "msgpack", "npy", "npz", "ot", "parquet", "pb",
    "pickle", "pcm", "pkl", "raw", "rar", "sam", "tar", "tgz", "wasm", "wav", "webm", "webp", "zip",
    "zst", "tiff", "mp3", "mp4", "ogg", "csv", "tsv", "feather", "safetensors",
];

pub fn normalize_site(site: &str) -> Result<String, String> {
    let trimmed = site.trim().trim_end_matches('/');
    if trimmed.is_empty() {
        return Err("ModelScope site is empty".to_string());
    }
    let parsed = Url::parse(trimmed).map_err(|e| format!("Invalid ModelScope site: {}", e))?;
    if parsed.scheme() != "http" && parsed.scheme() != "https" {
        return Err("ModelScope site must use http or https".to_string());
    }
    Ok(trimmed.to_string())
}

fn api_client(token: &str) -> Result<Client, String> {
    let mut headers = header::HeaderMap::new();
    headers.insert(
        header::USER_AGENT,
        header::HeaderValue::from_static("modelscope/1.34.0; ModelScopeDatasetUploader/1.0"),
    );
    headers.insert(
        header::ACCEPT,
        header::HeaderValue::from_static("application/json"),
    );
    headers.insert(
        header::AUTHORIZATION,
        header::HeaderValue::from_str(&format!("Bearer {}", token))
            .map_err(|e| format!("Invalid token header: {}", e))?,
    );
    // The legacy /api/v1 file endpoints use a session cookie rather than bearer auth.
    headers.insert(
        "Cookie",
        header::HeaderValue::from_str(&format!("m_session_id={}", token))
            .map_err(|e| format!("Invalid cookie header: {}", e))?,
    );
    Client::builder()
        .default_headers(headers)
        .timeout(Duration::from_secs(3600))
        .build()
        .map_err(|e| e.to_string())
}

fn message_from(body: &Value) -> String {
    for key in ["message", "Message", "error_description", "error", "msg", "code", "Code"] {
        if let Some(value) = body.get(key).and_then(|v| v.as_str()) {
            if !value.is_empty() {
                return value.to_string();
            }
        }
    }
    String::new()
}

/// Unwraps both the new (`success`/`data`) and legacy (`Success`/`Data`) envelopes.
fn envelope(body: &Value, action: &str) -> Result<Value, String> {
    if body.get("success") == Some(&Value::Bool(false))
        || body.get("Success") == Some(&Value::Bool(false))
    {
        let message = message_from(body);
        return Err(format!(
            "{} failed: {}",
            action,
            if message.is_empty() { "unknown API error".to_string() } else { message }
        ));
    }
    if let Some(data) = body.get("data") {
        return Ok(data.clone());
    }
    if let Some(data) = body.get("Data") {
        return Ok(data.clone());
    }
    Ok(body.clone())
}

async fn ensure(response: Response, action: &str) -> Result<Response, String> {
    if response.status().is_success() {
        return Ok(response);
    }
    let status = response.status();
    let text = response.text().await.unwrap_or_default();
    let message = serde_json::from_str::<Value>(&text)
        .ok()
        .map(|value| message_from(&value))
        .filter(|value| !value.is_empty())
        .unwrap_or(text);
    let message: String = message.chars().take(500).collect();
    Err(format!("{} failed ({}): {}", action, status, message))
}

async fn ensure_json(response: Response, action: &str) -> Result<Value, String> {
    let response = ensure(response, action).await?;
    response
        .json::<Value>()
        .await
        .map_err(|e| format!("{}: invalid JSON response: {}", action, e))
}

fn emit(
    channel: &Channel<UploadProgress>,
    upload_id: &str,
    progress: f64,
    bytes_per_second: f64,
    remaining: u64,
    eta: f64,
    cancelled: bool,
) {
    emit_phase(
        channel,
        upload_id,
        "uploading",
        "",
        progress,
        bytes_per_second,
        remaining,
        eta,
        cancelled,
    );
}

fn emit_phase(
    channel: &Channel<UploadProgress>,
    upload_id: &str,
    phase: &str,
    file_name: &str,
    progress: f64,
    bytes_per_second: f64,
    remaining: u64,
    eta: f64,
    cancelled: bool,
) {
    let _ = channel.send(UploadProgress {
        upload_id: upload_id.to_string(),
        phase: phase.to_string(),
        file_name: file_name.to_string(),
        progress,
        bytes_per_second,
        remaining_bytes: remaining,
        eta_seconds: eta,
        cancelled,
    });
}

fn short_error(message: &str) -> String {
    message.chars().take(800).collect()
}

// ---------------------------------------------------------------------------
// Authentication
// ---------------------------------------------------------------------------

pub async fn whoami(token: &str, site: &str) -> Result<AuthSession, String> {
    let base = normalize_site(site)?;
    let token = token.trim();
    if token.is_empty() {
        return Err("Token is empty".to_string());
    }
    let client = api_client(token)?;
    let response = client
        .get(format!("{}/openapi/v1/users/me", base))
        .send()
        .await
        .map_err(|e| format!("Could not reach ModelScope: {}", e))?;
    let body = ensure_json(response, "Token validation").await?;
    let data = envelope(&body, "Token validation")?;
    let login = data
        .get("username")
        .or_else(|| data.get("user_name"))
        .or_else(|| data.get("login"))
        .or_else(|| data.get("name"))
        .and_then(|value| value.as_str())
        .unwrap_or("")
        .to_string();
    if login.is_empty() {
        return Err("ModelScope did not return a username for this token".to_string());
    }
    Ok(AuthSession {
        method: "token".to_string(),
        token: token.to_string(),
        login,
        site: base,
    })
}

// ---------------------------------------------------------------------------
// Dataset creation
// ---------------------------------------------------------------------------

pub async fn create_dataset(
    token: &str,
    site: &str,
    owner: &str,
    name: &str,
    license: &str,
) -> Result<SavedDataset, String> {
    let base = normalize_site(site)?;
    let client = api_client(token)?;
    let name = name.trim();
    if name.is_empty()
        || name.len() > 128
        || !name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_')
    {
        return Err("Dataset name may only contain letters, digits, dot, dash and underscore (max 128)".to_string());
    }

    let payload = json!({
        "owner": owner,
        "repo_name": name,
        "visibility": "public",
        "license": license,
        "description": "Created with ModelScope Dataset Uploader"
    });

    let response = client
        .post(format!("{}/openapi/v1/datasets", base))
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("Could not reach ModelScope: {}", e))?;

    let body = match ensure_json(response, "Create dataset").await {
        Ok(body) => body,
        Err(primary) => {
            // Some licenses are only accepted by the legacy PascalCase endpoint.
            let legacy = json!({
                "Owner": owner,
                "Name": name,
                "Visibility": 5,
                "License": license
            });
            let fallback = client
                .post(format!("{}/api/v1/datasets", base))
                .json(&legacy)
                .send()
                .await
                .map_err(|e| format!("{}; legacy fallback failed: {}", primary, e))?;
            ensure_json(fallback, "Create dataset (legacy)")
                .await
                .map_err(|e| format!("{}; legacy fallback: {}", primary, e))?
        }
    };

    let data = envelope(&body, "Create dataset")?;
    let owner_value = data
        .get("owner")
        .or_else(|| data.get("Owner"))
        .and_then(|v| v.as_str())
        .unwrap_or(owner)
        .to_string();
    let name_value = data
        .get("repo_name")
        .or_else(|| data.get("RepoName"))
        .or_else(|| data.get("Name"))
        .and_then(|v| v.as_str())
        .unwrap_or(name)
        .to_string();
    let id = data
        .get("id")
        .or_else(|| data.get("Id"))
        .and_then(|v| v.as_str())
        .map(str::to_string)
        .unwrap_or_else(|| format!("{}/{}", owner_value, name_value));
    // Open straight into the "Files and versions" tab instead of the overview.
    let url = format!("{}/datasets/{}/{}/files", base, owner_value, name_value);

    Ok(SavedDataset {
        id,
        name: name_value,
        owner: owner_value,
        license: license.to_string(),
        url,
        site: base,
        file_count: 0,
        total_bytes: 0,
        created_at: Utc::now().to_rfc3339(),
    })
}

// ---------------------------------------------------------------------------
// Upload helpers
// ---------------------------------------------------------------------------

fn uses_lfs(file_name: &str, size: u64) -> bool {
    if size > LFS_FORCE_THRESHOLD {
        return true;
    }
    let extension = Path::new(file_name)
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    DATASET_LFS_SUFFIX.contains(&extension.as_str())
}

#[cfg(windows)]
fn open_read_file(path: &str) -> std::io::Result<std::fs::File> {
    use std::os::windows::fs::OpenOptionsExt;
    std::fs::OpenOptions::new()
        .read(true)
        .custom_flags(FILE_FLAG_SEQUENTIAL_SCAN)
        .open(path)
}

#[cfg(not(windows))]
fn open_read_file(path: &str) -> std::io::Result<std::fs::File> {
    std::fs::File::open(path)
}

#[cfg(windows)]
async fn open_stream_file(path: &str) -> std::io::Result<tokio::fs::File> {
    let mut options = tokio::fs::OpenOptions::new();
    options.read(true).custom_flags(FILE_FLAG_SEQUENTIAL_SCAN);
    options.open(path).await
}

#[cfg(not(windows))]
async fn open_stream_file(path: &str) -> std::io::Result<tokio::fs::File> {
    tokio::fs::File::open(path).await
}

async fn compute_sha256(
    path: &str,
    channel: Option<&Channel<UploadProgress>>,
    upload_id: &str,
    file_name: &str,
) -> Result<String, String> {
    let path = path.to_string();
    let channel = channel.cloned();
    let id = upload_id.to_string();
    let name = file_name.to_string();
    tokio::task::spawn_blocking(move || {
        use std::io::Read;
        let mut file = open_read_file(&path)
            .map_err(|e| format!("Could not open {}: {}", path, e))?;
        let total = file.metadata().map(|meta| meta.len()).unwrap_or(0);
        let mut hasher = Sha256::new();
        let mut buffer = vec![0u8; HASH_BUFFER_SIZE];
        let mut hashed: u64 = 0;
        let mut window: u64 = 0;
        let mut last_report = Instant::now();
        if let Some(channel) = &channel {
            emit_phase(channel, &id, "hashing", &name, 0.0, 0.0, total, 0.0, false);
        }
        loop {
            let read = file.read(&mut buffer).map_err(|e| e.to_string())?;
            if read == 0 {
                break;
            }
            hashed = hashed.saturating_add(read as u64);
            window = window.saturating_add(read as u64);
            crate::disk_usage::record_read(&path, read);
            hasher.update(&buffer[..read]);

            let now = Instant::now();
            let seconds = now.duration_since(last_report).as_secs_f64();
            if seconds >= PROGRESS_INTERVAL || hashed >= total {
                if let Some(channel) = &channel {
                    let bytes_per_second = if seconds > 0.0 { window as f64 / seconds } else { 0.0 };
                    let remaining = total.saturating_sub(hashed);
                    emit_phase(
                        channel,
                        &id,
                        "hashing",
                        &name,
                        hashed as f64 * 100.0 / total.max(1) as f64,
                        bytes_per_second,
                        remaining,
                        if bytes_per_second > 0.0 { remaining as f64 / bytes_per_second } else { 0.0 },
                        false,
                    );
                }
                last_report = now;
                window = 0;
            }
        }
        if let Some(channel) = &channel {
            emit_phase(channel, &id, "hashing", &name, 100.0, 0.0, 0, 0.0, false);
        }
        Ok(format!("{:x}", hasher.finalize()))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Returns the cached SHA-256 when path, size and modified time are unchanged.
/// Otherwise hashes the file once and remembers the result for retries.
async fn hash_for_file(
    path: &str,
    cache: &HashCache,
    channel: Option<&Channel<UploadProgress>>,
    upload_id: &str,
    file_name: &str,
) -> Result<String, String> {
    let meta = tokio::fs::metadata(path)
        .await
        .map_err(|e| format!("Could not read {}: {}", path, e))?;
    let size = meta.len();
    let modified = meta
        .modified()
        .ok()
        .and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|duration| duration.as_secs() as i64)
        .unwrap_or(0);

    if let Ok(cache) = cache.lock() {
        if let Some(entry) = cache.get(path) {
            if entry.size == size && entry.modified == modified && !entry.sha256.is_empty() {
                if let Some(channel) = channel {
                    emit_phase(channel, upload_id, "hashing", file_name, 100.0, 0.0, 0, 0.0, false);
                }
                return Ok(entry.sha256.clone());
            }
        }
    }

    let sha = compute_sha256(path, channel, upload_id, file_name).await?;
    if let Ok(mut cache) = cache.lock() {
        cache.insert(
            path.to_string(),
            HashEntry {
                size,
                modified,
                sha256: sha.clone(),
            },
        );
    }
    Ok(sha)
}

#[derive(Clone)]
struct UploadTicket {
    href: String,
    headers: header::HeaderMap,
}

fn first_key<'a>(value: &'a Value, keys: &[&str]) -> Option<&'a Value> {
    keys.iter().find_map(|key| value.get(*key))
}

/// ModelScope has answered this batch with camelCase, PascalCase and bare arrays.
fn lfs_object(body: &Value) -> Option<&Value> {
    let data = body.get("data").or_else(|| body.get("Data")).unwrap_or(body);
    let objects: Option<&Vec<Value>> = if data.is_array() {
        data.as_array()
    } else {
        first_key(data, &["objects", "Objects"])
            .and_then(|value| value.as_array())
            .or_else(|| first_key(body, &["objects", "Objects"]).and_then(|value| value.as_array()))
    };
    objects.and_then(|list| list.first())
}

fn ticket_from_object(object: &Value) -> Result<Option<UploadTicket>, String> {
    let actions = first_key(object, &["actions", "Actions"]);
    let upload = match actions.and_then(|value| first_key(value, &["upload", "Upload"])) {
        Some(value) => value,
        None => return Ok(None), // blob already exists remotely
    };
    let href = first_key(upload, &["href", "Href"])
        .and_then(|value| value.as_str())
        .ok_or_else(|| "Blob validation returned no upload URL".to_string())?
        .to_string();

    let mut headers = header::HeaderMap::new();
    if let Some(map) = first_key(upload, &["header", "Header", "headers"])
        .and_then(|value| value.as_object())
    {
        for (key, value) in map {
            if let Some(text) = value.as_str() {
                if let (Ok(name), Ok(header_value)) = (
                    header::HeaderName::from_bytes(key.as_bytes()),
                    header::HeaderValue::from_str(text),
                ) {
                    headers.insert(name, header_value);
                }
            }
        }
    }
    Ok(Some(UploadTicket { href, headers }))
}

/// A client with no default Authorization/Cookie headers — the legacy LFS
/// endpoint is sensitive to duplicated Accept/Content-Type values, so headers
/// are applied explicitly for every auth attempt.
fn lfs_client() -> Result<Client, String> {
    let mut headers = header::HeaderMap::new();
    let request_id = format!(
        "{:x}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos()
    );
    if let Ok(value) = header::HeaderValue::from_str(&request_id) {
        headers.insert("X-Request-ID", value);
    }
    Client::builder()
        .user_agent("git-lfs/3.4.1 (GitHub; windows amd64; go 1.21.0); modelscope/1.34.0; ModelScopeDatasetUploader/1.0")
        .default_headers(headers)
        .timeout(Duration::from_secs(3600))
        .build()
        .map_err(|e| e.to_string())
}

struct LoginCache {
    key: String,
    at: Instant,
    cookie: Option<String>,
    git_token: Option<String>,
}

static LOGIN_CACHE: OnceLock<Mutex<Option<LoginCache>>> = OnceLock::new();

fn cached_login(key: &str) -> Option<(Option<String>, Option<String>)> {
    let slot = LOGIN_CACHE.get_or_init(|| Mutex::new(None));
    let guard = slot.lock().ok()?;
    let cached = guard.as_ref()?;
    if cached.key == key && cached.at.elapsed() < Duration::from_secs(1800) {
        Some((cached.cookie.clone(), cached.git_token.clone()))
    } else {
        None
    }
}

fn store_login(key: &str, cookie: &Option<String>, git_token: &Option<String>) {
    if cookie.is_none() && git_token.is_none() {
        return;
    }
    if let Ok(mut slot) = LOGIN_CACHE.get_or_init(|| Mutex::new(None)).lock() {
        *slot = Some(LoginCache {
            key: key.to_string(),
            at: Instant::now(),
            cookie: cookie.clone(),
            git_token: git_token.clone(),
        });
    }
}

fn clear_login_cache() {
    if let Ok(mut slot) = LOGIN_CACHE.get_or_init(|| Mutex::new(None)).lock() {
        *slot = None;
    }
}

/// Mirrors the official SDK's `/api/v1/login`, cached for 30 minutes so only
/// the first batch pays for the round trip.
async fn login_session(token: &str, base: &str) -> (Option<String>, Option<String>) {
    let key = format!("{}|{}", base, token);
    if let Some(cached) = cached_login(&key) {
        return cached;
    }
    let client = match lfs_client() {
        Ok(client) => client,
        Err(_) => return (None, None),
    };
    let response = match client
        .post(format!("{}/api/v1/login", base))
        .json(&json!({ "AccessToken": token }))
        .send()
        .await
    {
        Ok(response) => response,
        Err(_) => return (None, None),
    };
    if !response.status().is_success() {
        return (None, None);
    }
    let cookie = response
        .headers()
        .get_all(header::SET_COOKIE)
        .iter()
        .filter_map(|value| value.to_str().ok())
        .filter_map(|value| {
            let pair = value.split(';').next()?.trim();
            let (name, value) = pair.split_once('=')?;
            if name.trim() == "m_session_id" {
                Some(value.trim().to_string())
            } else {
                None
            }
        })
        .next();
    let body = response.text().await.unwrap_or_default();
    let git_token = serde_json::from_str::<Value>(&body)
        .ok()
        .and_then(|body| {
            body.get("Data")
                .or_else(|| body.get("data"))
                .and_then(|data| data.get("AccessToken").or_else(|| data.get("access_token")))
                .and_then(|value| value.as_str())
                .map(str::to_string)
        });
    store_login(&key, &cookie, &git_token);
    (cookie, git_token)
}

#[derive(Clone)]
struct LfsAuth {
    url: String,
    authorization: Option<String>,
    cookie: Option<String>,
}

static LFS_AUTH_CACHE: OnceLock<Mutex<Option<(String, LfsAuth)>>> = OnceLock::new();

fn cached_auth(key: &str) -> Option<LfsAuth> {
    let slot = LFS_AUTH_CACHE.get_or_init(|| Mutex::new(None));
    let guard = slot.lock().ok()?;
    let cached = guard.as_ref()?;
    if cached.0 == key {
        Some(cached.1.clone())
    } else {
        None
    }
}

fn store_auth(key: &str, auth: LfsAuth) {
    if let Ok(mut slot) = LFS_AUTH_CACHE.get_or_init(|| Mutex::new(None)).lock() {
        *slot = Some((key.to_string(), auth));
    }
}

fn clear_auth_cache() {
    if let Ok(mut slot) = LFS_AUTH_CACHE.get_or_init(|| Mutex::new(None)).lock() {
        *slot = None;
    }
}

async fn validate_blob(
    token: &str,
    base: &str,
    owner: &str,
    dataset: &str,
    sha: &str,
    size: u64,
    session: &Option<String>,
    git_token: &Option<String>,
) -> Result<Option<UploadTicket>, String> {
    // Different ModelScope API generations serve this at different paths.
    let mut candidates = vec![
        format!("{}/datasets/{}/{}.git/info/lfs/objects/batch", base, owner, dataset),
        format!(
            "{}/api/v1/repos/datasets/{}/{}/info/lfs/objects/batch",
            base, owner, dataset
        ),
        format!(
            "{}/api/v1/datasets/{}/{}/info/lfs/objects/batch",
            base, owner, dataset
        ),
    ];

    // Exactly one Content-Type and one Accept header, like the official SDK.
    let payload = serde_json::to_string(&json!({
        "operation": "upload",
        "objects": [{ "oid": sha, "size": size }]
    }))
    .map_err(|e| e.to_string())?;
    let token_cookie = format!("m_session_id={}", token);
    let bearer = format!("Bearer {}", token);
    // Git-LFS authenticates with Basic `oauth2:<token>` on the .git endpoint.
    let basic_oauth = format!("Basic {}", BASE64.encode(format!("oauth2:{}", token)));
    let basic_token = format!("Basic {}", BASE64.encode(format!("{}:", token)));

    // (Authorization header value, Cookie header value)
    let mut modes: Vec<(Option<String>, Option<String>)> = vec![
        (Some(basic_oauth.clone()), Some(token_cookie.clone())),
        (Some(basic_oauth.clone()), None),
        (Some(basic_token.clone()), Some(token_cookie.clone())),
        (Some(bearer.clone()), Some(token_cookie.clone())),
        (None, Some(token_cookie.clone())),
        (Some(bearer.clone()), None),
        (None, Some(format!("m_session_id={}; modelscope_session={}", token, token))),
    ];
    if let Some(git) = git_token {
        modes.push((Some(format!("Bearer {}", git)), Some(format!("m_session_id={}", git))));
        modes.push((Some(format!("Bearer {}", git)), None));
    }
    if let Some(cookie) = session {
        modes.push((None, Some(format!("m_session_id={}", cookie))));
        modes.push((Some(bearer.clone()), Some(format!("m_session_id={}", cookie))));
    }

    // Try the combination that worked last time first — normally one request.
    let auth_key = format!("{}|{}|{}", base, owner, dataset);
    let preferred = cached_auth(&auth_key);
    if let Some(preferred) = &preferred {
        if let Some(position) = candidates.iter().position(|url| url == &preferred.url) {
            let url = candidates.remove(position);
            candidates.insert(0, url);
        }
        modes.sort_by_key(|(authorization, cookie)| {
            if authorization == &preferred.authorization && cookie == &preferred.cookie {
                0
            } else {
                1
            }
        });
    }

    let mut last_error = "Blob validation returned no objects".to_string();
    let mut attempts: Vec<String> = Vec::new();
    for url in candidates {
        for (authorization, cookie) in &modes {
            let client = match lfs_client() {
                Ok(client) => client,
                Err(error) => {
                    last_error = error;
                    continue;
                }
            };
            let mut request = client
                .post(&url)
                .header("Accept", "application/vnd.git-lfs+json")
                .header("Content-Type", "application/vnd.git-lfs+json")
                .body(payload.clone());
            if let Some(value) = authorization {
                request = request.header(header::AUTHORIZATION, value);
            }
            if let Some(value) = cookie {
                request = request.header(header::COOKIE, value);
            }

            let response = match request.send().await {
                Ok(response) => response,
                Err(error) => {
                    last_error = format!("Blob validation failed: {}", error);
                    continue;
                }
            };
            let status = response.status();
            let text = response.text().await.unwrap_or_default();
            if !status.is_success() {
                if status == reqwest::StatusCode::UNAUTHORIZED {
                    clear_login_cache();
                    clear_auth_cache();
                }
                let message = serde_json::from_str::<Value>(&text)
                    .ok()
                    .map(|value| message_from(&value))
                    .filter(|value| !value.is_empty())
                    .unwrap_or(text);
                last_error = format!(
                    "Blob validation failed ({}): {}",
                    status,
                    message.chars().take(300).collect::<String>()
                );
                if attempts.len() < 8 {
                    attempts.push(format!(
                        "{} auth={} cookie={} -> {} {}",
                        url.rsplit('/').next().unwrap_or("batch"),
                        match authorization.as_deref() {
                            Some(value) if value.starts_with("Basic ") => "Basic",
                            Some(value) if value.starts_with("Bearer ") => "Bearer",
                            _ => "none",
                        },
                        if cookie.is_some() { "yes" } else { "no" },
                        status,
                        message.chars().take(80).collect::<String>()
                    ));
                }
                continue;
            }
            let body = match serde_json::from_str::<Value>(&text) {
                Ok(body) => body,
                Err(error) => {
                    last_error = format!("Blob validation returned invalid JSON: {}", error);
                    continue;
                }
            };
            if body.get("success") == Some(&Value::Bool(false))
                || body.get("Success") == Some(&Value::Bool(false))
            {
                last_error = format!(
                    "Blob validation failed: {}",
                    message_from(&body).chars().take(300).collect::<String>()
                );
                continue;
            }
            if let Some(object) = lfs_object(&body) {
                store_auth(
                    &auth_key,
                    LfsAuth {
                        url: url.clone(),
                        authorization: authorization.clone(),
                        cookie: cookie.clone(),
                    },
                );
                return ticket_from_object(object);
            }
        }
    }
    Err(format!(
        "{} | attempts: {} | use a Write-permission SDK token with upload access",
        last_error,
        attempts.join(" ; ")
    ))
}

fn is_transient(message: &str) -> bool {
    if message.contains("cancelled") {
        return false;
    }
    for code in ["(400", "(401", "(403", "(404", "(413", "(422"] {
        if message.contains(code) {
            return false;
        }
    }
    true
}

async fn validate_blob_with_retry(
    token: &str,
    base: &str,
    owner: &str,
    dataset: &str,
    sha: &str,
    size: u64,
    session: &Option<String>,
    git_token: &Option<String>,
) -> Result<Option<UploadTicket>, String> {
    let mut last = String::new();
    for attempt in 0..3 {
        match validate_blob(token, base, owner, dataset, sha, size, session, git_token).await {
            Ok(ticket) => return Ok(ticket),
            Err(error) => {
                last = error;
                if !is_transient(&last) || attempt == 2 {
                    break;
                }
                tokio::time::sleep(Duration::from_millis(700 * (attempt as u64 + 1))).await;
            }
        }
    }
    Err(last)
}

async fn upload_blob_once(
    _client: &Client,
    ticket: &UploadTicket,
    _token: &str,
    file_path: &str,
    total: u64,
    progress_base: u64,
    progress_total: u64,
    upload_id: &str,
    channel: &Channel<UploadProgress>,
    speed_limit: Arc<AtomicI64>,
    cancel: Arc<AtomicBool>,
) -> Result<(), String> {
    let mut file = open_stream_file(file_path)
        .await
        .map_err(|e| format!("Could not open {}: {}", file_path, e))?;

    let (tx, rx) = tokio::sync::mpsc::channel::<Result<Vec<u8>, std::io::Error>>(4);
    let progress = channel.clone();
    let id = upload_id.to_string();
    let read_path = file_path.to_string();
    let cancel_task = cancel.clone();
    let limit_task = speed_limit.clone();

    let reader = tokio::spawn(async move {
        let mut copied: u64 = 0;
        let mut window: u64 = 0;
        let mut last_report = Instant::now();
        let mut buffer = vec![0u8; CHUNK_SIZE];
        let mut limit_bytes: u64 = 0;
        let mut limit_since = Instant::now();
        let mut active_limit: i64 = -1;

        loop {
            if cancel_task.load(Ordering::Relaxed) {
                let uploaded = progress_base.saturating_add(copied);
                emit(
                    &progress,
                    &id,
                    uploaded as f64 * 100.0 / progress_total.max(1) as f64,
                    0.0,
                    progress_total.saturating_sub(uploaded),
                    0.0,
                    true,
                );
                return copied;
            }
            let read = match file.read(&mut buffer).await {
                Ok(0) => break,
                Ok(read) => read,
                Err(error) => {
                    let _ = tx.send(Err(error)).await;
                    return copied;
                }
            };
            crate::disk_usage::record_read(&read_path, read);

            let limit = limit_task.load(Ordering::Relaxed);
            if limit != active_limit {
                active_limit = limit;
                limit_bytes = 0;
                limit_since = Instant::now();
            }
            if limit > 0 {
                limit_bytes = limit_bytes.saturating_add(read as u64);
                let expected = limit_bytes as f64 / limit as f64;
                let elapsed = limit_since.elapsed().as_secs_f64();
                if expected > elapsed {
                    tokio::time::sleep(Duration::from_secs_f64(expected - elapsed)).await;
                    limit_bytes = 0;
                    limit_since = Instant::now();
                }
            }

            copied += read as u64;
            window += read as u64;
            if tx.send(Ok(buffer[..read].to_vec())).await.is_err() {
                return copied;
            }

            let now = Instant::now();
            let seconds = now.duration_since(last_report).as_secs_f64();
            if seconds >= PROGRESS_INTERVAL || copied >= total {
                let bytes_per_second = if seconds > 0.0 { window as f64 / seconds } else { 0.0 };
                let uploaded = progress_base.saturating_add(copied);
                let remaining = progress_total.saturating_sub(uploaded);
                emit(
                    &progress,
                    &id,
                    uploaded as f64 * 100.0 / progress_total.max(1) as f64,
                    bytes_per_second,
                    remaining,
                    if bytes_per_second > 0.0 { remaining as f64 / bytes_per_second } else { 0.0 },
                    false,
                );
                last_report = now;
                window = 0;
            }
        }
        let uploaded = progress_base.saturating_add(copied);
        emit(
            &progress,
            &id,
            uploaded as f64 * 100.0 / progress_total.max(1) as f64,
            0.0,
            progress_total.saturating_sub(uploaded),
            0.0,
            false,
        );
        copied
    });

    let stream = stream::unfold(rx, |mut receiver| async move {
        receiver.recv().await.map(|item| (item, receiver))
    });
    let body = Body::wrap_stream(stream);

    // The presigned storage URL carries its own authorization. A client with
    // default auth headers would leak the SDK token to that host and get 400.
    let storage_client = Client::builder()
        .timeout(Duration::from_secs(3600))
        .build()
        .map_err(|e| e.to_string())?;
    let mut request = storage_client
        .put(ticket.href.clone())
        .header(header::CONTENT_LENGTH, total);
    for (name, value) in ticket.headers.iter() {
        request = request.header(name.clone(), value.clone());
    }

    let response = request
        .body(body)
        .send()
        .await
        .map_err(|e| format!("Blob upload failed: {}", e))?;
    let response = ensure(response, "Blob upload").await?;
    let _ = response.text().await;

    let copied = reader.await.unwrap_or(0);
    if cancel.load(Ordering::Relaxed) {
        return Err("cancelled".to_string());
    }
    if copied < total {
        return Err(format!("Blob upload stopped early ({} of {} bytes)", copied, total));
    }
    Ok(())
}

/// Uploads a blob, re-validating before every retry. A pause, VPN/proxy/DNS
/// switch or dropped connection makes the old presigned URL unusable, so each
/// attempt must obtain a fresh ticket instead of reusing the stale one.
#[allow(clippy::too_many_arguments)]
async fn upload_blob_with_retry(
    client: &Client,
    token: &str,
    base: &str,
    owner: &str,
    dataset: &str,
    sha: &str,
    total: u64,
    file_path: &str,
    progress_base: u64,
    progress_total: u64,
    upload_id: &str,
    channel: &Channel<UploadProgress>,
    speed_limit: Arc<AtomicI64>,
    cancel: Arc<AtomicBool>,
    session: &Option<String>,
    git_token: &Option<String>,
) -> Result<(), String> {
    let mut last = String::new();
    for attempt in 0..4 {
        if cancel.load(Ordering::Relaxed) {
            return Err("cancelled".to_string());
        }
        let ticket = match validate_blob_with_retry(
            token, base, owner, dataset, sha, total, session, git_token,
        )
        .await?
        {
            Some(ticket) => ticket,
            None => return Ok(()), // blob already exists remotely
        };
        match upload_blob_once(
            client, &ticket, token, file_path, total, progress_base, progress_total, upload_id,
            channel, speed_limit.clone(), cancel.clone(),
        )
        .await
        {
            Ok(()) => return Ok(()),
            Err(error) => {
                last = error;
                if last == "cancelled" || !is_transient(&last) || attempt == 3 {
                    break;
                }
                // Force fresh authentication if the network path changed.
                clear_auth_cache();
                clear_login_cache();
                tokio::time::sleep(Duration::from_millis(800 * (attempt as u64 + 1))).await;
            }
        }
    }
    Err(last)
}

/// Sends a request with a per-attempt timeout that pause/cancel (the shared
/// cancel flag) can interrupt immediately, instead of waiting out the
/// client's 3600s timeout. Returns Err("cancelled") when cancelled.
async fn send_cancellable<F>(
    send: F,
    cancel: &Arc<AtomicBool>,
    timeout: Duration,
) -> Result<Response, String>
where
    F: std::future::Future<Output = Result<Response, reqwest::Error>>,
{
    let cancel_poll = async {
        loop {
            if cancel.load(Ordering::Relaxed) {
                return;
            }
            tokio::time::sleep(Duration::from_millis(250)).await;
        }
    };
    tokio::select! {
        biased;
        _ = cancel_poll => Err("cancelled".to_string()),
        result = tokio::time::timeout(timeout, send) => match result {
            Ok(Ok(response)) => Ok(response),
            Ok(Err(error)) => Err(error.to_string()),
            Err(_) => Err(format!("timed out after {}s", timeout.as_secs())),
        },
    }
}

async fn commit_operation(
    client: &Client,
    base: &str,
    owner: &str,
    dataset: &str,
    operation: Value,
    cancel: &Arc<AtomicBool>,
) -> Result<(), String> {
    let url = format!(
        "{}/api/v1/repos/datasets/{}/{}/commit/master",
        base, owner, dataset
    );
    let mut last = String::new();
    for attempt in 0..3 {
        let request = client.post(&url).json(&json!({
            "commit_message": "Upload files with ModelScope Dataset Uploader",
            "actions": [operation.clone()]
        }));
        match send_cancellable(request.send(), cancel, COMMIT_TIMEOUT).await {
            Ok(response) => {
                let retry_after = response
                    .headers()
                    .get(header::RETRY_AFTER)
                    .and_then(|value| value.to_str().ok())
                    .and_then(|value| value.parse::<u64>().ok())
                    .unwrap_or(0);
                let status = response.status();
                let body = response.text().await.unwrap_or_default();
                if status.is_success() {
                    if let Ok(value) = serde_json::from_str::<Value>(&body) {
                        if value.get("success") == Some(&Value::Bool(false))
                            || value.get("Success") == Some(&Value::Bool(false))
                        {
                            let message = message_from(&value);
                            return Err(format!("Commit failed: {}", message));
                        }
                    }
                    return Ok(());
                }
                let parsed = serde_json::from_str::<Value>(&body)
                    .ok()
                    .map(|value| message_from(&value))
                    .filter(|value| !value.is_empty())
                    .unwrap_or(body);
                last = format!("Commit failed ({}): {}", status, parsed.chars().take(300).collect::<String>());
                if !is_transient(&last) || attempt == 2 {
                    break;
                }
                let delay = if retry_after > 0 {
                    Duration::from_secs(retry_after.min(30))
                } else {
                    Duration::from_millis(800 * (attempt as u64 + 1))
                };
                tokio::time::sleep(delay).await;
            }
            Err(error) => {
                if error == "cancelled" {
                    return Err(error);
                }
                last = format!("Commit failed: {}", error);
                if attempt == 2 {
                    break;
                }
                tokio::time::sleep(Duration::from_millis(800 * (attempt as u64 + 1))).await;
            }
        }
    }
    Err(last)
}

fn is_commit_rate_limit(message: &str) -> bool {
    let lower = message.to_ascii_lowercase();
    lower.contains("e1021")
        || lower.contains("commit frequency")
        || lower.contains("too many commits")
        || lower.contains("too many requests")
        || lower.contains("rate limit")
        || message.contains("429")
}

/// Sleeps in small slices so a cancel request can interrupt a long cooldown or
/// the mandated 60-second pause after E1021, reporting the "committing" phase
/// with the remaining wait once per second so the UI never sits silently at
/// 100% during cooldowns and commit backoff (which can last minutes).
async fn sleep_cancellable_reporting(
    duration: Duration,
    cancel: &Arc<AtomicBool>,
    channel: &Channel<UploadProgress>,
    upload_id: &str,
    progress: f64,
) -> Result<(), String> {
    let started = Instant::now();
    loop {
        if cancel.load(Ordering::Relaxed) {
            return Err("cancelled".to_string());
        }
        let remaining = duration.saturating_sub(started.elapsed());
        if remaining.is_zero() {
            return Ok(());
        }
        emit_phase(
            channel,
            upload_id,
            "committing",
            "",
            progress,
            0.0,
            0,
            remaining.as_secs_f64(),
            false,
        );
        tokio::time::sleep(remaining.min(Duration::from_secs(1))).await;
    }
}

/// Commits every prepared file operation in ONE request. A rate-limit answer
/// (HTTP 429 or E1021) pauses for at least 60 seconds and retries the same
/// batch; the blobs are already uploaded, so no progress is lost.
async fn commit_operations_with_backoff(
    client: &Client,
    base: &str,
    owner: &str,
    dataset: &str,
    operations: &[Value],
    cancel: &Arc<AtomicBool>,
    channel: &Channel<UploadProgress>,
    upload_id: &str,
) -> Result<(), String> {
    let url = format!(
        "{}/api/v1/repos/datasets/{}/{}/commit/master",
        base, owner, dataset
    );
    let mut last: String;
    let mut attempt: u32 = 0;
    let mut rate_attempts: u32 = 0;

    loop {
        if cancel.load(Ordering::Relaxed) {
            return Err("cancelled".to_string());
        }

        emit_phase(channel, upload_id, "committing", "", 100.0, 0.0, 0, 0.0, false);
        let response = send_cancellable(
            client
                .post(&url)
                .json(&json!({
                    "commit_message": format!(
                        "Upload {} file(s) with ModelScope Dataset Uploader",
                        operations.len()
                    ),
                    "actions": operations
                }))
                .send(),
            cancel,
            COMMIT_TIMEOUT,
        )
        .await;

        let response = match response {
            Ok(response) => response,
            Err(error) => {
                if error == "cancelled" {
                    return Err(error);
                }
                last = format!("Commit failed: {}", error);
                if attempt >= 7 {
                    return Err(last);
                }
                let delay = Duration::from_millis(800u64 << attempt.min(4));
                sleep_cancellable_reporting(delay, cancel, channel, upload_id, 100.0).await?;
                attempt += 1;
                continue;
            }
        };

        let status = response.status();
        let retry_after = response
            .headers()
            .get(header::RETRY_AFTER)
            .and_then(|value| value.to_str().ok())
            .and_then(|value| value.parse::<u64>().ok())
            .unwrap_or(0);
        let body = response.text().await.unwrap_or_default();
        let parsed = serde_json::from_str::<Value>(&body).ok();
        let message = parsed
            .as_ref()
            .map(|value| message_from(value))
            .filter(|value| !value.is_empty())
            .unwrap_or_else(|| body.clone());
        let rejected = parsed
            .as_ref()
            .map(|value| {
                value.get("success") == Some(&Value::Bool(false))
                    || value.get("Success") == Some(&Value::Bool(false))
            })
            .unwrap_or(false);
        // Some responses put E1021 in a `code` field rather than `message`.
        let rate_limited = is_commit_rate_limit(&format!("{} {}", message, body));

        if status.is_success() && !rejected {
            return Ok(());
        }

        last = format!(
            "Commit failed ({}): {}",
            status,
            message.chars().take(300).collect::<String>()
        );

        if rate_limited || is_commit_rate_limit(&last) {
            rate_attempts += 1;
            if rate_attempts > 5 {
                return Err(last);
            }
            // E1021 asks for a full minute. Repeated hits back off further.
            let seconds = 60u64
                .saturating_mul(1u64 << (rate_attempts - 1).min(2))
                .min(300)
                .max(retry_after.min(300));
            sleep_cancellable_reporting(Duration::from_secs(seconds), cancel, channel, upload_id, 100.0).await?;
        } else if is_transient(&last) && attempt < 7 {
            let delay = Duration::from_millis((800u64 << attempt.min(4)).min(20_000));
            sleep_cancellable_reporting(delay, cancel, channel, upload_id, 100.0).await?;
        } else {
            return Err(last);
        }
        attempt += 1;
    }
}

#[allow(clippy::too_many_arguments)]
pub async fn upload_file(
    upload_id: &str,
    token: &str,
    site: &str,
    owner: &str,
    dataset: &str,
    file_path: &str,
    file_name: &str,
    hashes: &HashCache,
    channel: Channel<UploadProgress>,
    speed_limit: Arc<AtomicI64>,
    cancel: Arc<AtomicBool>,
) -> Result<u64, String> {
    let base = normalize_site(site)?;
    let client = api_client(token)?;
    let total = tokio::fs::metadata(file_path)
        .await
        .map_err(|e| format!("Could not read {}: {}", file_name, e))?
        .len();
    let lfs = uses_lfs(file_name, total);
    // Inline files never need a hash or a login round trip.
    let (session, git_token) = if lfs {
        login_session(token, &base).await
    } else {
        (None, None)
    };
    let sha = if lfs {
        hash_for_file(file_path, hashes, Some(&channel), upload_id, file_name).await?
    } else {
        String::new()
    };
    let id = upload_id.to_string();

    let inline_operation = || async {
        let bytes = tokio::fs::read(file_path)
            .await
            .map_err(|e| format!("Could not read {}: {}", file_name, e))?;
        crate::disk_usage::record_read(file_path, bytes.len());
        for progress in [20.0, 60.0, 95.0] {
            emit(&channel, &id, progress, 0.0, total, 0.0, false);
        }
        Ok::<Value, String>(json!({
            "action": "create",
            "path": file_name,
            "type": "normal",
            "size": total,
            "sha256": "",
            "content": BASE64.encode(&bytes),
            "encoding": "base64"
        }))
    };

    let lfs_operation = || json!({
        "action": "create",
        "path": file_name,
        "type": "lfs",
        "size": total,
        "sha256": sha,
        "content": "",
        "encoding": ""
    });
    let operation: Value = if lfs {
        match upload_blob_with_retry(
            &client, token, &base, owner, dataset, &sha, total, file_path, 0, total, upload_id,
            &channel, speed_limit, cancel.clone(), &session, &git_token,
        )
        .await
        {
            Ok(()) => lfs_operation(),
            Err(error) if error != "cancelled" && total <= 5 * 1024 * 1024 => {
                // Some sites reject LFS batching for small binary files.
                inline_operation().await?
            }
            Err(error) => return Err(error),
        }
    } else {
        inline_operation().await?
    };

    emit_phase(&channel, &id, "committing", "", 100.0, 0.0, 0, 0.0, false);
    commit_operation(&client, &base, owner, dataset, operation, &cancel).await?;
    emit(&channel, &id, 100.0, 0.0, 0, 0.0, false);
    Ok(total)
}

/// Uploads one planned batch: every blob is streamed first, then all file
/// operations are committed together in a single request. Files already listed
/// in a checkpoint are skipped instead of being committed twice.
#[allow(clippy::too_many_arguments)]
pub async fn upload_batch(
    upload_id: &str,
    token: &str,
    site: &str,
    owner: &str,
    dataset: &str,
    files: &[BatchFile],
    plan: &UploadPlan,
    batch_index: usize,
    cooldown_seconds: u64,
    already_committed: &[String],
    hashes: &HashCache,
    channel: Channel<UploadProgress>,
    speed_limit: Arc<AtomicI64>,
    cancel: Arc<AtomicBool>,
) -> Result<u64, String> {
    let base = normalize_site(site)?;
    let client = api_client(token)?;
    let id = upload_id.to_string();

    let indices = plan
        .batches
        .get(batch_index)
        .ok_or_else(|| format!("Batch {batch_index} is outside the upload plan"))?;
    let batch: Vec<&BatchFile> = indices
        .iter()
        .map(|index| files.get(*index).ok_or_else(|| "Upload plan references a missing file".to_string()))
        .collect::<Result<_, String>>()?;
    let total: u64 = batch.iter().map(|file| file.size).sum();
    let (session, git_token) = if batch
        .iter()
        .any(|file| uses_lfs(&file.name, file.size))
    {
        login_session(token, &base).await
    } else {
        (None, None)
    };

    let mut operations: Vec<Value> = Vec::with_capacity(batch.len());
    let mut copied: u64 = 0;
    let mut window: u64 = 0;
    let mut last_report = Instant::now();

    for file in batch {
        if cancel.load(Ordering::Relaxed) {
            return Err("cancelled".to_string());
        }
        if already_committed.contains(&file.path) {
            copied = copied.saturating_add(file.size);
            emit(
                &channel,
                &id,
                copied as f64 * 100.0 / total.max(1) as f64,
                0.0,
                total.saturating_sub(copied),
                0.0,
                false,
            );
            continue;
        }

        let lfs = uses_lfs(&file.name, file.size);
        let sha = if lfs {
            hash_for_file(&file.path, hashes, Some(&channel), upload_id, &file.name).await?
        } else {
            String::new()
        };
        let operation = if lfs {
            match upload_blob_with_retry(
                &client,
                token,
                &base,
                owner,
                dataset,
                &sha,
                file.size,
                &file.path,
                copied,
                total,
                &id,
                &channel,
                speed_limit.clone(),
                cancel.clone(),
                &session,
                &git_token,
            )
            .await
            {
                Ok(()) => json!({
                    "action": "create",
                    "path": file.name,
                    "type": "lfs",
                    "size": file.size,
                    "sha256": sha,
                    "content": "",
                    "encoding": ""
                }),
                Err(error) if error != "cancelled" && file.size <= 5 * 1024 * 1024 => {
                    let bytes = tokio::fs::read(&file.path)
                        .await
                        .map_err(|e| format!("Could not read {}: {}", file.name, e))?;
                    crate::disk_usage::record_read(&file.path, bytes.len());
                    json!({
                        "action": "create",
                        "path": file.name,
                        "type": "normal",
                        "size": file.size,
                        "sha256": "",
                        "content": BASE64.encode(&bytes),
                        "encoding": "base64"
                    })
                }
                Err(error) => return Err(error),
            }
        } else {
            let bytes = tokio::fs::read(&file.path)
                .await
                .map_err(|e| format!("Could not read {}: {}", file.name, e))?;
            crate::disk_usage::record_read(&file.path, bytes.len());
            json!({
                "action": "create",
                "path": file.name,
                "type": "normal",
                "size": file.size,
                "sha256": "",
                "content": BASE64.encode(&bytes),
                "encoding": "base64"
            })
        };

        operations.push(operation);
        copied = copied.saturating_add(file.size);
        if !lfs {
            // LFS files already streamed live aggregate progress while uploading.
            window = window.saturating_add(file.size);
            let now = Instant::now();
            let seconds = now.duration_since(last_report).as_secs_f64();
            let bytes_per_second = if seconds > 0.0 { window as f64 / seconds } else { 0.0 };
            emit(
                &channel,
                &id,
                copied as f64 * 100.0 / total.max(1) as f64,
                bytes_per_second,
                total.saturating_sub(copied),
                if bytes_per_second > 0.0 {
                    total.saturating_sub(copied) as f64 / bytes_per_second
                } else {
                    0.0
                },
                false,
            );
            last_report = now;
            window = 0;
        }
    }

    if operations.is_empty() {
        emit(&channel, &id, 100.0, 0.0, 0, 0.0, false);
        return Ok(total);
    }

    // Space commits apart so ModelScope never sees a burst of requests.
    if batch_index > 0 && cooldown_seconds > 0 {
        sleep_cancellable_reporting(
            Duration::from_secs(cooldown_seconds),
            &cancel,
            &channel,
            &id,
            copied as f64 * 100.0 / total.max(1) as f64,
        )
        .await?;
    }

    commit_operations_with_backoff(&client, &base, owner, dataset, &operations, &cancel, &channel, &id).await?;
    emit(&channel, &id, 100.0, 0.0, 0, 0.0, false);
    Ok(total)
}

/// Looks up a dataset on ModelScope so the setup dialog can detect that files
/// should be added to an existing repository instead of creating a new one.
pub async fn inspect_dataset(
    token: &str,
    site: &str,
    owner: &str,
    name: &str,
) -> Result<DatasetLookup, String> {
    let base = normalize_site(site)?;
    let client = api_client(token)?;
    let url = format!("{}/api/v1/datasets/{}/{}", base, owner, name);
    let response = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("Could not check dataset: {}", e))?;

    let missing = || DatasetLookup {
        exists: false,
        id: String::new(),
        name: name.to_string(),
        owner: owner.to_string(),
        license: String::new(),
        visibility: 0,
        url: format!("{}/datasets/{}/{}/files", base, owner, name),
    };

    if response.status() == reqwest::StatusCode::NOT_FOUND {
        return Ok(missing());
    }
    let body = ensure_json(response, "Dataset lookup").await?;
    if body.get("success") == Some(&Value::Bool(false))
        || body.get("Success") == Some(&Value::Bool(false))
    {
        return Ok(missing());
    }
    let data = body.get("Data").or_else(|| body.get("data")).unwrap_or(&body);
    let value = |keys: &[&str]| -> String {
        first_key(data, keys)
            .and_then(|value| value.as_str())
            .unwrap_or("")
            .to_string()
    };
    let resolved_owner = value(&["Owner", "owner"]);
    let resolved_name = value(&["Name", "repo_name", "RepoName"]);
    let owner = if resolved_owner.is_empty() {
        owner.to_string()
    } else {
        resolved_owner
    };
    let name = if resolved_name.is_empty() {
        name.to_string()
    } else {
        resolved_name
    };
    let license = value(&["License", "license", "Licence"]);
    let visibility = first_key(data, &["Visibility", "visibility"])
        .and_then(|value| value.as_i64())
        .unwrap_or(0);
    let id = value(&["Id", "id"]);

    Ok(DatasetLookup {
        exists: true,
        id,
        name: name.clone(),
        owner: owner.clone(),
        license,
        visibility,
        url: format!("{}/datasets/{}/{}/files", base, owner, name),
    })
}

fn dataset_field(item: &Value, keys: &[&str]) -> String {
    first_key(item, keys)
        .and_then(|value| value.as_str())
        .unwrap_or("")
        .to_string()
}

/// Lists every dataset owned by the signed-in account. The dataset list already
/// carries `file_size`, so totals need a few list requests instead of hundreds
/// of per-dataset tree calls.
pub async fn list_account_datasets<F>(
    token: &str,
    site: &str,
    owner: &str,
    on_progress: F,
) -> Result<Vec<CloudDataset>, String>
where
    F: Fn(usize, usize, &str) + Send + Sync,
{
    let base = normalize_site(site)?;
    let client = api_client(token)?;
    let mut result: Vec<CloudDataset> = Vec::new();
    let mut total = 0usize;

    for page in 1..=40u32 {
        let page_number = page.to_string();
        let response = client
            .get(format!("{}/openapi/v1/datasets", base))
            .query(&[
                ("owner", owner),
                ("page_number", &page_number),
                ("page_size", "50"),
            ])
            .send()
            .await
            .map_err(|e| format!("Could not list datasets: {}", e))?;
        let body = ensure_json(response, "Dataset list").await?;
        let data = body.get("data").or_else(|| body.get("Data")).unwrap_or(&body);
        total = first_key(data, &["total_count", "TotalCount", "totalCount"])
            .and_then(|value| value.as_u64())
            .unwrap_or(0) as usize;
        let datasets = data
            .get("datasets")
            .or_else(|| data.get("Datasets"))
            .and_then(|value| value.as_array())
            .cloned()
            .unwrap_or_default();
        let page_count = datasets.len();

        for item in &datasets {
            let full_id = dataset_field(item, &["id", "Id"]);
            let name = {
                let found = dataset_field(
                    item,
                    &[
                        "display_name",
                        "displayName",
                        "name",
                        "repo_name",
                        "Name",
                        "RepoName",
                    ],
                );
                if found.is_empty() {
                    full_id.rsplit('/').next().unwrap_or("").to_string()
                } else {
                    found
                }
            };
            if name.is_empty() {
                continue;
            }
            let dataset_owner = if let Some((prefix, _)) = full_id.split_once('/') {
                prefix.to_string()
            } else {
                let found = dataset_field(item, &["owner", "Owner", "namespace", "Namespace"]);
                if found.is_empty() {
                    owner.to_string()
                } else {
                    found
                }
            };
            let license = dataset_field(item, &["license", "License"]);
            let total_bytes = first_key(
                item,
                &["file_size", "FileSize", "fileSize", "total_bytes", "Size", "size"],
            )
            .and_then(|value| value.as_u64())
            .unwrap_or_else(|| tree_entry_size(item));
            let file_count = first_key(item, &["file_count", "FileCount", "fileCount"])
                .and_then(|value| value.as_u64())
                .unwrap_or(0);

            result.push(CloudDataset {
                id: if full_id.is_empty() {
                    format!("{}/{}", dataset_owner, name)
                } else {
                    full_id
                },
                name: name.clone(),
                owner: dataset_owner.clone(),
                license,
                url: format!("{}/datasets/{}/{}/files", base, dataset_owner, name),
                site: base.clone(),
                file_count,
                total_bytes,
                created_at: dataset_field(item, &["created_at", "CreatedAt", "createdAt", "gmt_create"]),
            });
        }

        on_progress(result.len(), total.max(result.len()), "Reading dataset list");
        if page_count < 50 || (total > 0 && result.len() >= total) {
            break;
        }
    }
    on_progress(result.len(), total.max(result.len()), "Done");
    Ok(result)
}

/// Files ModelScope creates automatically for every repository. They are not
/// user data, so they are excluded from the count and size shown in the app.
fn is_generated_file(name: &str) -> bool {
    matches!(
        name.to_ascii_lowercase().as_str(),
        ".gitattributes" | ".gitignore" | ".gitmodules" | ".gitkeep" | "readme.md"
    )
}

fn tree_entry_name(entry: &Value) -> String {
    let raw = first_key(entry, &["Path", "path", "Name", "name", "Key", "key"])
        .and_then(|value| value.as_str())
        .unwrap_or("");
    raw.rsplit(['/', '\\']).next().unwrap_or(raw).to_string()
}

fn tree_entry_size(entry: &Value) -> u64 {
    let value = first_key(entry, &["Size", "size"]);
    value
        .and_then(|value| value.as_u64())
        .or_else(|| value.and_then(|value| value.as_str()).and_then(|text| text.parse().ok()))
        .unwrap_or(0)
}

/// Reads the real file count and total size from the signed-in account's
/// dataset tree, ignoring ModelScope's generated metadata files.
pub async fn dataset_stats(
    token: &str,
    site: &str,
    owner: &str,
    dataset: &str,
) -> Result<DatasetStats, String> {
    let base = normalize_site(site)?;
    let client = api_client(token)?;

    let info_url = format!("{}/api/v1/datasets/{}/{}", base, owner, dataset);
    let info_response = client
        .get(info_url)
        .send()
        .await
        .map_err(|e| format!("Could not read dataset info: {}", e))?;
    let info = ensure_json(info_response, "Dataset info").await?;
    let data = info.get("Data").or_else(|| info.get("data")).unwrap_or(&info);
    let id = data
        .get("Id")
        .or_else(|| data.get("id"))
        .and_then(|value| value.as_str())
        .map(str::to_string)
        .unwrap_or_else(|| format!("{}/{}", owner, dataset));

    let mut stats = DatasetStats {
        file_count: 0,
        total_bytes: 0,
    };
    let page_size = 1000usize;
    for page in 1..=200u32 {
        let page_number = page.to_string();
        let page_limit = page_size.to_string();
        let tree_url = format!("{}/api/v1/datasets/{}/repo/tree", base, id);
        let response = client
            .get(tree_url)
            .query(&[
                ("Revision", "master"),
                ("Root", "/"),
                ("Recursive", "True"),
                ("PageNumber", &page_number),
                ("PageSize", &page_limit),
            ])
            .send()
            .await
            .map_err(|e| format!("Could not read dataset files: {}", e))?;
        let body = ensure_json(response, "Dataset files").await?;
        let body_data = body.get("Data").or_else(|| body.get("data")).unwrap_or(&body);
        let files = body_data
            .get("Files")
            .or_else(|| body_data.get("files"))
            .and_then(|value| value.as_array())
            .cloned()
            .unwrap_or_default();
        for entry in &files {
            let kind = first_key(entry, &["Type", "type"])
                .and_then(|value| value.as_str())
                .unwrap_or("blob")
                .to_ascii_lowercase();
            if kind == "tree" || is_generated_file(&tree_entry_name(entry)) {
                continue;
            }
            stats.file_count += 1;
            stats.total_bytes = stats.total_bytes.saturating_add(tree_entry_size(entry));
        }
        if files.len() < page_size {
            break;
        }
    }
    Ok(stats)
}

pub fn file_info(path: &str) -> Result<(String, u64), String> {
    let meta = std::fs::metadata(path).map_err(|e| format!("Could not read {}: {}", path, e))?;
    let name = Path::new(path)
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or(path)
        .to_string();
    Ok((name, meta.len()))
}

pub fn expand_paths(paths: Vec<String>) -> Result<Vec<String>, String> {
    fn walk(path: &Path, output: &mut Vec<String>) -> Result<(), String> {
        if path.is_file() {
            output.push(path.to_string_lossy().to_string());
            return Ok(());
        }
        let entries = std::fs::read_dir(path)
            .map_err(|e| format!("Could not read folder {}: {}", path.display(), e))?;
        for entry in entries {
            let entry = entry.map_err(|e| e.to_string())?;
            let child = entry.path();
            if child.is_dir() {
                walk(&child, output)?;
            } else if child.is_file() {
                output.push(child.to_string_lossy().to_string());
            }
        }
        Ok(())
    }

    let mut output = Vec::new();
    for path in paths {
        walk(Path::new(&path), &mut output)?;
    }
    output.sort();
    Ok(output)
}

/// Exposed for a short human-readable error in the UI.
pub fn describe(error: &str) -> String {
    short_error(error)
}
