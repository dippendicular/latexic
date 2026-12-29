// Packages the desktop app for Linux and macOS: node scripts/packaging/pack.mjs linux-x64|darwin-arm64|darwin-x64
// Runs on Linux (all three) or macOS (the darwin ones). Windows is packaged with "npm run dist".
import { execFileSync } from 'node:child_process';
import { chmod, cp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Arch, Platform, build } from 'electron-builder';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const target = process.argv[2];
if (!['linux-x64', 'darwin-arm64', 'darwin-x64'].includes(target)) throw new Error('Say what to package: linux-x64, darwin-arm64 or darwin-x64');
const [system, arch] = target.split('-');
const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
const run = (cmd, args, options = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...options });

// The engine for that system, with the package cache that all systems share.
const vendor = path.join(root, 'build', 'vendor', target);
run(process.execPath, [path.join(root, 'scripts', 'setup', 'fetch-engine.mjs')], { env: { ...process.env, LATEXIC_TARGET: target, LATEXIC_VENDOR: vendor } });
await cp(path.join(root, 'vendor', 'engine-cache'), path.join(vendor, 'engine-cache'), { recursive: true });
// An installation made by root is used by everyone.
if (process.platform !== 'win32') run('chmod', ['-R', 'a+rX', vendor]);

const output = path.join(root, 'release', target);
await rm(output, { recursive: true, force: true });
await chmod(path.join(root, 'cli', 'latexic.sh'), 0o755);
if (system === 'darwin') await chmod(path.join(root, 'node_modules', 'node-pty', 'prebuilds', target, 'spawn-helper'), 0o755);
const { win, nsis, portable, ...shared } = pkg.build;
await build({
  projectDir: root, publish: 'never',
  targets: (system === 'linux' ? Platform.LINUX : Platform.MAC).createTarget('dir', Arch[arch]),
  // A list of files with only exclusions would mean everything else in this folder.
  config: {
    ...shared,
    directories: { output },
    extraResources: [...shared.extraResources.filter((r) => r.to !== 'vendor'), { from: path.relative(root, vendor), to: 'vendor' }, { from: 'cli/latexic.sh', to: 'bin/latexic' }, { from: 'public/brand/icon-512.png', to: 'icon.png' }, ...(system === 'darwin' ? [{ from: 'extensions', to: 'extensions' }] : [])],
    linux: { extraFiles: [{ from: 'extensions', to: 'extensions' }], files: ['package.json', 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'templates/**/*', '!node_modules/node-pty/prebuilds/**'], icon: 'public/brand/icon-512.png', executableName: 'latexic-app', category: 'Office' },
    mac: { files: ['package.json', 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'templates/**/*', '!node_modules/node-pty/build/**', '!node_modules/node-pty/prebuilds/win32*/**'], icon: 'public/brand/icon-512.png', category: 'public.app-category.productivity', identity: null, darkModeSupport: true },
  },
});

if (system === 'linux') {
  const file = path.join(root, 'release', `Latexic-${pkg.version}-linux-x64.run`);
  const header = (await readFile(path.join(root, 'scripts', 'packaging', 'run-header.sh'), 'utf8')).replace(/\r/g, '').replaceAll('@VERSION@', pkg.version);
  const lines = header.split('\n').length; // the archive starts on the line after the last one
  const tar = `${file}.tar.gz`;
  run('tar', ['-czf', tar, '--owner=0', '--group=0', '-C', path.join(output, 'linux-unpacked'), '.']);
  await writeFile(file, Buffer.concat([Buffer.from(header.replace('@LINES@', String(lines))), await readFile(tar)]));
  await chmod(file, 0o755);
  await rm(tar);
  console.log(`Made ${file}, ${((await stat(file)).size / 1e6).toFixed(0)} MB`);
} else {
  const dir = path.join(output, arch === 'arm64' ? 'mac-arm64' : 'mac');
  const app = path.join(dir, 'Latexic.app');
  // Apple silicon refuses programs without a signature. This one has no identity: it needs no certificate, and gives no trust.
  if (process.platform === 'darwin') run('codesign', ['--force', '--deep', '--sign', '-', app]);
  else run(process.env.RCODESIGN ?? 'rcodesign', ['sign', app]);
  const file = path.join(root, 'release', `Latexic-${pkg.version}-mac-${arch === 'arm64' ? 'apple-silicon' : 'intel'}.zip`);
  await rm(file, { force: true });
  // "-y" keeps the links inside the app as links.
  run('zip', ['-qry', file, 'Latexic.app'], { cwd: dir });
  console.log(`Made ${file}, ${((await stat(file)).size / 1e6).toFixed(0)} MB`);
}
