import React from 'react';
import { HardDrive } from 'lucide-react';
import PathInput from '../PathInput';
import { useT } from '../../i18n';

function BackupPanel({
  backupConfig,
  setBackupConfig,
  isPowerUser,
  handleRunBackup,
  browseDirectory
}) {
  const t = useT();
  return (
    <div className="panel">
      <h2>{t('backup.title')}</h2>
      <div className="form-group">
        <label>{t('backup.sourceDir')}</label>
        <PathInput
          value={backupConfig.source}
          onChange={e => setBackupConfig({ ...backupConfig, source: e.target.value })}
          onBrowse={() => browseDirectory(p => setBackupConfig(prev => ({ ...prev, source: p })))}
        />
      </div>
      <div className="form-group">
        <label>{t('backup.destination')}</label>
        <PathInput
          value={backupConfig.destination}
          onChange={e => setBackupConfig({ ...backupConfig, destination: e.target.value })}
          onBrowse={() => browseDirectory(p => setBackupConfig(prev => ({ ...prev, destination: p })))}
        />
      </div>
      {isPowerUser && (
        <div className="form-group animate-fade-in">
          <label>{t('backup.dedupeMethod')}</label>
          <select value={backupConfig.dedupe} onChange={e => setBackupConfig({ ...backupConfig, dedupe: e.target.value })}>
            <option value="size_time">{t('backup.dedupeSizeTime')}</option>
            <option value="hash">{t('backup.dedupeHash')}</option>
          </select>
        </div>
      )}
      <button className="btn btn-primary" onClick={handleRunBackup}>
        <HardDrive size={18} /> {t('backup.run')}
      </button>
    </div>
  );
}

export default BackupPanel;
