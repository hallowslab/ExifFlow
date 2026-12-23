import { Stronghold } from '@tauri-apps/plugin-stronghold';
import { invoke } from '@tauri-apps/api/core';
import { appDataDir } from '@tauri-apps/api/path';

const CLIENT_NAME = 'exifflow-ftp';
const PASSWORD_KEY = 'ftp_password';
const HTTP_PASSWORD_KEY = 'http_password';
const VAULT_FILE = 'vault.hold';

let unlockPromise = null;
let resetHandler = null;

export function setVaultResetHandler(handler) {
  resetHandler = handler;
}

function unlockVault() {
  if (!unlockPromise) {
    unlockPromise = (async () => {
      const master = await invoke('get_stronghold_master_password');
      const path = `${await appDataDir()}/${VAULT_FILE}`;
      let stronghold;
      try {
        stronghold = await Stronghold.load(path, master);
      } catch (err) {
        // Unreadable vault (e.g. lost salt file or changed master key):
        // reset it so password saving works again instead of failing forever.
        console.warn('Vault could not be opened, resetting:', err);
        await invoke('reset_stronghold_vault');
        stronghold = await Stronghold.load(path, master);
        if (resetHandler) resetHandler();
      }
      let client;
      try {
        client = await stronghold.loadClient(CLIENT_NAME);
      } catch {
        client = await stronghold.createClient(CLIENT_NAME);
        await stronghold.save();
      }
      return { stronghold, client };
    })().catch((err) => {
      unlockPromise = null;
      throw err;
    });
  }
  return unlockPromise;
}

export async function loadFtpPassword() {
  try {
    const { client } = await unlockVault();
    const data = await client.getStore().get(PASSWORD_KEY);
    if (!data) return '';
    return new TextDecoder().decode(new Uint8Array(data));
  } catch (err) {
    console.error('Failed to read FTP password from vault:', err);
    return '';
  }
}

export async function clearVaultPasswords() {
  const { stronghold, client } = await unlockVault();
  const store = client.getStore();
  await store.remove(PASSWORD_KEY);
  await store.remove(HTTP_PASSWORD_KEY);
  await stronghold.save();
}

export async function saveFtpPassword(password) {
  if (!password) return;
  const { stronghold, client } = await unlockVault();
  const store = client.getStore();
  await store.insert(PASSWORD_KEY, Array.from(new TextEncoder().encode(password)));
  await stronghold.save();
}

export async function loadHttpPassword() {
  try {
    const { client } = await unlockVault();
    const data = await client.getStore().get(HTTP_PASSWORD_KEY);
    if (!data) return '';
    return new TextDecoder().decode(new Uint8Array(data));
  } catch (err) {
    console.error('Failed to read HTTP password from vault:', err);
    return '';
  }
}

export async function saveHttpPassword(password) {
  if (!password) return;
  const { stronghold, client } = await unlockVault();
  const store = client.getStore();
  await store.insert(HTTP_PASSWORD_KEY, Array.from(new TextEncoder().encode(password)));
  await stronghold.save();
}