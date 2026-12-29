// Keeps the passwords and API keys of extensions, encrypted by the operating system for this user (DPAPI on Windows, the Keychain on a Mac).
import { readFile, rename, writeFile } from 'node:fs/promises';

export function createKeys({ file, safeStorage }) {
  const memory = new Map();
  // On some Linux computers there is nothing to encrypt with. Keys are then forgotten when the app closes.
  const lasting = safeStorage.isEncryptionAvailable() && safeStorage.getSelectedStorageBackend?.() !== 'basic_text';
  let saving = Promise.resolve();
  const read = () => readFile(file, 'utf8').then(JSON.parse).catch(() => ({}));
  return {
    lasting,
    async get(id) {
      if (memory.has(id)) return memory.get(id);
      let key = null;
      if (lasting) { const kept = (await read())[id]; if (kept) try { key = safeStorage.decryptString(Buffer.from(kept, 'base64')); } catch { /* from another user or computer */ } }
      memory.set(id, key);
      return key;
    },
    set(id, key) {
      memory.set(id, key);
      if (!lasting) return Promise.resolve();
      return (saving = saving.catch(() => {}).then(async () => {
        const all = await read();
        if (key) all[id] = safeStorage.encryptString(key).toString('base64'); else delete all[id];
        await writeFile(`${file}.new`, JSON.stringify(all));
        await rename(`${file}.new`, file);
      }));
    },
    /** Forgets everything whose name begins with this. */
    async clear(start) {
      for (const id of new Set([...memory.keys(), ...Object.keys(await read())])) if (id.startsWith(start)) await this.set(id, null);
    },
  };
}
