import React, { useState, useEffect, useRef } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getVersion } from '@tauri-apps/api/app';
import {
  Server,
  Settings,
  FolderTree,
  HardDrive,
  Play,
  Square,
  Terminal,
  Activity,
  Copy,
  Trash2,
  Upload
} from 'lucide-react';
import { open } from '@tauri-apps/plugin-dialog';
import SettingsGroup from './components/Accordion';
import { loadFtpPassword, saveFtpPassword, loadHttpPassword, saveHttpPassword } from './lib/vault';
import './App.css';

const SETTINGS_STORAGE_KEY = 'exifflow.settings.v1';

const DEFAULT_APP_SETTINGS = {
  ftp: {
    uploadPath: 'C:/ExifFlow/Uploads',
    user: 'user',
    address: '0.0.0.0',
    port: 41212,
    password: '',
    brokerUrl: '',
    brokerDeviceName: '',
    brokerDeviceKey: '',
    brokerMessages: false,
    brokerCertPath: '',
    immutableNaming: false
  },
  http: {
    uploadPath: 'C:/ExifFlow/Uploads',
    user: 'recv',
    address: '0.0.0.0',
    port: 41213,
    password: '',
    enableHttps: false,
    requirePassword: false
  },
  organize: {
    source: 'C:/ExifFlow/Uploads',
    destination: 'C:/ExifFlow/Organized',
    method: 'copy',
    locale: 'system',
    fallback: 'unknown'
  },
  backup: {
    source: 'C:/ExifFlow/Organized',
    destination: 'D:/Backups/ExifFlow'
  },
  tool: {
    exiftoolPath: ''
  },
  system: {
    logLimit: 50,
    powerUserMode: false
  }
};

function PathInput({ value, onChange, onBrowse, placeholder }) {
  return (
    <div style={{ display: 'flex', gap: '8px', alignItems: 'stretch' }}>
      <input
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        style={{ flex: 1, minWidth: 0 }}
      />
      <button type="button" className="btn btn-secondary" onClick={onBrowse}>Browse...</button>
    </div>
  );
}

function App() {
  const [activeTab, setActiveTab] = useState('http');
  const [appVersion, setAppVersion] = useState('');
  const [ftpStatus, setFtpStatus] = useState('offline');
  const [brokerStatus, setBrokerStatus] = useState('idle');
  const [brokerSupported, setBrokerSupported] = useState(true);
  const [brokerSettingsExposed, setBrokerSettingsExposed] = useState(false);
  const [brokerOverride, setBrokerOverride] = useState(false);
  const [brokerMessagesDefault, setBrokerMessagesDefault] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [isOrganizing, setIsOrganizing] = useState(false);
  const [logs, setLogs] = useState([]);
  const [logLimit, setLogLimit] = useState(DEFAULT_APP_SETTINGS.system.logLimit);
  const [isPowerUser, setIsPowerUser] = useState(DEFAULT_APP_SETTINGS.system.powerUserMode);
  const [appSettings, setAppSettings] = useState(DEFAULT_APP_SETTINGS);
  const [progress, setProgress] = useState({ total: 0, processed: 0, errors: 0, done: false });
  const brokerMessagesRef = useRef(DEFAULT_APP_SETTINGS.ftp.brokerMessages);

  // FTP Config
  const [ftpConfig, setFtpConfig] = useState({
    address: DEFAULT_APP_SETTINGS.ftp.address,
    port: DEFAULT_APP_SETTINGS.ftp.port,
    directory: DEFAULT_APP_SETTINGS.ftp.uploadPath,
    username: DEFAULT_APP_SETTINGS.ftp.user,
    password: '',
    enable_ftps: true,
    brokerUrl: DEFAULT_APP_SETTINGS.ftp.brokerUrl,
    brokerDeviceName: DEFAULT_APP_SETTINGS.ftp.brokerDeviceName,
    brokerDeviceKey: DEFAULT_APP_SETTINGS.ftp.brokerDeviceKey,
    brokerCertPath: DEFAULT_APP_SETTINGS.ftp.brokerCertPath,
    immutableNaming: DEFAULT_APP_SETTINGS.ftp.immutableNaming
  });
  const [serverInfo, setServerInfo] = useState({ address: '', port: 0, username: '', password: '', directory: '' });

  // HTTP Config
  const [httpConfig, setHttpConfig] = useState({
    address: DEFAULT_APP_SETTINGS.http.address,
    port: DEFAULT_APP_SETTINGS.http.port,
    directory: DEFAULT_APP_SETTINGS.http.uploadPath,
    username: DEFAULT_APP_SETTINGS.http.user,
    password: '',
    enableHttps: DEFAULT_APP_SETTINGS.http.enableHttps,
    requirePassword: DEFAULT_APP_SETTINGS.http.requirePassword
  });
  const [httpStatus, setHttpStatus] = useState('offline');
  const [httpInfo, setHttpInfo] = useState({ url: '', qrDataUrl: '', password: '', address: '', port: 0 });

  // Organize Config
  const [orgConfig, setOrgConfig] = useState({
    source: DEFAULT_APP_SETTINGS.organize.source,
    destination: DEFAULT_APP_SETTINGS.organize.destination,
    dryRun: false,
    useCopy: DEFAULT_APP_SETTINGS.organize.method === 'copy', // Safe by default
    locale: DEFAULT_APP_SETTINGS.organize.locale,
    fallback: DEFAULT_APP_SETTINGS.organize.fallback,
    fallbackOverride: false
  });

  // Backup Config
  const [backupConfig, setBackupConfig] = useState({
    source: DEFAULT_APP_SETTINGS.backup.source,
    destination: DEFAULT_APP_SETTINGS.backup.destination,
    dedupe: 'size_time'
  });

  const applySettingsToConfigs = (settings) => {
    setFtpConfig((prev) => ({
      ...prev,
      address: settings.ftp.address,
      port: settings.ftp.port,
      directory: settings.ftp.uploadPath,
      username: settings.ftp.user,
      password: settings.ftp.password,
      brokerUrl: settings.ftp.brokerUrl,
      brokerDeviceName: settings.ftp.brokerDeviceName,
      brokerDeviceKey: settings.ftp.brokerDeviceKey,
      brokerCertPath: settings.ftp.brokerCertPath,
      immutableNaming: settings.ftp.immutableNaming
    }));
    setHttpConfig((prev) => ({
      ...prev,
      address: settings.http.address,
      port: settings.http.port,
      directory: settings.http.uploadPath,
      username: settings.http.user,
      password: settings.http.password,
      enableHttps: settings.http.enableHttps,
      requirePassword: settings.http.requirePassword
    }));
    setOrgConfig((prev) => ({
      ...prev,
      source: settings.organize.source,
      destination: settings.organize.destination,
      useCopy: settings.organize.method === 'copy',
      locale: settings.organize.locale || 'system',
      fallback: settings.organize.fallback || 'unknown'
    }));
    setBackupConfig((prev) => ({
      ...prev,
      source: settings.backup.source,
      destination: settings.backup.destination
    }));
    setLogLimit(settings.system.logLimit);
    setIsPowerUser(settings.system.powerUserMode);
  };

  useEffect(() => {
    try {
      const storedSettings = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (storedSettings) {
        const parsed = JSON.parse(storedSettings);
        const mergedSettings = {
          ftp: { ...DEFAULT_APP_SETTINGS.ftp, ...(parsed.ftp || {}) },
          http: { ...DEFAULT_APP_SETTINGS.http, ...(parsed.http || {}) },
          organize: { ...DEFAULT_APP_SETTINGS.organize, ...(parsed.organize || {}) },
          backup: { ...DEFAULT_APP_SETTINGS.backup, ...(parsed.backup || {}) },
          tool: { ...DEFAULT_APP_SETTINGS.tool, ...(parsed.tool || {}) },
          system: { ...DEFAULT_APP_SETTINGS.system, ...(parsed.system || {}) }
        };
        setAppSettings(mergedSettings);
        applySettingsToConfigs(mergedSettings);
      }
    } catch (error) {
      console.error('Failed to load settings:', error);
    }

    // Load the saved FTP password from the secure vault
    loadFtpPassword().then((pw) => {
      if (pw) {
        setAppSettings((prev) => ({ ...prev, ftp: { ...prev.ftp, password: pw } }));
        setFtpConfig((prev) => ({ ...prev, password: pw }));
      }
    });

    // Load the saved HTTP password from the secure vault
    loadHttpPassword().then((pw) => {
      if (pw) {
        setAppSettings((prev) => ({ ...prev, http: { ...prev.http, password: pw } }));
        setHttpConfig((prev) => ({ ...prev, password: pw }));
      }
    });

    // Listen for progress updates from backend
    const unlistenOrg = listen('org-progress', (event) => {
      setProgress(event.payload);
      if (event.payload.done) {
        const { total, exif, fallback, fallback_mode, skipped, errors, dry_run } = event.payload;
        addLog(`${dry_run ? 'DRY RUN' : 'Organization'} summary: ${exif} by EXIF, ${fallback} fallback (${fallback_mode}), ${skipped} skipped, ${errors} errors of ${total}`);
      } else {
        addLog(`Processed: ${event.payload.processed}/${event.payload.total} (Errors: ${event.payload.errors})`);
      }
    });

    // Listen for FTP events
    const unlistenFtp = listen('ftp-event', (event) => {
      addLog(event.payload.message);
    });

    // Listen for broker status events
    const unlistenBroker = listen('broker-status', (event) => {
      const { status, message } = event.payload;
      setBrokerStatus(status);
      if (brokerMessagesRef.current) {
        addLog(`Broker: ${message || status}`);
      }
    });

    // Listen for replication results (shown only when printing is on)
    const unlistenReplication = listen('replication', (event) => {
      if (!brokerMessagesRef.current) return;
      const { path, ok, error } = event.payload;
      if (ok) {
        addLog(`Broker: replicated ${path}`);
      } else {
        addLog(`Broker: replication failed ${path}: ${error}`);
      }
    });

    // Program version, shown in the sidebar footer
    getVersion().then(setAppVersion).catch(() => { });

    // Get initial server address + capability flags
    invoke('get_server_info').then(res => {
      setServerInfo(prev => ({ ...prev, address: res.address }));
      setBrokerSupported(res.broker_supported !== false);
    }).catch(() => { });

    // Broker settings are only exposed when the app was launched with the flag
    invoke('broker_settings_exposed').then(setBrokerSettingsExposed).catch(() => { });

    // Baked defaults from build.toml (e.g. broker_messages) - the GUI honors
    // these unless the user overrides them.
    invoke('get_broker_defaults').then(d => {
      setBrokerMessagesDefault(d.broker_messages);
    }).catch(() => { });

    return () => {
      unlistenOrg.then((fn) => fn());
      unlistenFtp.then((fn) => fn());
      unlistenBroker.then((fn) => fn());
      unlistenReplication.then((fn) => fn());
    };
  }, []);

  useEffect(() => {
    brokerMessagesRef.current = brokerOverride
      ? appSettings.ftp.brokerMessages
      : brokerMessagesDefault;
  }, [appSettings.ftp.brokerMessages, brokerOverride, brokerMessagesDefault]);

  const updateAppSettings = (section, field, value) => {
    setAppSettings((prev) => ({
      ...prev,
      [section]: {
        ...prev[section],
        [field]: value
      }
    }));
  };

  const handleSaveSettings = () => {
    try {
      const { password: _password, ...ftpStored } = appSettings.ftp;
      const { password: _httpPassword, ...httpStored } = appSettings.http;
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({
        ...appSettings,
        ftp: ftpStored,
        http: httpStored
      }));
      saveFtpPassword(appSettings.ftp.password).catch((e) =>
        addLog(`Failed to save password to vault: ${e}`)
      );
      saveHttpPassword(appSettings.http.password).catch((e) =>
        addLog(`Failed to save HTTP password to vault: ${e}`)
      );
      applySettingsToConfigs(appSettings);
      addLog('Settings saved and applied');
    } catch (error) {
      addLog(`Failed to save settings: ${error}`);
    }
  };

  const addLog = (msg) => {
    setLogs((prev) => [`[${new Date().toLocaleTimeString()}] ${msg}`, ...prev].slice(0, logLimit));
  };

  const browseDirectory = async (onPicked) => {
    try {
      const selected = await open({ directory: true, multiple: false });
      if (typeof selected === 'string') onPicked(selected);
    } catch (err) {
      addLog(`Error: ${err}`);
    }
  };

  const browseFile = async (onPicked) => {
    try {
      const selected = await open({ multiple: false });
      if (typeof selected === 'string') onPicked(selected);
    } catch (err) {
      addLog(`Error: ${err}`);
    }
  };

  const clearLogs = () => {
    setLogs([]);
  };

  const copyLogs = () => {
    const text = logs.join('\n');
    navigator.clipboard.writeText(text);
    addLog("Logs copied to clipboard");
  };

  const handleStartFtp = async () => {
    try {
      const vaultPassword = await loadFtpPassword();
      const effectivePassword = ftpConfig.password || vaultPassword || null;
      const res = await invoke('start_ftp_server', {
        config: {
          ...ftpConfig,
          password: effectivePassword,
          broker_url: brokerOverride ? (appSettings.ftp.brokerUrl || null) : null,
          broker_device_name: brokerOverride ? appSettings.ftp.brokerDeviceName : null,
          broker_device_key: brokerOverride ? appSettings.ftp.brokerDeviceKey : null,
          broker_messages: brokerOverride ? appSettings.ftp.brokerMessages : null,
          broker_cert_path: brokerOverride ? (appSettings.ftp.brokerCertPath || null) : null,
          immutable_naming: brokerOverride ? appSettings.ftp.immutableNaming : null
        }
      });
      setFtpStatus('online');
      setServerInfo({
        address: res.address,
        port: ftpConfig.port,
        username: ftpConfig.username,
        password: effectivePassword || res.password || '',
        directory: ftpConfig.directory
      });
      if (res.broker_device_key) {
        setFtpConfig((prev) => ({ ...prev, brokerDeviceKey: res.broker_device_key }));
        setAppSettings((prev) => ({
          ...prev,
          ftp: { ...prev.ftp, brokerDeviceKey: res.broker_device_key }
        }));
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({
          ...appSettings,
          ftp: { ...appSettings.ftp, brokerDeviceKey: res.broker_device_key }
        }));
        addLog(`Generated broker device key: ${res.broker_device_key.slice(0, 12)}...`);
      }
      addLog(res.message);
    } catch (err) {
      addLog(`Error: ${err}`);
    }
  };

  const handleRegisterBroker = async () => {
    if (isRegistering) return;

    setIsRegistering(true);
    setBrokerStatus('registering');
    try {
      const res = await invoke('register_broker_device', {
        brokerUrl: appSettings.ftp.brokerUrl,
        deviceName: appSettings.ftp.brokerDeviceName,
        deviceKey: appSettings.ftp.brokerDeviceKey || null,
        brokerCertPath: appSettings.ftp.brokerCertPath || null,
        immutableNaming: appSettings.ftp.immutableNaming
      });
      if (res.device_key && res.device_key !== appSettings.ftp.brokerDeviceKey) {
        updateAppSettings('ftp', 'brokerDeviceKey', res.device_key);
        setFtpConfig((prev) => ({ ...prev, brokerDeviceKey: res.device_key }));
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({
          ...appSettings,
          ftp: { ...appSettings.ftp, brokerDeviceKey: res.device_key }
        }));
        addLog(`Generated broker device key: ${res.device_key.slice(0, 12)}...`);
      }
      setBrokerStatus(res.status);
      addLog(`Broker: ${res.message || res.status}`);
    } catch (err) {
      setBrokerStatus('error');
      addLog(`Error: ${err}`);
    } finally {
      setIsRegistering(false);
    }
  };

  const handleStopFtp = async () => {
    try {
      const res = await invoke('stop_ftp_server');
      setFtpStatus('offline');
      addLog(res);
    } catch (err) {
      addLog(`Error: ${err}`);
    }
  };

  const handleStartHttp = async () => {
    try {
      const vaultPassword = await loadHttpPassword();
      const effectivePassword = httpConfig.password || vaultPassword || null;
      const res = await invoke('start_http_server', {
        config: {
          address: httpConfig.address,
          port: httpConfig.port,
          directory: httpConfig.directory,
          username: httpConfig.username,
          password: effectivePassword,
          require_password: httpConfig.requirePassword,
          enable_https: httpConfig.enableHttps,
          cert_pem: null,
          key_pem: null,
          token: null,
          external_host: null,
          max_upload_size: null
        }
      });
      setHttpStatus('online');
      setHttpInfo({
        url: res.url,
        qrDataUrl: res.qr_data_url,
        password: effectivePassword || res.password || '',
        address: res.address,
        port: res.port
      });
      addLog(res.message);
    } catch (err) {
      addLog(`Error: ${err}`);
    }
  };

  const handleStopHttp = async () => {
    try {
      const res = await invoke('stop_http_server');
      setHttpStatus('offline');
      addLog(res);
    } catch (err) {
      addLog(`Error: ${err}`);
    }
  };

  const handleRunOrganize = async () => {
    if (isOrganizing) return;

    setIsOrganizing(true);
    setProgress({ total: 0, processed: 0, errors: 0, done: false });

    try {
      addLog("Starting file organization...");
      const res = await invoke('run_organization', {
        config: {
          source: orgConfig.source,
          destination: orgConfig.destination,
          dry_run: orgConfig.dryRun,
          use_copy: orgConfig.useCopy,
          locale: orgConfig.locale || 'system',
          fallback: orgConfig.fallbackOverride ? orgConfig.fallback : (appSettings.organize.fallback || 'unknown')
        }
      });
      addLog(res);
    } catch (err) {
      addLog(`Error: ${err}`);
    } finally {
      setIsOrganizing(false);
    }
  };

  const handleStopOrganize = async () => {
    try {
      addLog("Sending stop signal...");
      const res = await invoke('stop_organization');
      addLog(res);
    } catch (err) {
      addLog(`Error: ${err}`);
    }
  };

  const handleRunBackup = async () => {
    try {
      addLog("Starting backup...");
      const res = await invoke('run_backup', {
        source: backupConfig.source,
        destination: backupConfig.destination,
        dedupe: backupConfig.dedupe
      });
      addLog(res);
    } catch (err) {
      addLog(`Error: ${err}`);
    }
  };

  const renderContent = () => {
    switch (activeTab) {
      case 'ftp':
        return (
          <div className="panel animate-fade-in">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
              <h2>FTP Server Control</h2>
              <div className={`status-badge ${ftpStatus === 'online' ? 'status-online' : 'status-offline'}`}>
                <Activity size={14} /> {ftpStatus.toUpperCase()}
              </div>
            </div>

            {isPowerUser && (
              <div className="form-group animate-fade-in">
                <label>Listen Address</label>
                <input value={ftpConfig.address} onChange={e => setFtpConfig({ ...ftpConfig, address: e.target.value })} />
              </div>
            )}

            <div className={`grid-${isPowerUser ? '2' : '1'}`}>
              {isPowerUser && (
                <div className="form-group animate-fade-in">
                  <label>Port</label>
                  <input type="number" value={ftpConfig.port} onChange={e => setFtpConfig({ ...ftpConfig, port: parseInt(e.target.value) })} />
                </div>
              )}
              <div className="form-group">
                <label>Storage Directory</label>
                <PathInput
                  value={ftpConfig.directory}
                  onChange={e => setFtpConfig({ ...ftpConfig, directory: e.target.value })}
                  onBrowse={() => browseDirectory(p => setFtpConfig(prev => ({ ...prev, directory: p })))}
                />
              </div>
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label>Username</label>
                <input value={ftpConfig.username} onChange={e => setFtpConfig({ ...ftpConfig, username: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Password (Auto-gen if empty)</label>
                <input type="password" value={ftpConfig.password} onChange={e => setFtpConfig({ ...ftpConfig, password: e.target.value })} placeholder="******" />
              </div>
            </div>

            {isPowerUser && (
              <div className="form-group animate-fade-in" style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '10px' }}>
                <input type="checkbox" style={{ width: 'auto' }} checked={ftpConfig.enable_ftps} onChange={e => setFtpConfig({ ...ftpConfig, enable_ftps: e.target.checked })} />
                <label style={{ marginBottom: 0 }}>Enable FTPS (SSL/TLS Encryption)</label>
              </div>
            )}

            {ftpStatus === 'online' && (
              <div style={{ marginTop: '20px', padding: '16px', background: 'rgba(0, 255, 255, 0.05)', borderRadius: '8px', border: '1px solid var(--accent-cyan)' }}>
                <h4 style={{ color: 'var(--accent-cyan)', margin: '0 0 8px 0' }}>Connection Info</h4>
                <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.7 }}>
                  <div>Address: <strong>{serverInfo.address}</strong></div>
                  <div>Port: <strong>{serverInfo.port || ftpConfig.port}</strong></div>
                  <div>Username: <strong>{serverInfo.username || ftpConfig.username}</strong></div>
                  <div>Password: <code style={{ background: 'rgba(0,0,0,0.3)', padding: '2px 6px', borderRadius: '4px' }}>{serverInfo.password}</code></div>
                </div>
                <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid rgba(0, 255, 255, 0.2)', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                  Storage Directory: <strong>{serverInfo.directory || ftpConfig.directory}</strong>
                </div>
              </div>
            )}

            <div style={{ marginTop: '20px', display: 'flex', gap: '12px' }}>
              {ftpStatus === 'offline' ? (
                <button className="btn btn-primary" onClick={handleStartFtp}>
                  <Play size={18} /> START SERVER
                </button>
              ) : (
                <button className="btn btn-stop" onClick={handleStopFtp}>
                  <Square size={18} /> STOP SERVER
                </button>
              )}
            </div>
          </div>
        );
      case 'http':
        return (
          <div className="panel animate-fade-in">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
              <h2>Browser Upload (HTTP)</h2>
              <div className={`status-badge ${httpStatus === 'online' ? 'status-online' : 'status-offline'}`}>
                <Activity size={14} /> {httpStatus.toUpperCase()}
              </div>
            </div>

            {isPowerUser && (
              <div className="form-group animate-fade-in">
                <label>Listen Address</label>
                <input value={httpConfig.address} onChange={e => setHttpConfig({ ...httpConfig, address: e.target.value })} />
              </div>
            )}

            <div className={`grid-${isPowerUser ? '2' : '1'}`}>
              {isPowerUser && (
                <div className="form-group animate-fade-in">
                  <label>Port</label>
                  <input type="number" value={httpConfig.port} onChange={e => setHttpConfig({ ...httpConfig, port: parseInt(e.target.value) })} />
                </div>
              )}
              <div className="form-group">
                <label>Storage Directory</label>
                <PathInput
                  value={httpConfig.directory}
                  onChange={e => setHttpConfig({ ...httpConfig, directory: e.target.value })}
                  onBrowse={() => browseDirectory(p => setHttpConfig(prev => ({ ...prev, directory: p })))}
                />
              </div>
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label>Username</label>
                <input value={httpConfig.username} onChange={e => setHttpConfig({ ...httpConfig, username: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Password (used when required)</label>
                <input type="password" value={httpConfig.password} onChange={e => setHttpConfig({ ...httpConfig, password: e.target.value })} placeholder="******" />
              </div>
            </div>

            <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '10px' }}>
              <input type="checkbox" style={{ width: 'auto' }} checked={httpConfig.requirePassword} onChange={e => setHttpConfig({ ...httpConfig, requirePassword: e.target.checked })} />
              <label style={{ marginBottom: 0 }}>Require username and password to pair</label>
            </div>

            {isPowerUser && (
              <div className="form-group animate-fade-in" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input type="checkbox" style={{ width: 'auto' }} checked={httpConfig.enableHttps} onChange={e => setHttpConfig({ ...httpConfig, enableHttps: e.target.checked })} />
                <label style={{ marginBottom: 0 }}>Enable HTTPS (self-signed certificate)</label>
              </div>
            )}

            {httpStatus === 'online' && (
              <div style={{ marginTop: '20px', padding: '16px', background: 'rgba(0, 255, 255, 0.05)', borderRadius: '8px', border: '1px solid var(--accent-cyan)', textAlign: 'center' }}>
                <h4 style={{ color: 'var(--accent-cyan)', margin: '0 0 12px 0' }}>Scan to upload</h4>
                {httpInfo.qrDataUrl && (
                  <img src={httpInfo.qrDataUrl} alt="Pairing QR code" width={220} height={220} style={{ background: '#fff', borderRadius: '8px', padding: '8px' }} />
                )}
                <div style={{ marginTop: '12px', fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.7, textAlign: 'left' }}>
                  <div>URL: <code style={{ background: 'rgba(0,0,0,0.3)', padding: '2px 6px', borderRadius: '4px', overflowWrap: 'anywhere' }}>{httpInfo.url}</code></div>
                  <div>Address: <strong>{httpInfo.address}</strong></div>
                  <div>Port: <strong>{httpInfo.port || httpConfig.port}</strong></div>
                  <div>Username: <strong>{httpConfig.username}</strong></div>
                  {httpInfo.password && (
                    <div>Password: <code style={{ background: 'rgba(0,0,0,0.3)', padding: '2px 6px', borderRadius: '4px' }}>{httpInfo.password}</code></div>
                  )}
                </div>
              </div>
            )}

            <div style={{ marginTop: '20px', display: 'flex', gap: '12px' }}>
              {httpStatus === 'offline' ? (
                <button className="btn btn-primary" onClick={handleStartHttp}>
                  <Play size={18} /> START SERVER
                </button>
              ) : (
                <button className="btn btn-stop" onClick={handleStopHttp}>
                  <Square size={18} /> STOP SERVER
                </button>
              )}
            </div>
          </div>
        );
      case 'organize':
        return (
          <div className="panel">
            <h2>Media Organizer</h2>
            <div className="form-group">
              <label>Source Directory</label>
              <PathInput
                value={orgConfig.source}
                onChange={e => setOrgConfig({ ...orgConfig, source: e.target.value })}
                onBrowse={() => browseDirectory(p => setOrgConfig(prev => ({ ...prev, source: p })))}
              />
            </div>
            <div className="form-group">
              <label>Destination Directory</label>
              <PathInput
                value={orgConfig.destination}
                onChange={e => setOrgConfig({ ...orgConfig, destination: e.target.value })}
                onBrowse={() => browseDirectory(p => setOrgConfig(prev => ({ ...prev, destination: p })))}
              />
            </div>
            <div className={`grid-${isPowerUser ? '2' : '1'}`}>
              <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input type="checkbox" style={{ width: 'auto' }} checked={orgConfig.useCopy} onChange={e => setOrgConfig({ ...orgConfig, useCopy: e.target.checked })} />
                <label style={{ marginBottom: 0 }}>Copy instead of move</label>
              </div>
              {isPowerUser && (
                <div className="form-group animate-fade-in" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input type="checkbox" style={{ width: 'auto' }} checked={orgConfig.dryRun} onChange={e => setOrgConfig({ ...orgConfig, dryRun: e.target.checked })} />
                  <label style={{ marginBottom: 0 }}>Dry Run (Preview)</label>
                </div>
              )}
            </div>

            <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input
                type="checkbox"
                style={{ width: 'auto' }}
                checked={orgConfig.fallbackOverride}
                onChange={e => setOrgConfig({ ...orgConfig, fallbackOverride: e.target.checked })}
              />
              <label style={{ marginBottom: 0 }}>Override default for files without EXIF data</label>
            </div>
            <div className="form-group">
              <label>
                Files Without EXIF Data
                {!orgConfig.fallbackOverride && (
                  <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
                    {' '}(using settings default)
                  </span>
                )}
              </label>
              <select
                value={orgConfig.fallbackOverride ? orgConfig.fallback : (appSettings.organize.fallback || 'unknown')}
                disabled={!orgConfig.fallbackOverride}
                onChange={e => setOrgConfig({ ...orgConfig, fallback: e.target.value })}
              >
                <option value="unknown">Sort into "unknown" folder</option>
                <option value="modified">Use modified time</option>
                <option value="created">Use creation time</option>
              </select>
            </div>

            {progress.total > 0 && (
              <div style={{ marginBottom: '20px' }}>
                <label>Progress: {progress.processed} / {progress.total}</label>
                <div style={{ height: '8px', background: 'rgba(255,255,255,0.1)', borderRadius: '4px', overflow: 'hidden' }}>
                  <div style={{ height: '100%', background: 'var(--accent-cyan)', width: `${(progress.processed / progress.total) * 100}%`, transition: 'width 0.3s' }}></div>
                </div>
              </div>
            )}

            {progress.done && (
              <div style={{ marginBottom: '20px', padding: '14px', background: 'rgba(0, 255, 255, 0.05)', borderRadius: '8px', border: '1px solid var(--accent-cyan)' }}>
                <h4 style={{ margin: '0 0 10px 0', color: 'var(--accent-cyan)' }}>
                  {progress.dry_run ? 'DRY RUN SUMMARY' : 'ORGANIZATION SUMMARY'}
                </h4>
                <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.7 }}>
                  <div>Total files: <strong>{progress.total}</strong></div>
                  <div>Organized by EXIF date: <strong>{progress.exif}</strong></div>
                  <div>Fallback ({progress.fallback_mode}): <strong>{progress.fallback}</strong></div>
                  <div>Skipped (already sorted): <strong>{progress.skipped}</strong></div>
                  <div>Errors: <strong>{progress.errors}</strong></div>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: '12px' }}>
              <button
                className={`btn btn-primary ${isOrganizing ? 'btn-disabled' : ''}`}
                onClick={handleRunOrganize}
                disabled={isOrganizing}
                style={{ flex: 1 }}
              >
                {isOrganizing ? (
                  <>
                    <Activity className="animate-spin" size={18} /> PROCESSING...
                  </>
                ) : (
                  <>
                    <Play size={18} /> RUN ORGANIZATION
                  </>
                )}
              </button>

              {isOrganizing && (
                <button className="btn btn-stop" onClick={handleStopOrganize}>
                  <Square size={18} /> STOP
                </button>
              )}
            </div>
          </div>
        );
      case 'backup':
        return (
          <div className="panel">
            <h2>Backup & Mirror</h2>
            <div className="form-group">
              <label>Source directory (To backup)</label>
              <PathInput
                value={backupConfig.source}
                onChange={e => setBackupConfig({ ...backupConfig, source: e.target.value })}
                onBrowse={() => browseDirectory(p => setBackupConfig(prev => ({ ...prev, source: p })))}
              />
            </div>
            <div className="form-group">
              <label>Backup Destination</label>
              <PathInput
                value={backupConfig.destination}
                onChange={e => setBackupConfig({ ...backupConfig, destination: e.target.value })}
                onBrowse={() => browseDirectory(p => setBackupConfig(prev => ({ ...prev, destination: p })))}
              />
            </div>
            {isPowerUser && (
              <div className="form-group animate-fade-in">
                <label>Deduplication Method</label>
                <select value={backupConfig.dedupe} onChange={e => setBackupConfig({ ...backupConfig, dedupe: e.target.value })}>
                  <option value="size_time">Size & Modified Time (Fast)</option>
                  <option value="hash">File Hash (Secure)</option>
                </select>
              </div>
            )}
            <button className="btn btn-primary" onClick={handleRunBackup}>
              <HardDrive size={18} /> RUN BACKUP
            </button>
          </div>
        );
      case 'settings':
        return (
          <div className="panel">
            <h2>General Settings</h2>

            <SettingsGroup title="HTTP Upload Settings">
              <div className="form-group">
                <label>Default Upload Path</label>
                <PathInput
                  value={appSettings.http.uploadPath}
                  onChange={(e) => updateAppSettings('http', 'uploadPath', e.target.value)}
                  onBrowse={() => browseDirectory(p => updateAppSettings('http', 'uploadPath', p))}
                  placeholder="Default: C:/ExifFlow/Uploads"
                />
              </div>

              <div className="form-group">
                <label>Default User</label>
                <input
                  value={appSettings.http.user}
                  onChange={(e) => updateAppSettings('http', 'user', e.target.value)}
                  placeholder="recv"
                />
              </div>

              <div className="grid-2">
                <div className="form-group">
                  <label>Default Port</label>
                  <input
                    type="number"
                    value={appSettings.http.port}
                    onChange={(e) => updateAppSettings('http', 'port', parseInt(e.target.value, 10) || 41213)}
                  />
                </div>
                <div className="form-group">
                  <label>Default Listen Address (Power User)</label>
                  <input
                    value={appSettings.http.address}
                    onChange={(e) => updateAppSettings('http', 'address', e.target.value)}
                    placeholder="0.0.0.0"
                  />
                </div>
              </div>

              <div className="form-group">
                <label>HTTP Password (stored securely in OS vault)</label>
                <input
                  type="password"
                  value={appSettings.http.password || ''}
                  onChange={(e) => updateAppSettings('http', 'password', e.target.value)}
                  placeholder="Leave empty to auto-generate when required"
                />
                <p className="hint" style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginTop: '6px' }}>
                  Only used when "Require username and password to pair" is enabled.
                </p>
              </div>

              <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input
                  type="checkbox"
                  style={{ width: 'auto' }}
                  checked={appSettings.http.enableHttps}
                  onChange={(e) => updateAppSettings('http', 'enableHttps', e.target.checked)}
                />
                <label style={{ marginBottom: 0 }}>Enable HTTPS by default</label>
              </div>

              <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input
                  type="checkbox"
                  style={{ width: 'auto' }}
                  checked={appSettings.http.requirePassword}
                  onChange={(e) => updateAppSettings('http', 'requirePassword', e.target.checked)}
                />
                <label style={{ marginBottom: 0 }}>Require username and password by default</label>
              </div>
            </SettingsGroup>

            <SettingsGroup title="FTP Settings">
              <div className="form-group">
                <label>Default Upload Path</label>
                <PathInput
                  value={appSettings.ftp.uploadPath}
                  onChange={(e) => updateAppSettings('ftp', 'uploadPath', e.target.value)}
                  onBrowse={() => browseDirectory(p => updateAppSettings('ftp', 'uploadPath', p))}
                  placeholder="Default: C:/ExifFlow/Uploads"
                />
              </div>

              <div className="form-group">
                <label>Default User</label>
                <input
                  value={appSettings.ftp.user}
                  onChange={(e) => updateAppSettings('ftp', 'user', e.target.value)}
                  placeholder="user"
                />
              </div>

              <div className="grid-2">
                <div className="form-group">
                  <label>Default Port</label>
                  <input
                    type="number"
                    value={appSettings.ftp.port}
                    onChange={(e) => updateAppSettings('ftp', 'port', parseInt(e.target.value, 10) || 41212)}
                  />
                </div>
                <div className="form-group">
                  <label>Default Listen Address (Power User)</label>
                  <input
                    value={appSettings.ftp.address}
                    onChange={(e) => updateAppSettings('ftp', 'address', e.target.value)}
                    placeholder="0.0.0.0"
                  />
                </div>
              </div>

              <div className="form-group">
                <label>FTP Password (stored securely in OS vault)</label>
                <input
                  type="password"
                  value={appSettings.ftp.password || ''}
                  onChange={(e) => updateAppSettings('ftp', 'password', e.target.value)}
                  placeholder="Leave empty to auto-generate on start"
                />
                <p className="hint" style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginTop: '6px' }}>
                  Stored encrypted via Stronghold. The FTP tab overrides it for a single run and never persists.
                </p>
              </div>
            </SettingsGroup>

            {brokerSupported && brokerSettingsExposed && (
            <SettingsGroup title="Broker Settings">
              <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input
                  type="checkbox"
                  style={{ width: 'auto' }}
                  checked={brokerOverride}
                  onChange={(e) => setBrokerOverride(e.target.checked)}
                />
                <label style={{ marginBottom: 0 }}>Override shipped defaults</label>
              </div>

              <div className="form-group">
                <label>Broker URL</label>
                <input
                  value={appSettings.ftp.brokerUrl}
                  disabled={!brokerOverride}
                  onChange={(e) => updateAppSettings('ftp', 'brokerUrl', e.target.value)}
                  placeholder="e.g. http://127.0.0.1:8700"
                />
              </div>

              <div className="grid-2">
                <div className="form-group">
                  <label>Device Name</label>
                  <input
                    value={appSettings.ftp.brokerDeviceName}
                    disabled={!brokerOverride}
                    onChange={(e) => updateAppSettings('ftp', 'brokerDeviceName', e.target.value)}
                    placeholder="e.g. studio-pc"
                  />
                </div>
                <div className="form-group">
                  <label>Device Key (auto-generated if empty)</label>
                  <input
                    value={appSettings.ftp.brokerDeviceKey}
                    disabled={!brokerOverride}
                    onChange={(e) => updateAppSettings('ftp', 'brokerDeviceKey', e.target.value)}
                    placeholder="hex seed from `rftps broker keygen`"
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Broker Certificate Path (optional - uses bundled cert if empty)</label>
                <input
                  value={appSettings.ftp.brokerCertPath}
                  disabled={!brokerOverride}
                  onChange={(e) => updateAppSettings('ftp', 'brokerCertPath', e.target.value)}
                  placeholder="e.g. C:/ExifFlow/cert.pem"
                />
              </div>

              <div className="form-group">
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    disabled={!brokerOverride}
                    checked={appSettings.ftp.immutableNaming}
                    onChange={(e) => updateAppSettings('ftp', 'immutableNaming', e.target.checked)}
                  />
                  <span>Immutable naming (prepend UUID to filenames to prevent overwrites)</span>
                </label>
              </div>

              <div style={{ marginTop: '4px' }}>
                <button
                  className={`btn btn-primary ${isRegistering ? 'btn-disabled' : ''}`}
                  onClick={handleRegisterBroker}
                  disabled={isRegistering}
                >
                  {isRegistering ? (
                    <>
                      <Activity className="animate-spin" size={18} /> REGISTERING...
                    </>
                  ) : (
                    <>
                      <Play size={18} /> REGISTER DEVICE
                    </>
                  )}
                </button>
                {brokerStatus !== 'idle' && (
                  <div className={`status-badge ${brokerStatus === 'approved' || brokerStatus === 'active' ? 'status-online' : brokerStatus === 'rejected' || brokerStatus === 'error' ? 'status-offline' : ''}`} style={{ marginTop: '10px' }}>
                    <Activity size={14} /> BROKER: {brokerStatus.toUpperCase()}
                  </div>
                )}
              </div>

              <p className="hint" style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginTop: '12px' }}>
                Registers the device at the broker and waits (up to 30s) for approval.
              </p>

              <div className="form-group" style={{ marginTop: '14px' }}>
                <label>
                  <input
                    type="checkbox"
                    style={{ width: 'auto' }}
                    disabled={!brokerOverride}
                    checked={appSettings.ftp.brokerMessages}
                    onChange={(e) => updateAppSettings('ftp', 'brokerMessages', e.target.checked)}
                  />
                  <text style={{ marginLeft: '8px' }}>Print broker messages</text>
                </label>
                <p className="hint" style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginTop: '6px' }}>
                  Prints broker status and per-file replication results (success or failure) to the log console. Off = no broker messages.
                </p>
              </div>
            </SettingsGroup>
            )}

            <SettingsGroup title="Organizer Settings">
              <div className="form-group">
                <label>Default Organized Source</label>
                <PathInput
                  value={appSettings.organize.source}
                  onChange={(e) => updateAppSettings('organize', 'source', e.target.value)}
                  onBrowse={() => browseDirectory(p => updateAppSettings('organize', 'source', p))}
                  placeholder="Default: C:/ExifFlow/Uploads"
                />
              </div>

              <div className="form-group">
                <label>Default Organized Destination</label>
                <PathInput
                  value={appSettings.organize.destination}
                  onChange={(e) => updateAppSettings('organize', 'destination', e.target.value)}
                  onBrowse={() => browseDirectory(p => updateAppSettings('organize', 'destination', p))}
                  placeholder="Default: C:/ExifFlow/Organized"
                />
              </div>

              <div className="form-group">
                <label>Default Organization Method</label>
                <select
                  value={appSettings.organize.method}
                  onChange={(e) =>
                    updateAppSettings('organize', 'method', e.target.value)
                  }
                >
                  <option value="copy">Copy (Safe/Default)</option>
                  <option value="move">Move (Destructive)</option>
                </select>
              </div>

              <div className="form-group">
                <label>Files Without EXIF Data (Default)</label>
                <select
                  value={appSettings.organize.fallback || 'unknown'}
                  onChange={(e) =>
                    updateAppSettings('organize', 'fallback', e.target.value)
                  }
                >
                  <option value="unknown">Sort into "unknown" folder</option>
                  <option value="modified">Use modified time</option>
                  <option value="created">Use creation time</option>
                </select>
                <p className="hint" style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginTop: '6px' }}>
                  What to do when a file has no EXIF date. Can be overridden per-run on the Organizer page.
                </p>
              </div>

              <div className="form-group">
                <label>Month Language</label>
                <select
                  value={appSettings.organize.locale || 'system'}
                  onChange={(e) =>
                    updateAppSettings('organize', 'locale', e.target.value)
                  }
                >
                  <option value="system">System</option>
                  <option value="en">English</option>
                  <option value="pt">Português</option>
                </select>
                <p className="hint" style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginTop: '6px' }}>
                  Month names in the destination folders (e.g. 2025/07-July vs 2025/07-Julho). System follows the OS language.
                </p>
              </div>
            </SettingsGroup>

            <SettingsGroup title="Backup Settings">
              <div className="form-group">
                <label>Default Backup Source</label>
                <PathInput
                  value={appSettings.backup.source}
                  onChange={(e) => updateAppSettings('backup', 'source', e.target.value)}
                  onBrowse={() => browseDirectory(p => updateAppSettings('backup', 'source', p))}
                  placeholder="Default: C:/ExifFlow/Organized"
                />
              </div>

              <div className="form-group">
                <label>Default Backup Destination</label>
                <PathInput
                  value={appSettings.backup.destination}
                  onChange={(e) => updateAppSettings('backup', 'destination', e.target.value)}
                  onBrowse={() => browseDirectory(p => updateAppSettings('backup', 'destination', p))}
                  placeholder="Default: C:/ExifFlow/Backup"
                />
              </div>
            </SettingsGroup>

            <SettingsGroup title="Tool Settings">
              <div className="form-group">
                <label>ExifTool Path (Optional)</label>
                <PathInput
                  value={appSettings.tool.exiftoolPath}
                  onChange={(e) => updateAppSettings('tool', 'exiftoolPath', e.target.value)}
                  onBrowse={() => browseFile(p => updateAppSettings('tool', 'exiftoolPath', p))}
                  placeholder="Default: system path"
                />
              </div>
            </SettingsGroup>

            <SettingsGroup title="System">
              <div className="form-group">
                <label>Theme</label>
                <div className="status-badge status-online">
                  High-Tech Dark (Active)
                </div>
              </div>

              <div className="form-group">
                <label>Activity Log Limit (Lines)</label>
                <input
                  type="number"
                  value={appSettings.system.logLimit}
                  onChange={(e) =>
                    updateAppSettings(
                      'system',
                      'logLimit',
                      Math.min(500, Math.max(1, parseInt(e.target.value, 10) || 1))
                    )
                  }
                />
              </div>

              <div className="form-group">
                <label>Power User Mode</label>
                <input
                  type="checkbox"
                  checked={appSettings.system.powerUserMode}
                  onChange={(e) => updateAppSettings('system', 'powerUserMode', e.target.checked)}
                />
              </div>
            </SettingsGroup>

            <button className="btn btn-primary" style={{ marginTop: "24px" }} onClick={handleSaveSettings}>
              SAVE SETTINGS
            </button>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <>
      <div className="sidebar">
        <div className="logo-area">
          <HardDrive color="var(--accent-cyan)" />
          <h1>ExifFlow</h1>
        </div>

        <div className={`nav-item ${activeTab === 'http' ? 'active' : ''}`} onClick={() => setActiveTab('http')}>
          <Upload size={20} /> Browser Upload
        </div>
        <div className={`nav-item ${activeTab === 'ftp' ? 'active' : ''}`} onClick={() => setActiveTab('ftp')}>
          <Server size={20} /> FTP Upload
        </div>
        <div className={`nav-item ${activeTab === 'organize' ? 'active' : ''}`} onClick={() => setActiveTab('organize')}>
          <FolderTree size={20} /> Organizer
        </div>
        <div className={`nav-item ${activeTab === 'backup' ? 'active' : ''}`} onClick={() => setActiveTab('backup')}>
          <HardDrive size={20} /> Backup
        </div>
        <div className={`nav-item ${activeTab === 'settings' ? 'active' : ''}`} onClick={() => setActiveTab('settings')}>
          <Settings size={20} /> Settings
        </div>

        <div style={{ marginTop: 'auto', padding: '20px 0', borderTop: '1px solid var(--glass-border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Activity size={12} /> System Ready
            </span>
            {appVersion && <span>v{appVersion}</span>}
          </div>
        </div>
      </div>

      <main className="content">
        {renderContent()}

        <div className="log-area">
          <div className="log-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)' }}>
              <Terminal size={14} /> ACTIVITY LOG
            </div>
            <div className="log-controls">
              <button className="icon-btn" title="Copy Logs" onClick={copyLogs}>
                <Copy size={14} />
              </button>
              <button className="icon-btn" title="Clear Logs" onClick={clearLogs}>
                <Trash2 size={14} />
              </button>
            </div>
          </div>
          <div className="log-content">
            {logs.map((log, i) => (
              <div key={i} className="log-entry">{log}</div>
            ))}
            {logs.length === 0 && <div style={{ color: '#333' }}>No activity recorded...</div>}
          </div>
        </div>
      </main>
    </>
  );
}

export default App;
