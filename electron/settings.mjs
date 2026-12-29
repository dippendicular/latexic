// settings.json in the folder of the app's own data.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

export function createSettingsFile({ file, reveal }) {
  let saving = Promise.resolve();
  return {
    file, reveal: () => reveal(file),
    read: () => readFile(file, 'utf8').catch((e) => { if (e.code === 'ENOENT') return null; throw e; }),
    write: (text) => (saving = saving.catch(() => {}).then(async () => {
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(`${file}.new`, text);
      await rename(`${file}.new`, file);
    })),
  };
}
