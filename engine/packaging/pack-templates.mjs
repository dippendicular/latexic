import { cp, mkdir, rm, writeFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const target = fileURLToPath(new URL('../node_modules/latexic-templates/', import.meta.url));
const marker = fileURLToPath(new URL('../node_modules/.latexic-templates-packed', import.meta.url));
if (process.argv[2] === 'clean') {
  if (await access(marker).then(() => true, () => false)) {
    await rm(target, { recursive: true, force: true });
    await rm(marker, { force: true });
  }
} else {
  if (await access(target).then(() => true, () => false)) throw new Error('Cannot prepare templates: engine/node_modules/latexic-templates already exists.');
  await mkdir(target, { recursive: true });
  await writeFile(marker, 'Created by pack-templates.mjs\n');
  await cp(new URL('../../templates', import.meta.url), target, { recursive: true });
}
