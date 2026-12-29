// The details of a project, in .latexic/project.json: { id, name, main, updated, count, engine }.
// `id` stays the same for as long as the project lives, wherever its folder is. `engine` is only there when it is not the
// usual one. Anything else in the file was written by another version of LaTeXic and is kept.
import { usualEngine } from '../compilation/enginenames.js';

export function mergeMeta(old, { id, name, main, updated, count, engine }) {
  const { engine: _before, ...rest } = old ?? {};
  return { ...rest, id, name, main, updated, count, ...(engine && engine !== usualEngine(main) ? { engine } : {}) };
}
