import React from 'react';
import { Activity, Play, Square } from 'lucide-react';
import PathInput from '../PathInput';
import { useT } from '../../i18n';

function HttpPanel({
  httpConfig,
  setHttpConfig,
  httpStatus,
  httpInfo,
  httpError,
  isPowerUser,
  handleStartHttp,
  handleStopHttp,
  browseDirectory
}) {
  const t = useT();
  return (
    <div className="panel animate-fade-in">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
        <h2>{t('http.title')}</h2>
        <div className={`status-badge ${httpStatus === 'online' ? 'status-online' : 'status-offline'}`}>
          <Activity size={14} /> {httpStatus === 'online' ? t('http.statusReady') : t('http.statusOffline')}
        </div>
      </div>

      {httpError && (
        <div style={{ marginBottom: '20px', padding: '12px 16px', borderRadius: '8px', border: '1px solid #ff5c5c', background: 'rgba(255, 92, 92, 0.1)', color: '#ffb3b3' }}>
          {httpError}
        </div>
      )}

      <div className="form-group">
        <label>{t('http.saveTo')}</label>
        <PathInput
          value={httpConfig.directory}
          onChange={e => setHttpConfig({ ...httpConfig, directory: e.target.value })}
          onBrowse={() => browseDirectory(p => setHttpConfig(prev => ({ ...prev, directory: p })))}
        />
      </div>

      {isPowerUser && (
        <>
          <div className="form-group animate-fade-in">
            <label>{t('http.listenAddress')}</label>
            <input value={httpConfig.address} onChange={e => setHttpConfig({ ...httpConfig, address: e.target.value })} />
          </div>

          <div className="form-group animate-fade-in">
            <label>{t('http.port')}</label>
            <input type="number" value={httpConfig.port} onChange={e => setHttpConfig({ ...httpConfig, port: parseInt(e.target.value) })} />
          </div>

          <div className="grid-2">
            <div className="form-group">
              <label>{t('http.username')}</label>
              <input value={httpConfig.username} onChange={e => setHttpConfig({ ...httpConfig, username: e.target.value })} />
            </div>
            <div className="form-group">
              <label>{t('http.password')}</label>
              <input type="password" value={httpConfig.password} onChange={e => setHttpConfig({ ...httpConfig, password: e.target.value })} placeholder="******" />
            </div>
          </div>

          <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '10px' }}>
            <input type="checkbox" style={{ width: 'auto' }} checked={httpConfig.requirePassword} onChange={e => setHttpConfig({ ...httpConfig, requirePassword: e.target.checked })} />
            <label style={{ marginBottom: 0 }}>{t('http.requirePassword')}</label>
          </div>

          <div className="form-group animate-fade-in" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input type="checkbox" style={{ width: 'auto' }} checked={httpConfig.enableHttps} onChange={e => setHttpConfig({ ...httpConfig, enableHttps: e.target.checked })} />
            <label style={{ marginBottom: 0 }}>{t('http.enableHttps')}</label>
          </div>
        </>
      )}

      {httpStatus === 'online' && (
        <div style={{ marginTop: '20px', padding: '16px', background: 'rgba(0, 255, 255, 0.05)', borderRadius: '8px', border: '1px solid var(--accent-cyan)', textAlign: 'center' }}>
          <h4 style={{ color: 'var(--accent-cyan)', margin: '0 0 12px 0' }}>{t('http.scanToUpload')}</h4>
          {httpInfo.qrDataUrl && (
            <img src={httpInfo.qrDataUrl} alt={t('http.qrAlt')} width={220} height={220} style={{ background: '#fff', borderRadius: '8px', padding: '8px' }} />
          )}
          <div style={{ marginTop: '12px', fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.7, textAlign: 'left' }}>
            <div>{t('http.link')} <code style={{ background: 'rgba(0,0,0,0.3)', padding: '2px 6px', borderRadius: '4px', overflowWrap: 'anywhere' }}>{httpInfo.url}</code></div>
            {httpInfo.password && (
              <div>{t('http.passwordLabel')} <code style={{ background: 'rgba(0,0,0,0.3)', padding: '2px 6px', borderRadius: '4px' }}>{httpInfo.password}</code></div>
            )}
            {isPowerUser && (
              <>
                <div>{t('http.address')} <strong>{httpInfo.address}</strong></div>
                <div>{t('http.portLabel')} <strong>{httpInfo.port || httpConfig.port}</strong></div>
                <div>{t('http.usernameLabel')} <strong>{httpConfig.username}</strong></div>
              </>
            )}
          </div>
        </div>
      )}

      <div style={{ marginTop: '20px', display: 'flex', gap: '12px' }}>
        {httpStatus === 'offline' ? (
          <button className="btn btn-primary" onClick={handleStartHttp}>
            <Play size={18} /> {t('http.start')}
          </button>
        ) : (
          <button className="btn btn-stop" onClick={handleStopHttp}>
            <Square size={18} /> {t('http.stop')}
          </button>
        )}
      </div>
    </div>
  );
}

export default HttpPanel;
