import React from 'react';
import { Activity, Play, Square } from 'lucide-react';
import PathInput from '../PathInput';
import { useT } from '../../i18n';

function FtpPanel({
  ftpConfig,
  setFtpConfig,
  ftpStatus,
  ftpError,
  serverInfo,
  isPowerUser,
  handleStartFtp,
  handleStopFtp,
  browseDirectory
}) {
  const t = useT();
  return (
    <div className="panel animate-fade-in">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
        <h2>{t('ftp.title')}</h2>
        <div className={`status-badge ${ftpStatus === 'online' ? 'status-online' : 'status-offline'}`}>
          <Activity size={14} /> {ftpStatus === 'online' ? t('ftp.statusOnline') : t('ftp.statusOffline')}
        </div>
      </div>

      {ftpError && (
        <div style={{ marginBottom: '20px', padding: '12px 16px', borderRadius: '8px', border: '1px solid #ff5c5c', background: 'rgba(255, 92, 92, 0.1)', color: '#ffb3b3' }}>
          {ftpError}
        </div>
      )}

      {isPowerUser && (
        <div className="form-group animate-fade-in">
          <label>{t('ftp.listenAddress')}</label>
          <input value={ftpConfig.address} onChange={e => setFtpConfig({ ...ftpConfig, address: e.target.value })} />
        </div>
      )}

      <div className={`grid-${isPowerUser ? '2' : '1'}`}>
        {isPowerUser && (
          <div className="form-group animate-fade-in">
            <label>{t('ftp.port')}</label>
            <input type="number" value={ftpConfig.port} onChange={e => setFtpConfig({ ...ftpConfig, port: parseInt(e.target.value) })} />
          </div>
        )}
        <div className="form-group">
          <label>{t('ftp.storageDirectory')}</label>
          <PathInput
            value={ftpConfig.directory}
            onChange={e => setFtpConfig({ ...ftpConfig, directory: e.target.value })}
            onBrowse={() => browseDirectory(p => setFtpConfig(prev => ({ ...prev, directory: p })))}
          />
        </div>
      </div>

      <div className="grid-2">
        <div className="form-group">
          <label>{t('ftp.username')}</label>
          <input value={ftpConfig.username} onChange={e => setFtpConfig({ ...ftpConfig, username: e.target.value })} />
        </div>
        <div className="form-group">
          <label>{t('ftp.password')}</label>
          <input type="password" value={ftpConfig.password} onChange={e => setFtpConfig({ ...ftpConfig, password: e.target.value })} placeholder="******" />
        </div>
      </div>

      {isPowerUser && (
        <div className="form-group animate-fade-in" style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '10px' }}>
          <input type="checkbox" style={{ width: 'auto' }} checked={ftpConfig.enable_ftps} onChange={e => setFtpConfig({ ...ftpConfig, enable_ftps: e.target.checked })} />
          <label style={{ marginBottom: 0 }}>{t('ftp.enableFtps')}</label>
        </div>
      )}

      {ftpStatus === 'online' && (
        <div style={{ marginTop: '20px', padding: '16px', background: 'rgba(0, 255, 255, 0.05)', borderRadius: '8px', border: '1px solid var(--accent-cyan)' }}>
          <h4 style={{ color: 'var(--accent-cyan)', margin: '0 0 8px 0' }}>{t('ftp.connectionInfo')}</h4>
          <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.7 }}>
            <div>{t('ftp.addressLabel')} <strong>{serverInfo.address}</strong></div>
            <div>{t('ftp.portLabel')} <strong>{serverInfo.port || ftpConfig.port}</strong></div>
            <div>{t('ftp.usernameLabel')} <strong>{serverInfo.username || ftpConfig.username}</strong></div>
            <div>{t('ftp.passwordLabel')} <code style={{ background: 'rgba(0,0,0,0.3)', padding: '2px 6px', borderRadius: '4px' }}>{serverInfo.password}</code></div>
          </div>
          <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid rgba(0, 255, 255, 0.2)', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
            {t('ftp.storageDirectoryLabel')} <strong>{serverInfo.directory || ftpConfig.directory}</strong>
          </div>
        </div>
      )}

      <div style={{ marginTop: '20px', display: 'flex', gap: '12px' }}>
        {ftpStatus === 'offline' ? (
          <button className="btn btn-primary" onClick={handleStartFtp}>
            <Play size={18} /> {t('ftp.start')}
          </button>
        ) : (
          <button className="btn btn-stop" onClick={handleStopFtp}>
            <Square size={18} /> {t('ftp.stop')}
          </button>
        )}
      </div>
    </div>
  );
}

export default FtpPanel;
