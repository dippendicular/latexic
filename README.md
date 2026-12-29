# LaTeXic

LaTeXic is a local-first editor for LaTeX and Typst projects. It provides source and visual editing, PDF compilation, project history, extensions, and a command-line interface. The desktop application uses ordinary project folders; the web application runs in a browser and connects to a local server for LaTeX compilation.

## Projects and editing

Open a folder, LaTeX file, or project ZIP, or create a project from a template. The desktop application stores project metadata and history in the project's `.latexic/` directory. Changes made by other applications are reconciled when the project is reopened. Workspaces group related projects without moving their files.

The source editor provides completion, navigation, diagnostics, and Vim and Emacs key bindings. The visual editor supports common document structures and preserves unchanged source where possible. The PDF view supports navigation between source and output. Documents can be exported as PDF, Word, or a project ZIP; ZIP exports do not include project history. LaTeX drawings such as TikZ are not included in Word exports.

## Compilation

Tectonic is the default LaTeX compiler. LaTeXic also supports installed pdfLaTeX, XeLaTeX, and LuaLaTeX distributions, and Typst for `.typ` documents. Select the compiler in the project; LaTeXic does not silently substitute another compiler. Tectonic packages and the Typst compiler may require a download on first use.

The web application can compile Typst locally in the browser when that option is enabled in Settings. Browser Typst compilation is disabled by default and does not support Typst packages. LaTeX compilation requires the local server.

TeX documents can read files accessible to the account running the compiler. On Windows, Tectonic runs with restricted write access; this protection is not equivalent on every platform. Project programs run with the user's permissions and require approval in the application.

## Setup

Node.js 22 or later is required. Install dependencies and prepare the local compiler and package cache:

```sh
npm install
npm run setup
```

Start the desktop application with `npm start`, or run `npm run web` to serve the application at `http://127.0.0.1:4680`. The web server has no user accounts and should remain on a private interface. `LATEXIC_HOST` changes its listening address.

Run `npm run dist` to create the Windows installer and portable application in `release/`. Linux and macOS packaging are described in [scripts/packaging/pack.mjs](scripts/packaging/pack.mjs). The current source has not been verified on every supported platform; see the release notes accompanying a distribution for its platform-specific status.

## Command line and integrations

The command-line interface can create projects, compile documents, watch files, check citations, and run project programs. Run `npm link` from the repository and use `latexic --help` for the available commands. The installed Windows application includes `latexic-cli.cmd`.

The [engine documentation](engine/README.md) covers the Node.js library and HTTP API. Language integrations are documented in [sdk/README.md](sdk/README.md). SDK packages are not published to package registries; installation from this repository depends on the relevant revision being available remotely.

## Extensions

LaTeXic includes extensions for writing, references, research data, publishing, diagrams, project tools, and AI services. Extensions run with declared permissions and must be enabled before use. Network services receive data only when the relevant extension uses them. Read [extensions/README.md](extensions/README.md) for installation, permissions, and development guidance.

## Repository layout

| Path | Contents |
| --- | --- |
| `src/` | Browser interface, grouped by feature |
| `electron/` | Desktop window and operating system integration |
| `server/` | Application request handlers and web server |
| `engine/` | Compilation, project processing, command line, and HTTP API |
| `templates/` | Document and program templates, with preview images |
| `extensions/` | Bundled extensions and extension libraries |
| `sdk/` | Language integrations |
| `scripts/` | Setup, build, packaging, and maintenance tooling |
| `test/` | Automated verification and its documentation |

## Licences

LaTeXic is licensed under [AGPL-3.0-only](LICENSE). Documents created with the application remain yours. Template content is covered by [CC0-1.0](templates/README.md); the extension SDK is licensed under Apache-2.0 and documentation under CC-BY-4.0. The [name and logo](TRADEMARK.md) are reserved. Third-party licence notices are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
