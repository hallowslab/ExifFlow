// Translate common backend/Tauri errors into plain language for non-technical users.
export function friendlyError(err, t = (key) => key) {
  const msg = typeof err === 'string' ? err : (err?.message || String(err || 'Unknown error'));
  const lower = msg.toLowerCase();

  if (
    lower.includes('failed to bind') ||
    lower.includes('address already in use') ||
    lower.includes('os error 10048')
  ) {
    if (lower.includes('10013') || lower.includes('wsaeacces') || lower.includes('reserved')) {
      return t('errors.portReserved');
    }
    return t('errors.portInUse');
  }

  if (
    lower.includes('failed to create directory') ||
    lower.includes('permission denied') ||
    lower.includes('access is denied') ||
    lower.includes('os error 5') ||
    lower.includes('os error 13') ||
    lower.includes('is not a directory') ||
    lower.includes('failed to resolve absolute path')
  ) {
    return t('errors.folder');
  }

  if (lower.includes('organization is already in progress')) {
    return t('errors.orgBusy');
  }

  let m;
  if ((m = msg.match(/^Source path (.+) does not exist$/))) {
    return t('errors.sourceMissing', { path: m[1] });
  }

  if (lower.includes('no organization process found to stop')) {
    return t('errors.orgStopNoProcess');
  }

  if (lower.includes('is not running')) {
    return t('errors.notRunning');
  }

  if (lower.includes('failed to parse address')) {
    return t('errors.address');
  }

  if (lower.includes('failed to resolve') || lower.includes('failed to get local ip')) {
    return t('errors.network');
  }

  if (lower.includes('cert') || lower.includes('key.pem')) {
    return t('errors.cert');
  }

  return msg;
}
