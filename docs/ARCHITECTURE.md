# Architecture

How LaTeXic is put together, which boundaries must stay, and why. What is planned is in [PRODUCT_ROADMAP.md](PRODUCT_ROADMAP.md).
Each part below says its state: **done**, **experimental**, **planned** or **deferred**. A part is only "done" when a test or a
run of the program showed that it works.

## Layers

```
 window (src/)      command line (engine/cli.mjs)      HTTP (engine/http.mjs)
      |                          |                            |
 server/handler.mjs              |                            |
 (requests of the window)        |                            |
      \__________________________|____________________________/
                                 |
                     engine/index.mjs  (no window, no server)
                                 |
       compilers        programs (runner, notebooks)        citations, outline
```

- `engine/` is an npm package of its own (`latexic-engine`). It never imports from `src/`, `server/` or `electron/`.
- `src/` runs in the page and has no Node. It reads only the parts of `engine/` that are plain JavaScript (`.js`; `.mjs` needs Node,
  except `archive.mjs`).
- `electron/` gives the engine a window; `server/web.mjs` gives it a web address. Both use `server/handler.mjs`.
- `extensions/` run in a sandbox without access to the page. They reach LaTeXic by messages, with the permissions they name.

## Provider boundaries

| Boundary | Where | State |
| --- | --- | --- |
| CompilerProvider | `engine/compilers.mjs` chooses; `engine/compiler.mjs` (Tectonic), `engine/texlive.mjs` (TeX Live, MiKTeX) and `engine/typst.mjs` provide | done |
| StorageProvider | `src/projects.js` chooses; `src/disk.js` (desktop), `src/dirs.js` (browser folders), `src/store.js` (IndexedDB) provide | done, contract below |
| ExecutionProvider | `engine/runner.mjs`, `engine/kernel.mjs`, `server/programs.mjs`; local only | done for local |
| AIProvider | `server/ai/`: `claude`, `openai` (or a compatible address), `ollama` (local) | done; answers of the paid services were only tested with stand-ins |
| SyncProvider | none; see "Merging, an experiment" | not in the app |
| EntitlementProvider | none yet, see decision 6 | planned |

**CompilerProvider**: `{ id, runtime, execution, about(), compile(job), cancel(id), forget(id), warmUp(), cancelAll(), dispose() }`.
`about()` only looks; it never installs or sends anything. `compile` gives `{ ok, pdf, sync, problems, log, seconds, passes }`, and
tells progress by `onProgress`, `onStep` and `onPreview`.

**StorageProvider**: `listProjects, loadProject, saveProject, deleteProject`. `saveProject` resolves to the names of files that
another program changed at the same time and whose copies were kept. Identity is the project's `id`, never its path.

**AIProvider**: `{ name, key, keyPage, models(options), ask(...) }`. Keys stay on the server side and are never given to the page.

## Compiling

Five things are kept apart:

| | Values now | Where |
| --- | --- | --- |
| Document language | LaTeX, Typst; told by the name of the main file | `engine/enginenames.js` |
| Compiler engine | Tectonic (default), pdfLaTeX, XeLaTeX, LuaLaTeX; Typst for `.typ` | `engine/enginenames.js` |
| Distribution | with LaTeXic, TeX Live, MiKTeX, TinyTeX | `engine/engines.mjs` |
| Runtime | native; WebAssembly for Typst in a browser | the provider; `src/typstlocal.js` |
| Policy | `local` (default), `prefer-local`, `remote` | `engine/compilers.mjs` |

- The engine is a choice of the project and is kept in `.latexic/project.json`. Without one it is Tectonic, or Typst for a
  Typst document. Typst is downloaded when it is first used, into the folder of the app's data, and its checksum is compared.
- An engine that is missing is an error. Another one is never used in its place, because it can give another document.
- No provider that works remotely exists. If one is added, the policy *and* a permission of the person are both needed.
- LuaLaTeX runs programs that documents contain, so the window asks first, and `latexic serve` offers it only when told to
  (`--engines`). A server that others can reach offers Tectonic and Typst only.

### Typst in the browser

The web version can compile Typst documents by itself, also without a connection. It is a choice of the browser and is off at first
(Settings, Compiling), because it is another version (0.14.2) than the one on a server and cannot use packages of Typst. It is never used in place of the
server without that choice. `src/typst.worker.js` runs it beside the page. The page forbids code that is made from text, and that stays so:
`src/typstpage.js` gives Typst the few functions it needs. Nothing of it is downloaded before the first compile (about 35 MB), and every file is
compared with its checksum.

`src/bigfiles.js` keeps those files and the newest PDFs in the browser's private file system (OPFS). All of it can be made or downloaded again.
**Projects are not kept there**; they stay where they were. A browser without it, or with a full disk, downloads again.

### What makes a kept PDF out of date

`engine/results.mjs`. The key holds: engine, its version, its options, the settings of the distribution, installed fonts, the date,
the main file, the names of all files, and the content of every source file (`.tex`, `.bib`, `.sty`, data and so on). Pictures count
when the compiler says that it read them. Packages and fonts of an installed TeX are recorded with size and time. When a compiler does
not tell what it read, every file counts.

### Limits

- On Windows, Tectonic runs at low integrity, so the system itself stops it from writing elsewhere. The programs of TeX Live and MiKTeX
  are held back by TeX's own settings (`-no-shell-escape`, `openout_any=p`), which is weaker.
- Any LaTeX engine can *read* files of the person who runs it.
- glossaries that need `makeglossaries` are not made with TeX Live.

## Visual editing and the source

The page of the visual editor is not the source, so an edit is carried over (`engine/latex/merge.js`): what LaTeXic would write before and
after the edit is compared, and only that difference goes into the source as somebody wrote it. The result is read again, and is used only
when it means exactly what the page shows. Otherwise the blocks that changed are written anew. Everything else stays byte for byte.

## Projects on disk

A project is an ordinary folder. `.latexic/project.json` holds its details, and `versions/` and `contents/` its history, where each
content is kept once by its hash. Fields that this version does not know are kept. The history does not depend on any synchronization.

## Merging, an experiment

`src/crdt/` finds out whether copies of a project that were changed apart can be put together without losing anything. It is **off**, is not in
the Settings window, and is loaded only with `"mergeExperiment": true` in settings.json. Then every saved change is also kept as a Yjs
document in the browser's storage. Nothing is sent, and nothing comes back into the project from it. There is no way in the app to work together.

- `state.js` keeps the document. The folder stays what counts: after it was written, `record` compares it with what was last put there and adds the
  difference as small edits, whoever made it (code editor, visual editor, another program). So a file that was not updated yet is not taken for a deletion.
- Every update is written, with a checksum, before anyone hears of it. Damage is told. Only another copy with the same identity can repair it, or
  somebody chooses to begin again (`recover`), which gives a new identity and keeps the old state.
- Two projects never merge because their text is the same; the identity has to be.
- Files have an identity of their own, so an edit finds a file that was renamed. A file that was deleted here and changed there comes back. Two new files
  with one name are both kept.
- Pictures are kept by their hash, apart from the document. One that was replaced in two places is there twice until somebody deletes one.
- `dev/merge-server.mjs` passes changes on, for development and tests. It has no permissions, listens on this computer only and is in no package.

Not answered yet: size after years of work, the undo of one person's changes, the main file and other details of a project, and showing changes of others while typing.

## Decisions

1. **Files are the truth of a local project** (2026-12). Other programs edit them, and LaTeXic reconciles. *Considered:* a database as the
   truth, which would lock people in.
2. **A collaborative project will need its CRDT state kept durably** (2026-12). It cannot be made again from the text: a new Yjs document with
   the same words has another identity, and merging the two doubles the text. This replaces an earlier plan that called the state
   disposable. When it is lost, an explicit recovery starts a new identity and keeps the old text as a version.
3. **Tectonic stays the default** (2026-12). It needs no installation and is confined best.
4. **No silent substitute and no silent upload** (2026-12), see Compiling.
5. **LaTeX in WebAssembly waits** (2026-12). The known builds are under AGPL-3.0 or state no licence, are large, and miss packages.
   Typst comes to the browser first.
6. **No entitlement layer until something needs one** (2026-12). Everything local is always available, and a check that always says yes
   protects nothing. Limits of a service belong on its server. The first code that needs to ask gets the interface.
