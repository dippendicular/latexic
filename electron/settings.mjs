// settings.json in the folder of the app's own data.
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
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

/**
 * Whether AI apps may control the window. It has a file of its own: settings.json belongs to the person, who writes comments in it.
 * `old` is settings.json, where this was kept before. It is only read.
 */
export function createAiSwitch({ file, old }) {
  const read = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')).aiControl; } catch { return undefined; } };
  return {
    get: () => (read(file) ?? read(old)) === true,
    set(on) {
      writeFileSync(`${file}.new`, `${JSON.stringify({ aiControl: on })}\n`);
      renameSync(`${file}.new`, file);
    },
  };
}
