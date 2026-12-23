import React from 'react';
import { Activity, Play } from 'lucide-react';
import SettingsGroup from '../Accordion';
import PathInput from '../PathInput';
import { useT } from '../../i18n';

function SettingsPanel({
  appSettings,
  updateAppSettings,
  handleSaveSettings,
  handleResetSettings,
  handleDeleteAllData,
  browseDirectory,
  browseFile,
  brokerSupported,
  brokerSettingsExposed,
  brokerDefaults,
  brokerStatus,
  isRegistering,
  handleRegisterBroker
}) {
  const t = useT();
  const broker = appSettings.broker;
  const brokerOverride = broker.overrideDefaults;
  return (
    <div className="panel">
      <h2>{t('settings.title')}</h2>

      <SettingsGroup title={t('settings.httpSection')}>
        <div className="form-group">
          <label>{t('settings.defaultUploadPath')}</label>
          <PathInput
            value={appSettings.http.uploadPath}
            onChange={(e) => updateAppSettings('http', 'uploadPath', e.target.value)}
            onBrowse={() => browseDirectory(p => updateAppSettings('http', 'uploadPath', p))}
            placeholder={t('settings.uploadPathPlaceholder')}
          />
        </div>

        <div className="form-group">
          <label>{t('settings.defaultUser')}</label>
          <input
            value={appSettings.http.user}
            onChange={(e) => updateAppSettings('http', 'user', e.target.value)}
            placeholder="recv"
          />
        </div>

        <div className="grid-2">
          <div className="form-group">
            <label>{t('settings.defaultPort')}</label>
            <input
              type="number"
              value={appSettings.http.port}
              onChange={(e) => updateAppSettings('http', 'port', parseInt(e.target.value, 10) || 41213)}
            />
          </div>
          <div className="form-group">
            <label>{t('settings.defaultListenAddress')}</label>
            <input
              value={appSettings.http.address}
              onChange={(e) => updateAppSettings('http', 'address', e.target.value)}
              placeholder="0.0.0.0"
            />
          </div>
        </div>

        <div className="form-group">
          <label>{t('settings.httpPassword')}</label>
          <input
            type="password"
            value={appSettings.http.password || ''}
            onChange={(e) => updateAppSettings('http', 'password', e.target.value)}
            placeholder={t('settings.httpPasswordPlaceholder')}
          />
          <p className="hint" style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginTop: '6px' }}>
            {t('settings.httpPasswordHint')}
          </p>
        </div>

        <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <input
            type="checkbox"
            style={{ width: 'auto' }}
            checked={appSettings.http.enableHttps}
            onChange={(e) => updateAppSettings('http', 'enableHttps', e.target.checked)}
          />
          <label style={{ marginBottom: 0 }}>{t('settings.enableHttpsDefault')}</label>
        </div>

        <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <input
            type="checkbox"
            style={{ width: 'auto' }}
            checked={appSettings.http.requirePassword}
            onChange={(e) => updateAppSettings('http', 'requirePassword', e.target.checked)}
          />
          <label style={{ marginBottom: 0 }}>{t('settings.requirePasswordDefault')}</label>
        </div>
      </SettingsGroup>

      <SettingsGroup title={t('settings.ftpSection')}>
        <div className="form-group">
          <label>{t('settings.defaultUploadPath')}</label>
          <PathInput
            value={appSettings.ftp.uploadPath}
            onChange={(e) => updateAppSettings('ftp', 'uploadPath', e.target.value)}
            onBrowse={() => browseDirectory(p => updateAppSettings('ftp', 'uploadPath', p))}
            placeholder={t('settings.uploadPathPlaceholder')}
          />
        </div>

        <div className="form-group">
          <label>{t('settings.defaultUser')}</label>
          <input
            value={appSettings.ftp.user}
            onChange={(e) => updateAppSettings('ftp', 'user', e.target.value)}
            placeholder="user"
          />
        </div>

        <div className="grid-2">
          <div className="form-group">
            <label>{t('settings.defaultPort')}</label>
            <input
              type="number"
              value={appSettings.ftp.port}
              onChange={(e) => updateAppSettings('ftp', 'port', parseInt(e.target.value, 10) || 41212)}
            />
          </div>
          <div className="form-group">
            <label>{t('settings.defaultListenAddress')}</label>
            <input
              value={appSettings.ftp.address}
              onChange={(e) => updateAppSettings('ftp', 'address', e.target.value)}
              placeholder="0.0.0.0"
            />
          </div>
        </div>

        <div className="form-group">
          <label>{t('settings.ftpPassword')}</label>
          <input
            type="password"
            value={appSettings.ftp.password || ''}
            onChange={(e) => updateAppSettings('ftp', 'password', e.target.value)}
            placeholder={t('settings.ftpPasswordPlaceholder')}
          />
          <p className="hint" style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginTop: '6px' }}>
            {t('settings.ftpPasswordHint')}
          </p>
        </div>
      </SettingsGroup>

      {brokerSupported && brokerSettingsExposed && (
        <SettingsGroup title={t('settings.brokerSection')}>
          <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input
              type="checkbox"
              style={{ width: 'auto' }}
              checked={brokerOverride}
              onChange={(e) => updateAppSettings('broker', 'overrideDefaults', e.target.checked)}
            />
            <label style={{ marginBottom: 0 }}>{t('settings.brokerOverride')}</label>
          </div>
          <p className="hint" style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginTop: '6px' }}>
            {t('settings.brokerEffectiveHint')}
          </p>

          <div className="form-group">
            <label>{t('settings.brokerUrl')}</label>
            <input
              value={brokerOverride ? (broker.url || brokerDefaults.url) : brokerDefaults.url}
              disabled={!brokerOverride}
              onChange={(e) => updateAppSettings('broker', 'url', e.target.value)}
              placeholder={brokerDefaults.url ? t('settings.defaultPrefix', { value: brokerDefaults.url }) : t('settings.brokerUrlPlaceholder')}
            />
          </div>

          <div className="grid-2">
            <div className="form-group">
              <label>{t('settings.deviceName')}</label>
              <input
                value={brokerOverride ? (broker.deviceName || brokerDefaults.device_name) : brokerDefaults.device_name}
                disabled={!brokerOverride}
                onChange={(e) => updateAppSettings('broker', 'deviceName', e.target.value)}
                placeholder={t('settings.deviceNamePlaceholder')}
              />
            </div>
            <div className="form-group">
              <label>{t('settings.deviceKey')}</label>
              <input
                value={broker.deviceKey}
                disabled={!brokerOverride}
                onChange={(e) => updateAppSettings('broker', 'deviceKey', e.target.value)}
                placeholder={t('settings.deviceKeyPlaceholder')}
              />
            </div>
          </div>

          <div className="form-group">
            <label>{t('settings.brokerCert')}</label>
            <input
              value={brokerOverride ? (broker.certPath || brokerDefaults.cert_path) : brokerDefaults.cert_path}
              disabled={!brokerOverride}
              onChange={(e) => updateAppSettings('broker', 'certPath', e.target.value)}
              placeholder={brokerDefaults.cert_path ? t('settings.defaultPrefix', { value: brokerDefaults.cert_path }) : t('settings.brokerCertPlaceholder')}
            />
          </div>

          <div className="form-group">
            <label className="checkbox-label">
              <input
                type="checkbox"
                disabled={!brokerOverride}
                checked={brokerOverride ? broker.immutableNaming : brokerDefaults.immutable_naming}
                onChange={(e) => updateAppSettings('broker', 'immutableNaming', e.target.checked)}
              />
              <span>{t('settings.immutableNaming')}</span>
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
                  <Activity className="animate-spin" size={18} /> {t('settings.registering')}
                </>
              ) : (
                <>
                  <Play size={18} /> {t('settings.registerDevice')}
                </>
              )}
            </button>
            {brokerStatus !== 'idle' && (
              <div className={`status-badge ${brokerStatus === 'approved' || brokerStatus === 'active' ? 'status-online' : brokerStatus === 'rejected' || brokerStatus === 'error' ? 'status-offline' : ''}`} style={{ marginTop: '10px' }}>
                <Activity size={14} /> {t('settings.brokerStatus', { status: brokerStatus.toUpperCase() })}
              </div>
            )}
          </div>

          <p className="hint" style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginTop: '12px' }}>
            {t('settings.registerHint')}
          </p>

          <div className="form-group" style={{ marginTop: '14px' }}>
            <label>
              <input
                type="checkbox"
                style={{ width: 'auto' }}
                disabled={!brokerOverride}
                checked={brokerOverride ? broker.messages : brokerDefaults.broker_messages}
                onChange={(e) => updateAppSettings('broker', 'messages', e.target.checked)}
              />
              <text style={{ marginLeft: '8px' }}>{t('settings.printBrokerMessages')}</text>
            </label>
            <p className="hint" style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginTop: '6px' }}>
              {t('settings.printBrokerMessagesHint')}
            </p>
          </div>
        </SettingsGroup>
      )}

      <SettingsGroup title={t('settings.organizerSection')}>
        <div className="form-group">
          <label>{t('settings.organizedSource')}</label>
          <PathInput
            value={appSettings.organize.source}
            onChange={(e) => updateAppSettings('organize', 'source', e.target.value)}
            onBrowse={() => browseDirectory(p => updateAppSettings('organize', 'source', p))}
            placeholder={t('settings.organizedSourcePlaceholder')}
          />
        </div>

        <div className="form-group">
          <label>{t('settings.organizedDestination')}</label>
          <PathInput
            value={appSettings.organize.destination}
            onChange={(e) => updateAppSettings('organize', 'destination', e.target.value)}
            onBrowse={() => browseDirectory(p => updateAppSettings('organize', 'destination', p))}
            placeholder={t('settings.organizedDestPlaceholder')}
          />
        </div>

        <div className="form-group">
          <label>{t('settings.method')}</label>
          <select
            value={appSettings.organize.method}
            onChange={(e) => updateAppSettings('organize', 'method', e.target.value)}
          >
            <option value="copy">{t('settings.methodCopy')}</option>
            <option value="move">{t('settings.methodMove')}</option>
          </select>
        </div>

        <div className="form-group">
          <label>{t('settings.exifDefault')}</label>
          <select
            value={appSettings.organize.fallback || 'unknown'}
            onChange={(e) => updateAppSettings('organize', 'fallback', e.target.value)}
          >
            <option value="unknown">{t('organize.fallbackUnknown')}</option>
            <option value="modified">{t('organize.fallbackModified')}</option>
            <option value="created">{t('organize.fallbackCreated')}</option>
          </select>
          <p className="hint" style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginTop: '6px' }}>
            {t('settings.exifDefaultHint')}
          </p>
        </div>

        <div className="form-group">
          <label>{t('settings.monthLanguage')}</label>
          <select
            value={appSettings.organize.locale || 'system'}
            onChange={(e) => updateAppSettings('organize', 'locale', e.target.value)}
          >
            <option value="system">{t('settings.monthSystem')}</option>
            <option value="en">{t('settings.monthEnglish')}</option>
            <option value="pt">{t('settings.monthPortuguese')}</option>
          </select>
          <p className="hint" style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginTop: '6px' }}>
            {t('settings.monthLanguageHint')}
          </p>
        </div>
      </SettingsGroup>

      <SettingsGroup title={t('settings.backupSection')}>
        <div className="form-group">
          <label>{t('settings.backupSource')}</label>
          <PathInput
            value={appSettings.backup.source}
            onChange={(e) => updateAppSettings('backup', 'source', e.target.value)}
            onBrowse={() => browseDirectory(p => updateAppSettings('backup', 'source', p))}
            placeholder={t('settings.backupSourcePlaceholder')}
          />
        </div>

        <div className="form-group">
          <label>{t('settings.backupDestination')}</label>
          <PathInput
            value={appSettings.backup.destination}
            onChange={(e) => updateAppSettings('backup', 'destination', e.target.value)}
            onBrowse={() => browseDirectory(p => updateAppSettings('backup', 'destination', p))}
            placeholder={t('settings.backupDestPlaceholder')}
          />
        </div>
      </SettingsGroup>

      <SettingsGroup title={t('settings.toolSection')}>
        <div className="form-group">
          <label>{t('settings.exiftoolPath')}</label>
          <PathInput
            value={appSettings.tool.exiftoolPath}
            onChange={(e) => updateAppSettings('tool', 'exiftoolPath', e.target.value)}
            onBrowse={() => browseFile(p => updateAppSettings('tool', 'exiftoolPath', p))}
            placeholder={t('settings.exiftoolPlaceholder')}
          />
        </div>
      </SettingsGroup>

      <SettingsGroup title={t('settings.systemSection')}>
        <div className="form-group">
          <label>{t('settings.language')}</label>
          <select
            value={appSettings.system.language || 'system'}
            onChange={(e) => updateAppSettings('system', 'language', e.target.value)}
          >
            <option value="system">{t('settings.languageSystem')}</option>
            <option value="en">{t('settings.languageEnglish')}</option>
            <option value="pt">{t('settings.languagePortuguese')}</option>
          </select>
          <p className="hint" style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginTop: '6px' }}>
            {t('settings.languageHint')}
          </p>
        </div>

        <div className="form-group">
          <label>{t('settings.theme')}</label>
          <div className="status-badge status-online">
            {t('settings.themeActive')}
          </div>
        </div>

        <div className="form-group">
          <label>{t('settings.logLimit')}</label>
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
          <label>{t('settings.advancedMode')}</label>
          <input
            type="checkbox"
            checked={appSettings.system.powerUserMode}
            onChange={(e) => updateAppSettings('system', 'powerUserMode', e.target.checked)}
          />
        </div>
      </SettingsGroup>

      <SettingsGroup title={t('settings.dangerSection')}>
        <p className="hint" style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginTop: '6px' }}>
          {t('settings.deleteAllHint')}
        </p>
        <div style={{ marginTop: '12px' }}>
          <button className="btn btn-stop" onClick={handleDeleteAllData}>
            {t('settings.deleteAll')}
          </button>
        </div>
      </SettingsGroup>

      <div style={{ marginTop: '24px', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
        <button className="btn btn-primary" onClick={handleSaveSettings}>
          {t('settings.save')}
        </button>
        <button className="btn btn-secondary" onClick={handleResetSettings}>
          {t('settings.reset')}
        </button>
      </div>
    </div>
  );
}

export default SettingsPanel;
