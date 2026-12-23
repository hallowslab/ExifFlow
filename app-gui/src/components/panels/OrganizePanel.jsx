import React from 'react';
import { Activity, Play, Square } from 'lucide-react';
import PathInput from '../PathInput';
import { useT } from '../../i18n';

function OrganizePanel({
  orgConfig,
  setOrgConfig,
  progress,
  isOrganizing,
  isPowerUser,
  appSettings,
  handleRunOrganize,
  handleStopOrganize,
  browseDirectory
}) {
  const t = useT();
  const fallbackModeKey = progress.fallback_mode === 'modified'
    ? 'organize.modeModified'
    : progress.fallback_mode === 'created'
      ? 'organize.modeCreated'
      : 'organize.modeUnknown';
  return (
    <div className="panel">
      <h2>{t('organize.title')}</h2>
      <div className="form-group">
        <label>{t('organize.sourceDir')}</label>
        <PathInput
          value={orgConfig.source}
          onChange={e => setOrgConfig({ ...orgConfig, source: e.target.value })}
          onBrowse={() => browseDirectory(p => setOrgConfig(prev => ({ ...prev, source: p })))}
        />
      </div>
      <div className="form-group">
        <label>{t('organize.destinationDir')}</label>
        <PathInput
          value={orgConfig.destination}
          onChange={e => setOrgConfig({ ...orgConfig, destination: e.target.value })}
          onBrowse={() => browseDirectory(p => setOrgConfig(prev => ({ ...prev, destination: p })))}
        />
      </div>
      <div className={`grid-${isPowerUser ? '2' : '1'}`}>
        <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <input type="checkbox" style={{ width: 'auto' }} checked={orgConfig.useCopy} onChange={e => setOrgConfig({ ...orgConfig, useCopy: e.target.checked })} />
          <label style={{ marginBottom: 0 }}>{t('organize.copyInsteadOfMove')}</label>
        </div>
        {isPowerUser && (
          <div className="form-group animate-fade-in" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input type="checkbox" style={{ width: 'auto' }} checked={orgConfig.dryRun} onChange={e => setOrgConfig({ ...orgConfig, dryRun: e.target.checked })} />
            <label style={{ marginBottom: 0 }}>{t('organize.dryRun')}</label>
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
        <label style={{ marginBottom: 0 }}>{t('organize.overrideFallback')}</label>
      </div>
      <div className="form-group">
        <label>
          {t('organize.filesWithoutExif')}
          {!orgConfig.fallbackOverride && (
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
              {' '}{t('organize.usingSettingsDefault')}
            </span>
          )}
        </label>
        <select
          value={orgConfig.fallbackOverride ? orgConfig.fallback : (appSettings.organize.fallback || 'unknown')}
          disabled={!orgConfig.fallbackOverride}
          onChange={e => setOrgConfig({ ...orgConfig, fallback: e.target.value })}
        >
          <option value="unknown">{t('organize.fallbackUnknown')}</option>
          <option value="modified">{t('organize.fallbackModified')}</option>
          <option value="created">{t('organize.fallbackCreated')}</option>
        </select>
      </div>

      {progress.total > 0 && (
        <div style={{ marginBottom: '20px' }}>
          <label>{t('organize.progress', { processed: progress.processed, total: progress.total })}</label>
          <div style={{ height: '8px', background: 'rgba(255,255,255,0.1)', borderRadius: '4px', overflow: 'hidden' }}>
            <div style={{ height: '100%', background: 'var(--accent-cyan)', width: `${(progress.processed / progress.total) * 100}%`, transition: 'width 0.3s' }}></div>
          </div>
        </div>
      )}

      {progress.done && (
        <div style={{ marginBottom: '20px', padding: '14px', background: 'rgba(0, 255, 255, 0.05)', borderRadius: '8px', border: '1px solid var(--accent-cyan)' }}>
          <h4 style={{ margin: '0 0 10px 0', color: 'var(--accent-cyan)' }}>
            {progress.dry_run ? t('organize.dryRunSummary') : t('organize.summaryTitle')}
          </h4>
          <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.7 }}>
            <div>{t('organize.totalFiles')} <strong>{progress.total}</strong></div>
            <div>{t('organize.organizedByExif')} <strong>{progress.exif}</strong></div>
            <div>{t('organize.fallbackLine', { mode: t(fallbackModeKey) })} <strong>{progress.fallback}</strong></div>
            <div>{t('organize.skipped')} <strong>{progress.skipped}</strong></div>
            <div>{t('organize.errors')} <strong>{progress.errors}</strong></div>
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
              <Activity className="animate-spin" size={18} /> {t('organize.processing')}
            </>
          ) : (
            <>
              <Play size={18} /> {t('organize.run')}
            </>
          )}
        </button>

        {isOrganizing && (
          <button className="btn btn-stop" onClick={handleStopOrganize}>
            <Square size={18} /> {t('organize.stop')}
          </button>
        )}
      </div>
    </div>
  );
}

export default OrganizePanel;
