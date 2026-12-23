use recv::{config::Args as HttpArgs, HttpServer};
use rftps::{config::Args as FtpArgs, FtpServer};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tauri::{Emitter, Manager, State};
use timekeeper::{stats::Stats, Organizer};
use tokio::sync::{oneshot, Mutex};

#[cfg(feature = "replication")]
use replicator::{
    generate_device_key, BackgroundJobConfig, BrokerClient, BrokerConfig, Consumer,
    ReplicationStore, ReplicatorEvent,
};

use rftps::event::{EventBus, FtpEvent};
#[cfg(feature = "replication")]
use rftps::RecordStore as FtpRecordStore;

mod backup;
use backup::{BackupManager, DeduplicationMethod};

// Compile-time broker defaults injected by build.rs from build.toml.
#[cfg(feature = "replication")]
include!(concat!(env!("OUT_DIR"), "/broker_defaults.rs"));

// App State
struct AppState {
    ftp_stop_tx: Mutex<Option<oneshot::Sender<()>>>,
    http_stop_tx: Mutex<Option<oneshot::Sender<()>>>,
    replicator_stop_tx: std::sync::Mutex<Option<tokio::sync::watch::Sender<bool>>>,
    organizer_running: Mutex<bool>,
    organizer_terminate: Mutex<Option<Arc<std::sync::atomic::AtomicBool>>>,
    expose_broker_settings: bool,
}

#[derive(Serialize, Deserialize, Clone)]
struct FtpConfig {
    address: String,
    port: u16,
    directory: String,
    username: String,
    password: Option<String>,
    enable_ftps: Option<bool>,
    #[cfg(feature = "replication")]
    broker_url: Option<String>,
    #[cfg(feature = "replication")]
    broker_device_name: Option<String>,
    #[cfg(feature = "replication")]
    broker_device_key: Option<String>,
    #[cfg(feature = "replication")]
    broker_messages: Option<bool>,
    #[cfg(feature = "replication")]
    broker_cert_path: Option<String>,
    #[cfg(feature = "replication")]
    immutable_naming: Option<bool>,
}

/// User-scoped application data directory. Holds bundled TLS material and,
/// under the replication feature, the device key and record store.
fn app_data_dir() -> std::path::PathBuf {
    dirs::data_dir()
        .unwrap_or_else(|| std::path::PathBuf::from("."))
        .join("ExifFlow")
}

#[cfg(feature = "replication")]
fn data_dir() -> std::path::PathBuf {
    app_data_dir()
}

#[cfg(feature = "replication")]
fn replication_db_path() -> std::path::PathBuf {
    data_dir().join("replication.db")
}

#[cfg(feature = "replication")]
fn device_key_path() -> std::path::PathBuf {
    data_dir().join("device.key")
}

#[cfg(feature = "replication")]
fn load_device_key() -> Option<String> {
    std::fs::read_to_string(device_key_path())
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

#[cfg(feature = "replication")]
fn save_device_key(k: &str) {
    let dir = data_dir();
    let _ = std::fs::create_dir_all(&dir);
    let _ = std::fs::write(dir.join("device.key"), k);
}

/// user-provided (non-empty) wins; else persisted; else generate + persist.
#[cfg(feature = "replication")]
fn resolve_device_key(user: Option<&str>) -> String {
    if let Some(k) = user.map(str::trim).filter(|s| !s.is_empty()) {
        save_device_key(k);
        return k.to_string();
    }
    if let Some(k) = load_device_key() {
        return k;
    }
    let k = generate_device_key();
    save_device_key(&k);
    k
}

#[cfg(feature = "replication")]
fn effective_broker_url(cfg_url: Option<&str>) -> Option<String> {
    cfg_url
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .or_else(|| {
            let d = BROKER_URL.trim();
            if d.is_empty() {
                None
            } else {
                Some(d.to_string())
            }
        })
}

#[cfg(feature = "replication")]
fn effective_device_name(cfg_name: Option<&str>) -> String {
    cfg_name
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .or_else(|| {
            let d = BROKER_DEVICE_NAME.trim();
            if d.is_empty() {
                None
            } else {
                Some(d.to_string())
            }
        })
        .unwrap_or_else(|| {
            hostname::get()
                .ok()
                .and_then(|h| h.into_string().ok())
                .filter(|h| !h.is_empty())
                .unwrap_or_else(|| "exifflow".into())
        })
}

#[cfg(feature = "replication")]
fn effective_broker_cert_path(cfg_cert: Option<&str>) -> Option<String> {
    cfg_cert
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .or_else(|| {
            let d = BROKER_CERT_PATH.trim();
            if d.is_empty() {
                None
            } else {
                Some(d.to_string())
            }
        })
}

#[cfg(feature = "replication")]
fn effective_broker_messages(cfg_messages: Option<bool>) -> bool {
    cfg_messages.unwrap_or(BROKER_MESSAGES)
}

#[cfg(feature = "replication")]
fn effective_immutable_naming(cfg_immutable: Option<bool>) -> bool {
    cfg_immutable.unwrap_or(BROKER_IMMUTABLE_NAMING)
}

#[cfg(feature = "replication")]
fn load_broker_ca_cert(custom_path: Option<&str>) -> Option<String> {
    let cert_path = if let Some(path) = custom_path {
        std::path::PathBuf::from(path)
    } else {
        data_dir().join("cert.pem")
    };

    if cert_path.exists() {
        std::fs::read_to_string(&cert_path).ok()
    } else {
        None
    }
}

#[cfg(feature = "replication")]
fn resolve_default_broker_config() -> Option<BrokerConfig> {
    let url = effective_broker_url(None)?;
    Some(BrokerConfig {
        url,
        device_key: resolve_device_key(None),
        device_name: effective_device_name(None),
        approval_timeout_secs: 1800,
        ca_cert: None,
        ca_cert_pem: load_broker_ca_cert(effective_broker_cert_path(None).as_deref()),
        danger_disable_cert_verify: false,
        broker_messages: BROKER_MESSAGES,
        immutable_naming: BROKER_IMMUTABLE_NAMING,
    })
}

#[cfg(feature = "replication")]
fn spawn_replicator(
    app: tauri::AppHandle,
    broker_cfg: BrokerConfig,
) -> Result<tokio::sync::watch::Sender<bool>, String> {
    let bg_config = BackgroundJobConfig {
        enabled: true,
        broker: Some(broker_cfg),
        ..Default::default()
    };
    let store = ReplicationStore::open(&replication_db_path())
        .map_err(|e| format!("Failed to open replication store: {}", e))?;

    let (ev_tx, mut ev_rx) = tokio::sync::mpsc::unbounded_channel::<ReplicatorEvent>();
    let (stop_tx, stop_rx) = tokio::sync::watch::channel(false);

    let consumer = Consumer::new(&bg_config, store, Some(ev_tx));
    tauri::async_runtime::spawn(async move {
        consumer.run(stop_rx).await;
    });

    let broker_app = app;
    tauri::async_runtime::spawn(async move {
        while let Some(event) = ev_rx.recv().await {
            match event {
                ReplicatorEvent::BrokerStatus { status, message } => {
                    let _ = broker_app.emit(
                        "broker-status",
                        serde_json::json!({ "status": status, "message": message }),
                    );
                }
                ReplicatorEvent::Replication { path, ok, error } => {
                    let _ = broker_app.emit(
                        "replication",
                        serde_json::json!({ "path": path, "ok": ok, "error": error }),
                    );
                }
            }
        }
    });

    Ok(stop_tx)
}

/// Master secret used to unlock the Stronghold vault. Held in the OS credential
/// store (Windows Credential Manager / macOS Keychain / Linux Secret Service).
/// Generated once, 32 random bytes, hex-encoded.
#[tauri::command]
fn get_stronghold_master_password() -> Result<String, String> {
    const SERVICE: &str = "ExifFlow";
    const ACCOUNT: &str = "stronghold-master";
    let entry = keyring::Entry::new(SERVICE, ACCOUNT).map_err(|e| e.to_string())?;
    if let Ok(secret) = entry.get_password() {
        return Ok(secret);
    }
    let mut buf = [0u8; 32];
    getrandom::getrandom(&mut buf).map_err(|e| e.to_string())?;
    let secret = hex::encode(buf);
    entry.set_password(&secret).map_err(|e| e.to_string())?;
    Ok(secret)
}

#[derive(Serialize)]
struct StartFtpResponse {
    message: String,
    password: Option<String>,
    address: String,
    broker_device_key: Option<String>,
    broker_supported: bool,
}

#[cfg(feature = "replication")]
#[derive(Serialize)]
struct RegisterBrokerResponse {
    status: String,
    message: Option<String>,
    device_key: String,
}

#[derive(Serialize, Deserialize, Clone)]
struct OrganizeConfig {
    source: String,
    destination: String,
    dry_run: bool,
    use_copy: bool,
    exiftool_path: Option<String>,
    locale: Option<String>,
    /// What to do with files that have no EXIF date: "unknown" (default),
    /// "modified", or "created".
    fallback: Option<String>,
}

// Commands
// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
#[tauri::command]
#[cfg_attr(not(feature = "replication"), allow(unused_variables))]
async fn start_ftp_server(
    window: tauri::Window,
    state: State<'_, AppState>,
    mut config: FtpConfig,
) -> Result<StartFtpResponse, String> {
    let mut stop_tx_lock = state.ftp_stop_tx.lock().await;
    if stop_tx_lock.is_some() {
        return Err("FTP server is already running".into());
    }

    // Generate password if missing or empty
    let mut generated_password = None;
    if config.password.as_ref().map_or(true, |p| p.is_empty()) {
        let p = rftps::utils::generate_random_string(10);
        config.password = Some(p.clone());
        generated_password = Some(p);
    }

    let args = FtpArgs {
        address: config.address.clone(),
        port: config.port,
        directory: config.directory.clone(),
        username: config.username.clone(),
        password: config.password.clone(),
        enable_ftps: config.enable_ftps,
        cert_pem: None,
        key_pem: None,
        passive_ports: None,
        external_ip: None,
        record_store: None,
    };

    let server = FtpServer::new(args).map_err(|e| e.to_string())?;

    // Event bus for FTP activity + record store for the replicator
    let bus = EventBus::new();
    #[cfg(feature = "replication")]
    let server = {
        let store = FtpRecordStore::open(&replication_db_path())
            .map_err(|e| format!("Failed to open record store: {}", e))?;
        server.with_event_bus(bus.clone()).with_record_store(store)
    };
    #[cfg(not(feature = "replication"))]
    let server = server.with_event_bus(bus.clone());

    #[cfg(feature = "replication")]
    let mut generated_broker_key = None;

    // If the user overrode broker settings, restart the replicator with them.
    // Otherwise the launch-time replicator (baked defaults) keeps running.
    #[cfg(feature = "replication")]
    if config
        .broker_url
        .as_deref()
        .map(str::trim)
        .is_some_and(|s| !s.is_empty())
    {
        let new_key = config
            .broker_device_key
            .as_ref()
            .map_or(true, |k| k.trim().is_empty())
            && load_device_key().is_none();
        let device_key = resolve_device_key(config.broker_device_key.as_deref());
        let broker_cfg = BrokerConfig {
            url: effective_broker_url(config.broker_url.as_deref()).unwrap_or_default(),
            device_key: device_key.clone(),
            device_name: effective_device_name(config.broker_device_name.as_deref()),
            approval_timeout_secs: 1800,
            ca_cert: None,
            ca_cert_pem: load_broker_ca_cert(
                effective_broker_cert_path(config.broker_cert_path.as_deref()).as_deref(),
            ),
            danger_disable_cert_verify: false,
            broker_messages: effective_broker_messages(config.broker_messages),
            immutable_naming: effective_immutable_naming(config.immutable_naming),
        };

        if let Some(old) = state.replicator_stop_tx.lock().unwrap().take() {
            let _ = old.send(true);
        }
        match spawn_replicator(window.app_handle().clone(), broker_cfg) {
            Ok(stop_tx) => {
                *state.replicator_stop_tx.lock().unwrap() = Some(stop_tx);
            }
            Err(e) => eprintln!("[Replicator] failed to start: {}", e),
        }

        if new_key {
            generated_broker_key = Some(device_key);
        }
    }

    // Resolve local address for display
    let local_socket =
        rftps::resolve_local_ip().unwrap_or_else(|_| "0.0.0.0:41212".parse().unwrap());
    let display_address = local_socket.ip().to_string();

    let message = format!(
        "FTP server started on {} | Port: {} | User: {}",
        display_address, config.port, config.username
    );

    let (tx, rx) = oneshot::channel();
    *stop_tx_lock = Some(tx);

    {
        let (_, mut event_rx) = bus.subscribe();
        let window_handle = window.clone();
        tokio::spawn(async move {
            while let Some(event) = event_rx.recv().await {
                let msg = match event {
                    FtpEvent::LoggedIn { username } => format!("User {} logged in", username),
                    FtpEvent::LoggedOut { username } => format!("User {} logged out", username),
                    FtpEvent::FileUploaded { username, path, .. } => {
                        format!("User {} uploaded file {}", username, path)
                    }
                    FtpEvent::FileDownloaded { username, path } => {
                        format!("User {} downloaded file {}", username, path)
                    }
                    FtpEvent::DirCreated { username, path } => {
                        format!("User {} created directory {}", username, path)
                    }
                    FtpEvent::DirRemoved { username, path } => {
                        format!("User {} removed directory {}", username, path)
                    }
                    FtpEvent::Renamed { username, from, to } => {
                        format!("User {} renamed {} to {}", username, from, to)
                    }
                    FtpEvent::Deleted { username, path } => {
                        format!("User {} deleted {}", username, path)
                    }
                    FtpEvent::BrokerStatus { .. } => continue,
                    FtpEvent::Replication { .. } => continue,
                };
                let _ = window_handle.emit("ftp-event", serde_json::json!({ "message": msg }));
            }
        });
    }

    let (ready_tx, ready_rx) = oneshot::channel();
    tokio::spawn(async move {
        if let Err(e) = server.run(rx, Some(ready_tx)).await {
            eprintln!("FTP server error: {}", e);
        }
    });

    match ready_rx.await {
        Ok(Ok(())) => {}
        Ok(Err(e)) => {
            *stop_tx_lock = None;
            return Err(e);
        }
        Err(_) => {
            *stop_tx_lock = None;
            return Err("FTP server failed to start".into());
        }
    }

    Ok(StartFtpResponse {
        message,
        password: generated_password,
        address: display_address,
        #[cfg(feature = "replication")]
        broker_device_key: generated_broker_key,
        #[cfg(not(feature = "replication"))]
        broker_device_key: None,
        broker_supported: cfg!(feature = "replication"),
    })
}

#[cfg(feature = "replication")]
#[tauri::command]
async fn register_broker_device(
    broker_url: String,
    device_name: String,
    device_key: Option<String>,
    broker_cert_path: Option<String>,
    immutable_naming: Option<bool>,
) -> Result<RegisterBrokerResponse, String> {
    let url =
        effective_broker_url(Some(&broker_url)).ok_or_else(|| "broker url is empty".to_string())?;
    let key = resolve_device_key(device_key.as_deref());
    let name = effective_device_name(Some(&device_name));
    let config = BrokerConfig {
        url: url.into(),
        device_key: key.clone(),
        device_name: name,
        approval_timeout_secs: 30,
        ca_cert: None,
        ca_cert_pem: load_broker_ca_cert(
            effective_broker_cert_path(broker_cert_path.as_deref()).as_deref(),
        ),
        danger_disable_cert_verify: false,
        broker_messages: true,
        immutable_naming: immutable_naming.unwrap_or(BROKER_IMMUTABLE_NAMING),
    };
    let client = BrokerClient::new(&config).map_err(|e| e.to_string())?;
    client.register().await.map_err(|e| e.to_string())?;

    match client.wait_for_approval().await {
        Ok(()) => {
            let token = client.authenticate().await.map_err(|e| e.to_string())?;
            client
                .fetch_backend_config(&token)
                .await
                .map_err(|e| e.to_string())?;
            Ok(RegisterBrokerResponse {
                status: "active".into(),
                message: Some("device approved, credentials armed".into()),
                device_key: key,
            })
        }
        Err(e) if matches!(e, replicator::BrokerError::PendingApproval) => {
            Ok(RegisterBrokerResponse {
                status: "pending".into(),
                message: Some("device registered - approve it in the broker dashboard".into()),
                device_key: key,
            })
        }
        Err(e) => Ok(RegisterBrokerResponse {
            status: "rejected".into(),
            message: Some(e.to_string()),
            device_key: key,
        }),
    }
}

#[tauri::command]
async fn get_server_info() -> Result<StartFtpResponse, String> {
    let local_socket = rftps::resolve_local_ip().map_err(|e| e.to_string())?;
    Ok(StartFtpResponse {
        message: "Server address resolved".into(),
        password: None,
        address: local_socket.ip().to_string(),
        broker_device_key: None,
        broker_supported: cfg!(feature = "replication"),
    })
}

#[tauri::command]
fn broker_settings_exposed(state: State<'_, AppState>) -> bool {
    state.expose_broker_settings
}

#[cfg(feature = "replication")]
#[derive(Serialize)]
struct BrokerDefaultsResponse {
    broker_messages: bool,
    immutable_naming: bool,
}

#[cfg(feature = "replication")]
#[tauri::command]
fn get_broker_defaults() -> BrokerDefaultsResponse {
    BrokerDefaultsResponse {
        broker_messages: BROKER_MESSAGES,
        immutable_naming: BROKER_IMMUTABLE_NAMING,
    }
}

#[tauri::command]
async fn stop_ftp_server(state: State<'_, AppState>) -> Result<String, String> {
    let mut stop_tx_lock = state.ftp_stop_tx.lock().await;
    if let Some(tx) = stop_tx_lock.take() {
        let _ = tx.send(());
        Ok("FTP server stopped".into())
    } else {
        Err("FTP server is not running".into())
    }
}

#[derive(Serialize, Deserialize, Clone)]
struct HttpConfig {
    address: String,
    port: u16,
    directory: String,
    username: String,
    password: Option<String>,
    require_password: Option<bool>,
    enable_https: Option<bool>,
    cert_pem: Option<String>,
    key_pem: Option<String>,
    token: Option<String>,
    external_host: Option<String>,
    max_upload_size: Option<u64>,
}

#[derive(Serialize)]
struct StartHttpResponse {
    message: String,
    url: String,
    address: String,
    port: u16,
    password: Option<String>,
    qr_data_url: String,
}

#[tauri::command]
async fn start_http_server(
    window: tauri::Window,
    state: State<'_, AppState>,
    mut config: HttpConfig,
) -> Result<StartHttpResponse, String> {
    let mut stop_tx_lock = state.http_stop_tx.lock().await;
    if stop_tx_lock.is_some() {
        return Err("HTTP server is already running".into());
    }

    let require_password = config.require_password.unwrap_or(false);
    let mut generated_password = None;
    if require_password && config.password.as_ref().map_or(true, |p| p.is_empty()) {
        let p = rftps::utils::generate_random_string(10);
        config.password = Some(p.clone());
        generated_password = Some(p);
    }

    let enable_https = config.enable_https.unwrap_or(false);
    let (cert_pem, key_pem) = if enable_https {
        let dir = app_data_dir();
        let cert = config
            .cert_pem
            .clone()
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| dir.join("cert.pem").to_string_lossy().into_owned());
        let key = config
            .key_pem
            .clone()
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| dir.join("key.pem").to_string_lossy().into_owned());
        (Some(cert), Some(key))
    } else {
        (None, None)
    };

    let args = HttpArgs {
        address: config.address.clone(),
        port: config.port,
        directory: config.directory.clone(),
        username: config.username.clone(),
        password: config.password.clone(),
        require_password,
        enable_https: Some(enable_https),
        cert_pem,
        key_pem,
        external_host: config.external_host.clone(),
        record_store: None,
        token: config.token.clone(),
        no_qr: true,
        max_upload_size: config.max_upload_size,
    };

    let server = HttpServer::new(args).map_err(|e| e.to_string())?;

    let bus = EventBus::new();
    #[cfg(feature = "replication")]
    let server = {
        let store = FtpRecordStore::open(&replication_db_path())
            .map_err(|e| format!("Failed to open record store: {}", e))?;
        server.with_event_bus(bus.clone()).with_record_store(store)
    };
    #[cfg(not(feature = "replication"))]
    let server = server.with_event_bus(bus.clone());

    let info = server.info().map_err(|e| e.to_string())?;

    {
        let (_, mut event_rx) = bus.subscribe();
        let window_handle = window.clone();
        tokio::spawn(async move {
            while let Some(event) = event_rx.recv().await {
                let msg = match event {
                    FtpEvent::FileUploaded { username, path, .. } => {
                        format!("User {} uploaded file {} (HTTP)", username, path)
                    }
                    _ => continue,
                };
                let _ = window_handle.emit("ftp-event", serde_json::json!({ "message": msg }));
            }
        });
    }

    let (tx, rx) = oneshot::channel();
    let (ready_tx, ready_rx) = oneshot::channel();
    *stop_tx_lock = Some(tx);

    tokio::spawn(async move {
        if let Err(e) = server.run(rx, Some(ready_tx)).await {
            eprintln!("HTTP server error: {}", e);
        }
    });

    match ready_rx.await {
        Ok(Ok(())) => {}
        Ok(Err(e)) => {
            *stop_tx_lock = None;
            return Err(e);
        }
        Err(_) => {
            *stop_tx_lock = None;
            return Err("HTTP server failed to start".into());
        }
    }

    let message = format!("HTTP server started at {}", info.url);

    Ok(StartHttpResponse {
        message,
        url: info.url,
        address: info.address,
        port: info.port,
        password: generated_password.or(info.password),
        qr_data_url: info.qr_data_url,
    })
}

#[tauri::command]
async fn stop_http_server(state: State<'_, AppState>) -> Result<String, String> {
    let mut stop_tx_lock = state.http_stop_tx.lock().await;
    if let Some(tx) = stop_tx_lock.take() {
        let _ = tx.send(());
        Ok("HTTP server stopped".into())
    } else {
        Err("HTTP server is not running".into())
    }
}

#[tauri::command]
async fn stop_organization(state: State<'_, AppState>) -> Result<String, String> {
    let terminate_lock = state.organizer_terminate.lock().await;
    if let Some(flag) = terminate_lock.as_ref() {
        flag.store(true, std::sync::atomic::Ordering::SeqCst);
        Ok("Organization stop signal sent".into())
    } else {
        Err("No organization process found to stop".into())
    }
}

#[tauri::command]
async fn run_organization(
    window: tauri::Window,
    state: State<'_, AppState>,
    config: OrganizeConfig,
) -> Result<String, String> {
    let mut running = state.organizer_running.lock().await;
    if *running {
        return Err("Organization is already in progress".into());
    }
    *running = true;
    drop(running);

    let source = std::path::PathBuf::from(config.source);
    let destination = std::path::PathBuf::from(config.destination);
    let mut organizer =
        Organizer::new(source, destination, config.dry_run).with_copy(config.use_copy);

    organizer = organizer.with_locale(timekeeper::locale::resolve_locale(config.locale.as_deref()));

    let fallback = config.fallback.as_deref().unwrap_or("unknown");
    organizer = organizer.with_fallback(match fallback {
        "modified" => timekeeper::metadata::FallbackStrategy::Modified,
        "created" => timekeeper::metadata::FallbackStrategy::Created,
        _ => timekeeper::metadata::FallbackStrategy::None,
    });

    if let Some(p) = config.exiftool_path {
        organizer = organizer.with_exiftool(std::path::PathBuf::from(p));
    }

    let stats = Arc::new(Stats::new());
    let terminate_flag = Arc::new(std::sync::atomic::AtomicBool::new(false));

    // Store terminate flag for stop command
    *state.organizer_terminate.lock().await = Some(Arc::clone(&terminate_flag));

    let (done_tx, mut done_rx) = tokio::sync::oneshot::channel::<()>();

    // Spawn progress monitor
    let timer_stats = Arc::clone(&stats);
    let timer_window = window.clone();
    tokio::spawn(async move {
        loop {
            tokio::select! {
                _ = tokio::time::sleep(tokio::time::Duration::from_millis(500)) => {
                    let total = timer_stats.total.load(std::sync::atomic::Ordering::SeqCst);
                    let processed = timer_stats.processed.load(std::sync::atomic::Ordering::SeqCst);
                    let errors = timer_stats.errors.load(std::sync::atomic::Ordering::SeqCst);

                    let _ = timer_window.emit(
                        "org-progress",
                        serde_json::json!({
                            "total": total,
                            "processed": processed,
                            "errors": errors
                        }),
                    );
                }
                _ = &mut done_rx => break,
            }
        }
    });

    // Run in a blocking task
    let result = tokio::task::spawn_blocking({
        let stats = Arc::clone(&stats);
        move || {
            organizer
                .run(stats, terminate_flag)
                .map_err(|e| e.to_string())
        }
    })
    .await;

    // Emit final summary with full stats (incl. dry-run previews)
    let _ = window.emit(
        "org-progress",
        serde_json::json!({
            "total": stats.total.load(std::sync::atomic::Ordering::SeqCst),
            "processed": stats.processed.load(std::sync::atomic::Ordering::SeqCst),
            "errors": stats.errors.load(std::sync::atomic::Ordering::SeqCst),
            "exif": stats.exif_count.load(std::sync::atomic::Ordering::SeqCst),
            "fallback": stats.fallback_count.load(std::sync::atomic::Ordering::SeqCst),
            "skipped": stats.skipped.load(std::sync::atomic::Ordering::SeqCst),
            "fallback_mode": fallback,
            "dry_run": config.dry_run,
            "done": true,
        }),
    );

    // Ensure flag is reset and monitor is stopped
    *state.organizer_running.lock().await = false;
    *state.organizer_terminate.lock().await = None;
    let _ = done_tx.send(());

    let result = result.map_err(|e| e.to_string())?;

    match result {
        Ok(_) => Ok("Organization complete".into()),
        Err(e) => Err(e),
    }
}

#[tauri::command]
async fn run_backup(source: String, destination: String, dedupe: String) -> Result<String, String> {
    let method = match dedupe.as_str() {
        "hash" => DeduplicationMethod::Hash,
        _ => DeduplicationMethod::SizeAndTime,
    };

    let manager = BackupManager::new(method);
    let src_path = std::path::PathBuf::from(source);
    let dest_path = std::path::PathBuf::from(destination);

    tokio::task::spawn_blocking(move || manager.backup(&src_path, &dest_path))
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())?;

    Ok("Backup complete".into())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let expose_broker_settings = std::env::args().any(|a| a == "--expose-broker-settings");

    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState {
            ftp_stop_tx: Mutex::new(None),
            http_stop_tx: Mutex::new(None),
            replicator_stop_tx: std::sync::Mutex::new(None),
            organizer_running: Mutex::new(false),
            organizer_terminate: Mutex::new(None),
            expose_broker_settings,
        })
        .setup(|app| {
            let app_data_dir = dirs::data_dir()
                .map(|d| d.join("ExifFlow"))
                .unwrap_or_else(|| std::path::PathBuf::from("."));

            if let Err(e) = std::fs::create_dir_all(&app_data_dir) {
                eprintln!("Failed to create app data directory: {}", e);
                return Ok(());
            }

            let salt_path = app
                .path()
                .app_local_data_dir()
                .unwrap_or_else(|_| app_data_dir.clone())
                .join("salt.txt");
            app.handle()
                .plugin(tauri_plugin_stronghold::Builder::with_argon2(&salt_path).build())?;

            let cert_dest = app_data_dir.join("cert.pem");
            let key_dest = app_data_dir.join("key.pem");

            if !cert_dest.exists() {
                let cert_content = include_str!("../../certs/cert.pem");
                if let Err(e) = std::fs::write(&cert_dest, cert_content) {
                    eprintln!("Failed to write cert.pem: {}", e);
                }
            }

            if !key_dest.exists() {
                let key_content = include_str!("../../certs/key.pem");
                if let Err(e) = std::fs::write(&key_dest, key_content) {
                    eprintln!("Failed to write key.pem: {}", e);
                }
            }

            #[cfg(feature = "replication")]
            {
                if let Some(broker_cfg) = resolve_default_broker_config() {
                    match spawn_replicator(app.handle().clone(), broker_cfg) {
                        Ok(stop_tx) => {
                            *app.state::<AppState>().replicator_stop_tx.lock().unwrap() =
                                Some(stop_tx);
                        }
                        Err(e) => eprintln!("[Replicator] failed to start: {}", e),
                    }
                }
            }

            Ok(())
        });

    #[cfg(feature = "replication")]
    let builder = builder.invoke_handler(tauri::generate_handler![
        start_ftp_server,
        stop_ftp_server,
        start_http_server,
        stop_http_server,
        get_server_info,
        register_broker_device,
        broker_settings_exposed,
        get_broker_defaults,
        get_stronghold_master_password,
        run_organization,
        stop_organization,
        run_backup
    ]);
    #[cfg(not(feature = "replication"))]
    let builder = builder.invoke_handler(tauri::generate_handler![
        start_ftp_server,
        stop_ftp_server,
        start_http_server,
        stop_http_server,
        get_server_info,
        broker_settings_exposed,
        get_stronghold_master_password,
        run_organization,
        stop_organization,
        run_backup
    ]);

    builder
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
