// Fetches the engine into vendor/. LATEXIC_TARGET (such as darwin-arm64) and LATEXIC_VENDOR choose another system and folder.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchEngine } from '../../engine/setup/fetch.mjs';

const dir = process.env.LATEXIC_VENDOR ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'vendor');
await fetchEngine({ dir, target: process.env.LATEXIC_TARGET, onProgress: console.log });
console.log(`The engine is in ${dir}`);
