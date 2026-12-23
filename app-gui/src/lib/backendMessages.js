// Translate known backend response/event strings for display in the UI log.
export function translateBackendMessage(message, t) {
  if (typeof message !== 'string') return message;

  let m;
  if ((m = message.match(/^FTP server started on (.+?) \| Port: (\d+) \| User: (.+)$/))) {
    return t('log.ftpStarted', { address: m[1], port: m[2], user: m[3] });
  }
  if ((m = message.match(/^HTTP server started at (.+)$/))) {
    return t('log.httpStarted', { url: m[1] });
  }
  if (message === 'FTP server stopped') return t('log.ftpStopped');
  if (message === 'HTTP server stopped') return t('log.httpStopped');
  if (message === 'FTP server is not running' || message === 'HTTP server is not running') {
    return t('errors.notRunning');
  }
  if (message === 'Organization stop signal sent') return t('log.orgStopSignal');
  if (message === 'Organization complete') return t('log.orgComplete');
  if (message === 'Backup complete') return t('log.backupComplete');
  if (message === 'Organization is already in progress') return t('errors.orgBusy');
  if (message === 'No organization process found to stop') return t('errors.orgStopNoProcess');
  if ((m = message.match(/^Source path (.+) does not exist$/))) {
    return t('errors.sourceMissing', { path: m[1] });
  }
  if (message === 'device registered - approve it in the broker dashboard') {
    return t('log.brokerPending');
  }
  if (message === 'device approved, credentials armed') return t('log.brokerActive');

  if ((m = message.match(/^User (.+) uploaded file (.+) \(HTTP\)$/))) {
    return t('log.ftpFileUploadedHttp', { user: m[1], path: m[2] });
  }
  if ((m = message.match(/^User (.+) uploaded file (.+)$/))) {
    return t('log.ftpFileUploaded', { user: m[1], path: m[2] });
  }
  if ((m = message.match(/^User (.+) downloaded file (.+)$/))) {
    return t('log.ftpFileDownloaded', { user: m[1], path: m[2] });
  }
  if ((m = message.match(/^User (.+) logged in$/))) {
    return t('log.ftpUserLoggedIn', { user: m[1] });
  }
  if ((m = message.match(/^User (.+) logged out$/))) {
    return t('log.ftpUserLoggedOut', { user: m[1] });
  }
  if ((m = message.match(/^User (.+) created directory (.+)$/))) {
    return t('log.ftpDirCreated', { user: m[1], path: m[2] });
  }
  if ((m = message.match(/^User (.+) removed directory (.+)$/))) {
    return t('log.ftpDirRemoved', { user: m[1], path: m[2] });
  }
  if ((m = message.match(/^User (.+) renamed (.+) to (.+)$/))) {
    return t('log.ftpRenamed', { user: m[1], from: m[2], to: m[3] });
  }
  if ((m = message.match(/^User (.+) deleted (.+)$/))) {
    return t('log.ftpDeleted', { user: m[1], path: m[2] });
  }
  return message;
}
