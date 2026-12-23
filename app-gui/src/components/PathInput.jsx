import React from 'react';
import { useT } from '../i18n';

function PathInput({ value, onChange, onBrowse, placeholder }) {
  const t = useT();
  return (
    <div style={{ display: 'flex', gap: '8px', alignItems: 'stretch' }}>
      <input
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        style={{ flex: 1, minWidth: 0 }}
      />
      <button type="button" className="btn btn-secondary" onClick={onBrowse}>{t('browse')}</button>
    </div>
  );
}

export default PathInput;
