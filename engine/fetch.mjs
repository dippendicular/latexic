// Downloads the pinned Tectonic engine and the matching Biber, and verifies their checksums.
import { createHash } from 'node:crypto';
import { access, chmod, mkdir, mkdtemp, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { unzipSync } from 'fflate';

export const VERSION = '0.17.0';
export const TYPST_VERSION = '0.15.1';
const TYPSTS = {
  'win32-x64': ['x86_64-pc-windows-msvc.zip', '19ce3551153c2fe7ee9fa2f95208310c8f4d3209fedb699e0333faf8913f6736'],
  'win32-arm64': ['aarch64-pc-windows-msvc.zip', '4ab28e1b71ec3184d38d580ab797f499b6770d952b6b19167be5cea5c2662e14'],
  'linux-x64': ['x86_64-unknown-linux-musl.tar.xz', 'a6d077d0a95eed5a2eba715b2dae06be954f624ccbf85758a03f389ded33118c'],
  'linux-arm64': ['aarch64-unknown-linux-musl.tar.xz', '5aa8d74a3d906e60ea12a66ac2f37f8eef1b14cbad7182a745e393a10c23dcee'],
  'darwin-x64': ['x86_64-apple-darwin.tar.xz', '7f9fdd9584866245de9a79e0add8f9236fae6f40a8a45e2c4771ccc14db4e0fa'],
  'darwin-arm64': ['aarch64-apple-darwin.tar.xz', '48f62ed034aa3a7978309579ac6ca00045e2ef0da73114e8af27cfd8e74dc05a'],
};
const BUILDS = {
  'win32-x64': ['x86_64-pc-windows-msvc.zip', 'f61ce51f0b0ade1015b7de7ef368541c5424e9756ecbd0d7af97d6d48030845f'],
  'linux-x64': ['x86_64-unknown-linux-musl.tar.gz', '8533d07f9ccbd7a65824b9e0459041bca34af1eb33daba48f59215593753a3b7'],
  'linux-arm64': ['aarch64-unknown-linux-musl.tar.gz', 'b10954a95404f3ab2328d2fa59a5ebab8e657f893fab096f98be8db7c0c979b8'],
  'darwin-x64': ['x86_64-apple-darwin.tar.gz', '7c90ef5b6ddb1eb1937e4337add5237b79338e4b9676459fa91187d24d6cdf80'],
  'darwin-arm64': ['aarch64-apple-darwin.tar.gz', 'a3f1cac7c5678f01661a92212f58480ae3b0634115d880dbc59e2953ded45667'],
};
// Tectonic's package bundle contains biblatex 3.17, which only works with Biber 2.17.
const MAC_BIBER = ['MacOS/biber-darwin_universal.tar.gz', '182e1efa074d8a2a23a8893f2a22440d4e463cce55e4ed02076ac4c0ee0614b2'];
const BIBERS = {
  'win32-x64': ['Windows/biber-MSWIN64.zip', 'c103bffc5ae0a7f513e7c26b6d394e9be6cf41952959c5d604ee2e6581b5dea2'],
  'linux-x64': ['Linux/biber-linux_x86_64.tar.gz', '129d2e0332a57e985ffa253e5e9fbd28ef99af5a068d1b141145211969aa8999'],
  'darwin-x64': MAC_BIBER, 'darwin-arm64': MAC_BIBER,
};
const exists = (p) => access(p).then(() => true, () => false);

async function download(url, expected) {
  const res = await fetch(url).catch((e) => { throw new Error(`${new URL(url).host} could not be reached: ${e.cause?.message ?? e.message}`); });
  if (!res.ok) throw new Error(`Download failed: HTTP ${res.status} for ${url}`);
  const data = new Uint8Array(await res.arrayBuffer());
  const got = createHash('sha256').update(data).digest('hex');
  if (got !== expected) throw new Error(`Checksum mismatch for ${url}: expected ${expected}, got ${got}`);
  return data;
}

/** Puts the engine for `target` (such as "linux-x64") in `dir`, unless it is there already. */
export async function fetchEngine({ dir, target = `${process.platform}-${process.arch}`, onProgress = () => {} }) {
  const exeEnding = target.startsWith('win32') ? '.exe' : '';
  if (!BUILDS[target]) throw new Error(`There is no LaTeX engine for ${target}.`);
  const [suffix, sum] = BUILDS[target];

  async function install(name, url, expected) {
    const file = name + exeEnding;
    if (await exists(path.join(dir, name, file))) return;
    onProgress(`downloading ${name}`);
    const data = await download(url, expected);
    // Unpacked beside its place and then moved, so a program that exists is always complete.
    await mkdir(dir, { recursive: true });
    const temp = await mkdtemp(path.join(dir, `.${name}-`));
    try {
      if (url.endsWith('.zip')) await writeFile(path.join(temp, file), unzipSync(data)[file]);
      else {
        await writeFile(path.join(temp, 'download.tar.gz'), data);
        execFileSync('tar', ['-xzf', 'download.tar.gz'], { cwd: temp });
        const found = (await readdir(temp)).find((f) => f.startsWith(name));
        if (found !== file) await rename(path.join(temp, found), path.join(temp, file));
        await chmod(path.join(temp, file), 0o755);
      }
      await mkdir(path.join(dir, name), { recursive: true });
      await rename(path.join(temp, file), path.join(dir, name, file));
    } finally { await rm(temp, { recursive: true, force: true }); }
  }

  const biber = BIBERS[target];
  if (!biber) onProgress(`There is no Biber for ${target}, so documents that use biblatex will not compile.`);
  await Promise.all([
    install('tectonic', `https://github.com/tectonic-typesetting/tectonic/releases/download/tectonic%40${VERSION}/tectonic-${VERSION}-${suffix}`, sum),
    biber && install('biber', `https://downloads.sourceforge.net/project/biblatex-biber/biblatex-biber/2.17/binaries/${biber[0]}`, biber[1]),
  ]);
}

/** Puts the Typst program for `target` in `dir`, with its licence, unless it is there already. */
export async function fetchTypst({ dir, target = `${process.platform}-${process.arch}`, onProgress = () => {} }) {
  const file = `typst${target.startsWith('win32') ? '.exe' : ''}`;
  if (await exists(path.join(dir, 'typst', file))) return;
  if (!TYPSTS[target]) throw new Error(`There is no Typst for ${target}.`);
  const [suffix, sum] = TYPSTS[target];
  onProgress('Downloading Typst (only the first time)');
  const data = await download(`https://github.com/typst/typst/releases/download/v${TYPST_VERSION}/typst-${suffix}`, sum);
  const folder = `typst-${suffix.replace(/\.(zip|tar\.xz)$/, '')}`;
  await mkdir(dir, { recursive: true });
  const temp = await mkdtemp(path.join(dir, '.typst-'));
  try {
    if (suffix.endsWith('.zip')) {
      const all = unzipSync(data);
      await mkdir(path.join(temp, folder));
      for (const n of [file, 'LICENSE', 'NOTICE']) if (all[`${folder}/${n}`]) await writeFile(path.join(temp, folder, n), all[`${folder}/${n}`]);
    } else {
      await writeFile(path.join(temp, 'download.tar.xz'), data);
      execFileSync('tar', ['-xJf', 'download.tar.xz'], { cwd: temp });
      await chmod(path.join(temp, folder, file), 0o755);
    }
    await rename(path.join(temp, folder), path.join(dir, 'typst'));
  } finally { await rm(temp, { recursive: true, force: true }); }
}
