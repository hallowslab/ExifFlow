import React, { useState, useEffect, useRef } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getVersion } from '@tauri-apps/api/app';
import {
  Server,
  Settings,
  FolderTree,
  HardDrive,
  Terminal,
  Activity,
  Copy,
  Trash2,
  Upload
} from 'lucide-react';
import { open, confirm, message } from '@tauri-apps/plugin-dialog';
import FtpPanel from './components/panels/FtpPanel';
import HttpPanel from './components/panels/HttpPanel';
import OrganizePanel from './components/panels/OrganizePanel';
import BackupPanel from './components/panels/BackupPanel';
import SettingsPanel from './components/panels/SettingsPanel';
import { loadFtpPassword, saveFtpPassword, loadHttpPassword, saveHttpPassword, setVaultResetHandler, clearVaultPasswords } from './lib/vault';
import { friendlyError } from './lib/errors';
import { translateBackendMessage } from './lib/backendMessages';
import { createTranslator, resolveLanguage, LanguageContext } from './i18n';
import './App.css';

const SETTINGS_STORAGE_KEY = 'exifflow.settings.v1';

const FALLBACK_PATHS = {
  upload: 'Pictures/ExifFlow/Uploads',
  organized: 'Pictures/ExifFlow/Organized',
  backup: 'Pictures/ExifFlow/Backup'
};

const DEFAULT_APP_SETTINGS = {
  ftp: {
    uploadPath: FALLBACK_PATHS.upload,
    user: 'user',
    address: '0.0.0.0',
    port: 41212,
    password: ''
  },
  broker: {
    overrideDefaults: false,
    url: '',
    deviceName: '',
    deviceKey: '',
    certPath: '',
    messages: false,
    immutableNaming: false
  },
  http: {
    uploadPath: FALLBACK_PATHS.upload,
    user: 'recv',
    address: '0.0.0.0',
    port: 41213,
    password: '',
    enableHttps: false,
    requirePassword: false
  },
  organize: {
    source: FALLBACK_PATHS.upload,
    destination: FALLBACK_PATHS.organized,
    method: 'copy',
    locale: 'system',
    fallback: 'unknown'
  },
  backup: {
    source: FALLBACK_PATHS.organized,
    destination: FALLBACK_PATHS.backup
  },
  tool: {
    exiftoolPath: ''
  },
  system: {
    logLimit: 50,
    powerUserMode: false,
    language: 'system'
  }
};

function buildDefaultSettings(paths) {
  return {
    ...DEFAULT_APP_SETTINGS,
    ftp: { ...DEFAULT_APP_SETTINGS.ftp, uploadPath: paths.upload },
    http: { ...DEFAULT_APP_SETTINGS.http, uploadPath: paths.upload },
    organize: {
      ...DEFAULT_APP_SETTINGS.organize,
      source: paths.upload,
      destination: paths.organized
    },
    backup: {
      ...DEFAULT_APP_SETTINGS.backup,
      source: paths.organized,
      destination: paths.backup
    }
  };
}

// Migrate old hard-coded C:/ExifFlow defaults to the platform Pictures/ExifFlow paths.
function migrateLegacyPaths(settings, defaults) {
  const legacy = {
    upload: 'C:/ExifFlow/Uploads',
    organized: 'C:/ExifFlow/Organized',
    backup: 'D:/Backups/ExifFlow'
  };
  const map = (value, oldValue, newValue) => (value === oldValue ? newValue : value);
  return {
    ...settings,
    ftp: {
      ...settings.ftp,
      uploadPath: map(settings.ftp.uploadPath, legacy.upload, defaults.ftp.uploadPath)
    },
    http: {
      ...settings.http,
      uploadPath: map(settings.http.uploadPath, legacy.upload, defaults.http.uploadPath)
    },
    organize: {
      ...settings.organize,
      source: map(settings.organize.source, legacy.upload, defaults.organize.source),
      destination: map(settings.organize.destination, legacy.organized, defaults.organize.destination)
    },
    backup: {
      ...settings.backup,
      source: map(settings.backup.source, legacy.organized, defaults.backup.source),
      destination: map(settings.backup.destination, legacy.backup, defaults.backup.destination)
    }
  };
}

function App() {
  const [activeTab, setActiveTab] = useState('http');
  const [appVersion, setAppVersion] = useState('');
  const [ftpStatus, setFtpStatus] = useState('offline');
  const [brokerStatus, setBrokerStatus] = useState('idle');
  const [brokerSupported, setBrokerSupported] = useState(true);
  const [brokerSettingsExposed, setBrokerSettingsExposed] = useState(false);
  const [brokerMessagesDefault, setBrokerMessagesDefault] = useState(false);
  const [brokerDefaults, setBrokerDefaults] = useState({
    url: '',
    device_name: '',
    cert_path: '',
    broker_messages: false,
    immutable_naming: false
  });
  const [isRegistering, setIsRegistering] = useState(false);
  const [isOrganizing, setIsOrganizing] = useState(false);
  const [logs, setLogs] = useState([]);
  const [logLimit, setLogLimit] = useState(DEFAULT_APP_SETTINGS.system.logLimit);
  const [isPowerUser, setIsPowerUser] = useState(DEFAULT_APP_SETTINGS.system.powerUserMode);
  const [appSettings, setAppSettings] = useState(DEFAULT_APP_SETTINGS);
  const [progress, setProgress] = useState({ total: 0, processed: 0, errors: 0, done: false });
  const brokerMessagesRef = useRef(DEFAULT_APP_SETTINGS.broker.messages);
  const t = createTranslator(resolveLanguage(appSettings.system.language));
  const tRef = useRef(t);
  tRef.current = t;

  useEffect(() => {
    document.documentElement.lang = resolveLanguage(appSettings.system.language);
  }, [appSettings.system.language]);

  // FTP Config
  const [ftpConfig, setFtpConfig] = useState({
    address: DEFAULT_APP_SETTINGS.ftp.address,
    port: DEFAULT_APP_SETTINGS.ftp.port,
    directory: DEFAULT_APP_SETTINGS.ftp.uploadPath,
    username: DEFAULT_APP_SETTINGS.ftp.user,
    password: '',
    enable_ftps: true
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
  const [httpError, setHttpError] = useState('');
  const [ftpError, setFtpError] = useState('');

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
      password: settings.ftp.password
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
    let active = true;
    setVaultResetHandler(() => addLog(tRef.current('app.vaultReset')));

    (async () => {
      const paths = await invoke('get_default_paths').catch(() => FALLBACK_PATHS);
      const defaults = buildDefaultSettings(paths);
      let mergedSettings = defaults;
      try {
        const storedSettings = localStorage.getItem(SETTINGS_STORAGE_KEY);
        if (storedSettings) {
          const parsed = JSON.parse(storedSettings);
          const legacyBroker = parsed.broker ? {} : {
            overrideDefaults: !!(
              parsed.ftp?.brokerUrl ||
              parsed.ftp?.brokerDeviceName ||
              parsed.ftp?.brokerDeviceKey ||
              parsed.ftp?.brokerCertPath ||
              parsed.ftp?.brokerMessages ||
              parsed.ftp?.immutableNaming
            ),
            url: parsed.ftp?.brokerUrl || '',
            deviceName: parsed.ftp?.brokerDeviceName || '',
            deviceKey: parsed.ftp?.brokerDeviceKey || '',
            certPath: parsed.ftp?.brokerCertPath || '',
            messages: !!parsed.ftp?.brokerMessages,
            immutableNaming: !!parsed.ftp?.immutableNaming
          };
          mergedSettings = migrateLegacyPaths({
            ftp: { ...defaults.ftp, ...(parsed.ftp || {}) },
            broker: { ...defaults.broker, ...legacyBroker, ...(parsed.broker || {}) },
            http: { ...defaults.http, ...(parsed.http || {}) },
            organize: { ...defaults.organize, ...(parsed.organize || {}) },
            backup: { ...defaults.backup, ...(parsed.backup || {}) },
            tool: { ...defaults.tool, ...(parsed.tool || {}) },
            system: { ...defaults.system, ...(parsed.system || {}) }
          }, defaults);
        }
      } catch (error) {
        console.error('Failed to load settings:', error);
      }

      // Load vault passwords before applying settings so they are not overwritten
      // by the settings state update (and always win over empty localStorage values).
      const [ftpPw, httpPw] = await Promise.all([loadFtpPassword(), loadHttpPassword()]);
      if (!active) return;
      const finalSettings = {
        ...mergedSettings,
        ftp: { ...mergedSettings.ftp, password: ftpPw || mergedSettings.ftp.password || '' },
        http: { ...mergedSettings.http, password: httpPw || mergedSettings.http.password || '' }
      };
      setAppSettings(finalSettings);
      applySettingsToConfigs(finalSettings);
      if (finalSettings.broker?.overrideDefaults) {
        invoke('apply_broker_settings', {
          settings: {
            override_defaults: true,
            url: finalSettings.broker.url || null,
            device_name: finalSettings.broker.deviceName || null,
            device_key: finalSettings.broker.deviceKey || null,
            cert_path: finalSettings.broker.certPath || null,
            broker_messages: finalSettings.broker.messages,
            immutable_naming: finalSettings.broker.immutableNaming
          }
        }).then((res) => {
          if (res?.device_key) {
            setAppSettings((prev) => ({
              ...prev,
              broker: { ...prev.broker, deviceKey: res.device_key }
            }));
          }
        }).catch(() => { });
      }
    })();

    // Listen for progress updates from backend
    const unlistenOrg = listen('org-progress', (event) => {
      setProgress(event.payload);
      if (event.payload.done) {
        const { total, exif, fallback, fallback_mode, skipped, errors, dry_run } = event.payload;
        const modeKey = fallback_mode === 'modified'
          ? 'organize.modeModified'
          : fallback_mode === 'created'
            ? 'organize.modeCreated'
            : 'organize.modeUnknown';
        addLog(tRef.current(dry_run ? 'app.orgDryRunSummary' : 'app.orgSummary', {
          exif,
          fallback,
          fallbackMode: tRef.current(modeKey),
          skipped,
          errors,
          total
        }));
      } else {
        addLog(tRef.current('app.processed', {
          processed: event.payload.processed,
          total: event.payload.total,
          errors: event.payload.errors
        }));
      }
    });

    // Listen for FTP events
    const unlistenFtp = listen('ftp-event', (event) => {
      addLog(translateBackendMessage(event.payload.message, tRef.current));
    });

    // Listen for broker status events
    const unlistenBroker = listen('broker-status', (event) => {
      const { status, message } = event.payload;
      setBrokerStatus(status);
      if (brokerMessagesRef.current) {
        addLog(tRef.current('app.brokerStatus', { message: message || status }));
      }
    });

    // Listen for replication results (shown only when printing is on)
    const unlistenReplication = listen('replication', (event) => {
      if (!brokerMessagesRef.current) return;
      const { path, ok, error } = event.payload;
      if (ok) {
        addLog(tRef.current('app.replicated', { path }));
      } else {
        addLog(tRef.current('app.replicationFailed', { path, error }));
      }
    });

    // Program version, shown in the sidebar footer
    getVersion().then(setAppVersion).catch(() => { });

    invoke('detect_rtss').then(async (detected) => {
      if (detected) {
        const text = tRef.current('app.rtssWarning');
        addLog(text);
        await message(text, { title: 'ExifFlow', kind: 'warning' }).catch(() => { });
      }
    }).catch(() => { });

    // Get initial server address + capability flags
    invoke('get_server_info').then(res => {
      setServerInfo(prev => ({ ...prev, address: res.address }));
      setBrokerSupported(res.broker_supported !== false);
    }).catch(() => { });

    // Broker settings are only exposed when the app was launched with the flag
    invoke('broker_settings_exposed').then(setBrokerSettingsExposed).catch(() => { });

    // Effective broker defaults (env overrides over build.toml) - shown in
    // Settings and used unless the user enables "Override shipped defaults".
    invoke('get_broker_defaults').then(d => {
      setBrokerMessagesDefault(d.broker_messages);
      setBrokerDefaults({
        url: d.url || '',
        device_name: d.device_name || '',
        cert_path: d.cert_path || '',
        broker_messages: !!d.broker_messages,
        immutable_naming: !!d.immutable_naming
      });
    }).catch(() => { });

    return () => {
      active = false;
      setVaultResetHandler(null);
      unlistenOrg.then((fn) => fn());
      unlistenFtp.then((fn) => fn());
      unlistenBroker.then((fn) => fn());
      unlistenReplication.then((fn) => fn());
    };
  }, []);

  useEffect(() => {
    brokerMessagesRef.current = appSettings.broker.overrideDefaults
      ? appSettings.broker.messages
      : brokerMessagesDefault;
  }, [appSettings.broker.messages, appSettings.broker.overrideDefaults, brokerMessagesDefault]);

  const updateAppSettings = (section, field, value) => {
    setAppSettings((prev) => ({
      ...prev,
      [section]: {
        ...prev[section],
        [field]: value
      }
    }));
  };


  const persistBrokerDeviceKey = (key) => {
    setAppSettings((prev) => {
      const next = { ...prev, broker: { ...prev.broker, deviceKey: key } };
      try {
        const { password: _password, ...ftpStored } = next.ftp;
        const { password: _httpPassword, ...httpStored } = next.http;
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({
          ...next,
          ftp: ftpStored,
          http: httpStored
        }));
      } catch (e) {
        console.error('Failed to persist broker device key:', e);
      }
      return next;
    });
  };

  const applyBrokerSettings = async (broker) => {
    try {
      const res = await invoke('apply_broker_settings', {
        settings: {
          override_defaults: !!broker.overrideDefaults,
          url: broker.url || null,
          device_name: broker.deviceName || null,
          device_key: broker.deviceKey || null,
          cert_path: broker.certPath || null,
          broker_messages: broker.messages,
          immutable_naming: broker.immutableNaming
        }
      });
      if (res?.device_key) {
        persistBrokerDeviceKey(res.device_key);
        addLog(t('app.generatedDeviceKey', { key: res.device_key.slice(0, 12) }));
      }
      return res;
    } catch (err) {
      // Command is not registered in builds without the replication feature.
      console.warn('Failed to apply broker settings:', err);
      return null;
    }
  };

    const handleDeleteAllData = async () => {
      try {
        const confirmed = await confirm(t('settings.deleteAllConfirm'), {
          title: 'ExifFlow',
          kind: 'warning'
        });
        if (!confirmed) return;
        localStorage.clear();
        await invoke('delete_all_app_data');
        await invoke('restart_app');
      } catch (err) {
        addLog(t('app.error', { message: friendlyError(err, t) }));
      }
    };

  const handleResetSettings = async () => {
    try {
      const confirmed = await confirm(t('settings.resetConfirm'), {
        title: 'ExifFlow',
        kind: 'warning'
      });
      if (!confirmed) return;
      const paths = await invoke('get_default_paths').catch(() => FALLBACK_PATHS);
      const defaults = buildDefaultSettings(paths);
      localStorage.removeItem(SETTINGS_STORAGE_KEY);
      setAppSettings(defaults);
      applySettingsToConfigs(defaults);
      await clearVaultPasswords().catch((e) => {
        console.error('Failed to clear vault passwords:', e);
      });
      if (brokerSupported) {
        await applyBrokerSettings(defaults.broker);
      }
      addLog(t('app.settingsReset'));
    } catch (err) {
      addLog(t('app.error', { message: friendlyError(err, t) }));
    }
  };

  const handleSaveSettings = async () => {
    try {
      const { password: _password, ...ftpStored } = appSettings.ftp;
      const { password: _httpPassword, ...httpStored } = appSettings.http;
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({
        ...appSettings,
        ftp: ftpStored,
        http: httpStored
      }));
      await Promise.all([
        saveFtpPassword(appSettings.ftp.password).catch((e) =>
          addLog(t('app.saveVaultFailed', { error: e }))
        ),
        saveHttpPassword(appSettings.http.password).catch((e) =>
          addLog(t('app.saveHttpVaultFailed', { error: e }))
        )
      ]);
      applySettingsToConfigs(appSettings);
      if (brokerSupported) {
        await applyBrokerSettings(appSettings.broker);
      }
      addLog(t('app.settingsSaved'));
    } catch (error) {
      addLog(t('app.saveSettingsFailed', { error }));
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
      addLog(t('app.error', { message: friendlyError(err, t) }));
    }
  };

  const browseFile = async (onPicked) => {
    try {
      const selected = await open({ multiple: false });
      if (typeof selected === 'string') onPicked(selected);
    } catch (err) {
      addLog(t('app.error', { message: friendlyError(err, t) }));
    }
  };

  const clearLogs = () => {
    setLogs([]);
  };

  const copyLogs = () => {
    const text = logs.join('\n');
    navigator.clipboard.writeText(text);
    addLog(t('log.copied'));
  };

  const handleStartFtp = async () => {
    setFtpError('');
    try {
      const vaultPassword = await loadFtpPassword();
      const effectivePassword = ftpConfig.password || vaultPassword || null;
      const res = await invoke('start_ftp_server', {
        config: {
          ...ftpConfig,
          password: effectivePassword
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
      addLog(translateBackendMessage(res.message, t));
    } catch (err) {
      const msg = friendlyError(err, t);
      setFtpError(msg);
      addLog(t('app.error', { message: msg }));
    }
  };

  const handleRegisterBroker = async () => {
    if (isRegistering) return;

    setIsRegistering(true);
    setBrokerStatus('registering');
    try {
      const broker = appSettings.broker;
      const res = await invoke('register_broker_device', {
        brokerUrl: broker.overrideDefaults ? broker.url : '',
        deviceName: broker.overrideDefaults ? broker.deviceName : '',
        deviceKey: broker.deviceKey || null,
        brokerCertPath: broker.overrideDefaults ? (broker.certPath || null) : null,
        immutableNaming: broker.overrideDefaults ? broker.immutableNaming : null
      });
      let nextBroker = broker;
      if (res.device_key && res.device_key !== broker.deviceKey) {
        updateAppSettings('broker', 'deviceKey', res.device_key);
        persistBrokerDeviceKey(res.device_key);
        nextBroker = { ...broker, deviceKey: res.device_key };
        addLog(t('app.generatedDeviceKey', { key: res.device_key.slice(0, 12) }));
      }
      if (brokerSupported) {
        await applyBrokerSettings(nextBroker);
      }
      setBrokerStatus(res.status);
      addLog(t('app.brokerResult', { message: translateBackendMessage(res.message || res.status, t) }));
    } catch (err) {
      setBrokerStatus('error');
      addLog(t('app.error', { message: friendlyError(err, t) }));
    } finally {
      setIsRegistering(false);
    }
  };

  const handleStopFtp = async () => {
    try {
      const res = await invoke('stop_ftp_server');
      setFtpStatus('offline');
      setFtpError('');
      addLog(translateBackendMessage(res, t));
    } catch (err) {
      addLog(t('app.error', { message: friendlyError(err, t) }));
    }
  };

  const handleStartHttp = async () => {
    setHttpError('');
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
      addLog(translateBackendMessage(res.message, t));
    } catch (err) {
      const msg = friendlyError(err, t);
      setHttpError(msg);
      addLog(t('app.error', { message: msg }));
    }
  };

  const handleStopHttp = async () => {
    try {
      const res = await invoke('stop_http_server');
      setHttpStatus('offline');
      setHttpError('');
      addLog(translateBackendMessage(res, t));
    } catch (err) {
      addLog(t('app.error', { message: friendlyError(err, t) }));
    }
  };

  const handleRunOrganize = async () => {
    if (isOrganizing) return;

    setIsOrganizing(true);
    setProgress({ total: 0, processed: 0, errors: 0, done: false });

    try {
      addLog(t('app.startingOrg'));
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
      addLog(translateBackendMessage(res, t));
    } catch (err) {
      addLog(t('app.error', { message: friendlyError(err, t) }));
    } finally {
      setIsOrganizing(false);
    }
  };

  const handleStopOrganize = async () => {
    try {
      addLog(t('app.stopSignal'));
      const res = await invoke('stop_organization');
      addLog(translateBackendMessage(res, t));
    } catch (err) {
      addLog(t('app.error', { message: friendlyError(err, t) }));
    }
  };

  const handleRunBackup = async () => {
    try {
      addLog(t('app.startingBackup'));
      const res = await invoke('run_backup', {
        source: backupConfig.source,
        destination: backupConfig.destination,
        dedupe: backupConfig.dedupe
      });
      addLog(translateBackendMessage(res, t));
    } catch (err) {
      addLog(t('app.error', { message: friendlyError(err, t) }));
    }
  };

  const renderContent = () => {
    switch (activeTab) {
      case 'ftp':
        return (
          <FtpPanel
            ftpConfig={ftpConfig}
            setFtpConfig={setFtpConfig}
            ftpStatus={ftpStatus}
            ftpError={ftpError}
            serverInfo={serverInfo}
            isPowerUser={isPowerUser}
            handleStartFtp={handleStartFtp}
            handleStopFtp={handleStopFtp}
            browseDirectory={browseDirectory}
          />
        );
      case 'http':
        return (
          <HttpPanel
            httpConfig={httpConfig}
            setHttpConfig={setHttpConfig}
            httpStatus={httpStatus}
            httpInfo={httpInfo}
            httpError={httpError}
            isPowerUser={isPowerUser}
            handleStartHttp={handleStartHttp}
            handleStopHttp={handleStopHttp}
            browseDirectory={browseDirectory}
          />
        );
      case 'organize':
        return (
          <OrganizePanel
            orgConfig={orgConfig}
            setOrgConfig={setOrgConfig}
            progress={progress}
            isOrganizing={isOrganizing}
            isPowerUser={isPowerUser}
            appSettings={appSettings}
            handleRunOrganize={handleRunOrganize}
            handleStopOrganize={handleStopOrganize}
            browseDirectory={browseDirectory}
          />
        );
      case 'backup':
        return (
          <BackupPanel
            backupConfig={backupConfig}
            setBackupConfig={setBackupConfig}
            isPowerUser={isPowerUser}
            handleRunBackup={handleRunBackup}
            browseDirectory={browseDirectory}
          />
        );
      case 'settings':
        return (
          <SettingsPanel
            appSettings={appSettings}
            updateAppSettings={updateAppSettings}
            handleSaveSettings={handleSaveSettings}
            handleResetSettings={handleResetSettings}
            handleDeleteAllData={handleDeleteAllData}

            browseDirectory={browseDirectory}
            browseFile={browseFile}
            brokerSupported={brokerSupported}
            brokerSettingsExposed={brokerSettingsExposed}
            brokerDefaults={brokerDefaults}
            brokerStatus={brokerStatus}
            isRegistering={isRegistering}
            handleRegisterBroker={handleRegisterBroker}
          />
        );
      default:
        return null;
    }
  };
  return (
    <LanguageContext.Provider value={t}>
    <>
      <div className="sidebar">
        <div className="logo-area">
          <HardDrive color="var(--accent-cyan)" />
          <h1>ExifFlow</h1>
        </div>

        <div className={`nav-item ${activeTab === 'http' ? 'active' : ''}`} onClick={() => setActiveTab('http')}>
          <Upload size={20} /> {t('nav.browserUpload')}
        </div>
        <div className={`nav-item ${activeTab === 'ftp' ? 'active' : ''}`} onClick={() => setActiveTab('ftp')}>
          <Server size={20} /> {t('nav.ftpUpload')}
        </div>
        <div className={`nav-item ${activeTab === 'organize' ? 'active' : ''}`} onClick={() => setActiveTab('organize')}>
          <FolderTree size={20} /> {t('nav.organizer')}
        </div>
        <div className={`nav-item ${activeTab === 'backup' ? 'active' : ''}`} onClick={() => setActiveTab('backup')}>
          <HardDrive size={20} /> {t('nav.backup')}
        </div>
        <div className={`nav-item ${activeTab === 'settings' ? 'active' : ''}`} onClick={() => setActiveTab('settings')}>
          <Settings size={20} /> {t('nav.settings')}
        </div>

        <div style={{ marginTop: 'auto', padding: '20px 0', borderTop: '1px solid var(--glass-border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Activity size={12} /> {t('nav.systemReady')}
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
              <Terminal size={14} /> {t('log.title')}
            </div>
            <div className="log-controls">
              <button className="icon-btn" title={t('log.copy')} onClick={copyLogs}>
                <Copy size={14} />
              </button>
              <button className="icon-btn" title={t('log.clear')} onClick={clearLogs}>
                <Trash2 size={14} />
              </button>
            </div>
          </div>
          <div className="log-content">
            {logs.map((log, i) => (
              <div key={i} className="log-entry">{log}</div>
            ))}
            {logs.length === 0 && <div style={{ color: '#333' }}>{t('log.empty')}</div>}
          </div>
        </div>
      </main>
    </>
    </LanguageContext.Provider>
  );
}

export default App;
