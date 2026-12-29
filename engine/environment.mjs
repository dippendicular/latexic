// What compilers share: the environment they get, how they are stopped, and what outside the project can change a PDF.
import { execFile } from 'node:child_process';
import { stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const WIN = process.platform === 'win32';

/** A document can read the environment of its engine, so keys and passwords stay out of it. */
export const cleanEnv = (env = process.env) => Object.fromEntries(Object.entries(env).filter(([k]) => !/^LATEXIC_|KEY$|TOKEN|SECRET|PASSW/i.test(k)));

export function killTree(child) {
  if (WIN && child.pid) execFile('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, () => {});
  else child.kill('SIGKILL');
}

/** { size, time } of files outside the project, or null for one that is gone. */
export const stampOf = (file) => stat(file).then((s) => `${s.size}:${s.mtimeMs}`, () => null);

const home = os.homedir();
const FONTS = WIN ? [path.join(process.env.SystemRoot ?? 'C:\\Windows', 'Fonts'), path.join(process.env.LOCALAPPDATA ?? '', 'Microsoft', 'Windows', 'Fonts')]
  : process.platform === 'darwin' ? ['/Library/Fonts', '/System/Library/Fonts', path.join(home, 'Library', 'Fonts')] : ['/usr/share/fonts', '/usr/local/share/fonts', path.join(home, '.fonts'), path.join(home, '.local', 'share', 'fonts')];
/** Changes when a font is installed or removed. */
export const fontsStamp = async () => (await Promise.all(FONTS.map(stampOf))).join('|');
