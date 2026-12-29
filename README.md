# Latexic

A LaTeX editor and PDF compiler for Windows, which also runs in the browser as an installable web app (PWA).

- **Open a project zip** (Overleaf, arXiv or your own). The main document is found automatically and the PDF appears beside it.
- **Code**: a LaTeX editor with completion, insert buttons, and errors that jump to the right line.
- **Visual**: write normally, with headings, lists, tables, images and equations, and the LaTeX is generated as you go. Code it does not recognise, and anything you did not touch, is written back unchanged.
- **Templates**: papers (IEEE, ACM, Elsevier, Springer), resume and CV, letters, thesis, reports, slides and more.
- **Programs**: Python, JavaScript, C, C++, Java, R and Go files in a project can be run. Plots and other files they make are added to the project. "Tools and packages" installs languages (through winget) and pip or npm packages.
- **Light and dark** themes, or the same as the system.
- **Settings** (Ctrl+,) for colours, fonts, spacing, both editors (with Vim or Emacs keys), compiling, the PDF preview, new documents, versions and more. They can be saved to a file and loaded on another computer.
- **Command line**: compile, watch, start from a template, check citations and run programs without opening the app.
- **Images** are shown before they are added, with size, caption and width. WebP, GIF, SVG and others are converted to PNG. Rest the pointer on an image name or citation in the code to see it.
- **Citations**: right-click one to check it against your `.bib` file and, if you choose, against the published record in Crossref or DataCite. "Check citations" does all of them.
- **History**: work is saved as you type. A version is kept every five minutes while you work, and whenever you press Ctrl+S. Any version can be compared, named and restored, whole or one file at a time.
- **Projects are ordinary folders** in the desktop app. New ones are made in `Documents/Latexic`, which you can change in Settings, and "Open folder" works on a folder anywhere. The version history is in the `.latexic` folder of each project, so copying or backing up the folder includes it. Changes made by other programs show up when you return to the window.
- **Chrome and Edge** work the same way: they ask once for a folder, remember it, and read and write the real files. After a restart the browser may ask you to allow the folder again. Other browsers cannot save to folders, so projects stay in the browser's storage there.
- **Save** the PDF or the whole project as a zip. The zip does not include the history.

## Run it

Needs Node.js 22 or later.

```
npm install
npm run setup     # once: downloads the TeX engine, Biber and common packages (a few minutes)
npm start         # desktop app
npm run web       # browser version at http://127.0.0.1:4680
npm run dist      # Windows installer and portable exe, in release/
npm test
```

## Command line

```
npm link                      # once, in this folder: makes the "latexic" command

latexic new ieee my-paper     # start from a template ("latexic templates" lists them)
latexic compile my-paper      # a .tex file, a folder or a .zip
latexic watch my-paper        # compile again after each change
latexic check my-paper        # citations against the .bib files, offline
latexic run code/plot.py      # new files are saved in the current folder
latexic install python numpy
latexic --help
```

`--json` prints results for scripts. The exit code is 0 on success, 1 when there are errors and 2 when the command cannot be used; `run` passes on the program's own code.

With the installed app and no Node.js, use `latexic-cli.cmd` in the installation folder instead of `latexic`. Add that folder to PATH to use it from anywhere.

The command line works on files in ordinary folders, including the project folders of the desktop app. Packages installed from the command line are separate from the app's.

## Good to know

- Programs run with your full rights and are not sandboxed. The app asks once per project before running anything. `latexic run` does not ask.

- The engine is [Tectonic](https://tectonic-typesetting.github.io) (XeTeX based). Common packages are included. Others are downloaded the first time a document uses them, so that compile needs internet.
- Documents that need `minted`, or anything else that runs shell commands, or that only work with pdfTeX or LuaTeX, will not compile.
- The web app saves and edits offline, but compiling always needs the server from `npm run web`.
- On Windows the engine runs at low integrity, so a document from someone else cannot write files outside its work folder. It can still read files your account can read. The other platforms do not have this protection.
- `npm run web` only accepts connections from this computer. It has no accounts or limits, so do not put it on the public internet as it is (`LATEXIC_HOST` changes the address).
- Compiles after the first reuse the references of the previous one, so most need a single pass.
- Automatic versions older than the newest 60 are thinned to one a day. Versions you save or name are kept.

## Layout

| Folder | What it holds |
| --- | --- |
| `engine/` | The headless engine: compiling, templates, citations, HTTP API and command line. See [engine/README.md](engine/README.md) |
| `electron/` | The desktop window, and project folders on disk (`projects.mjs`) |
| `server/` | The web server, and the requests that the window makes |
| `src/` | User interface |
| `scripts/` | Downloading the engine, packaging and icons |
| `test/` | Tests, run with `npm test` |
