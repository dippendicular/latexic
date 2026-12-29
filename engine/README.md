# LaTeXic Engine

LaTeXic Engine provides compilation and document-processing services for the desktop application, command line, HTTP API, and language SDKs. Node.js 22 or later is required.

## Capabilities

The engine accepts project folders, ZIP archives, and in-memory files. It selects a main document when one is not specified, compiles LaTeX or Typst, reports diagnostics with file and line information, and provides SyncTeX navigation when available. Citation checks, document outlines, project templates, and program execution are also available through the applicable interface.

Tectonic is the default LaTeX engine. Typst is used for Typst documents. pdfLaTeX, XeLaTeX, and LuaLaTeX require an installed distribution and explicit availability in the service configuration. The engine does not switch compilers without a request. Tectonic, Biber, Typst, and LaTeX packages may be downloaded when first needed.

## Installation

The engine is not published to npm. From the repository, `npm pack -w latexic-engine` creates an installable archive. Install that archive with the package manager in the target project. The packaged engine includes the template package; it still requires its declared runtime dependencies.

## Node.js API

Import `createEngine` from `latexic-engine`. Create an engine instance, call `compile` with project files or a path, and close the instance when it is no longer needed. The compile result reports `ok`, the PDF when available, diagnostics, and source navigation. A PDF may exist even when compilation reports errors; check `ok` before treating it as a successful result.

Pass a stable project `id` to reuse compilation state. The API also accepts a main file, engine selection, progress callbacks, and an abort signal. Public types are documented in [api/index.d.ts](api/index.d.ts). In Electron, run the engine in the main process.

## Command-line service

`latexic serve` starts the HTTP service on the local interface, using port 4681 by default. `--port` selects a port. Binding a non-local address with `--host` requires `LATEXIC_API_KEY`. `--engines` controls additional compilers offered by the service.

`latexic serve --attached` is intended for a parent program. It selects an available port unless one is supplied, prints the service address as JSON, and shuts down when the parent closes its input. The [SDK documentation](../sdk/README.md) describes clients that manage this lifecycle.

## HTTP API

Send project content as a ZIP, a LaTeX document, or JSON containing project files. A configured key is supplied using the `Authorization: Bearer` header. The health endpoint does not require a key.

| Endpoint | Purpose |
| --- | --- |
| `POST /v1/compile` | Compile a project and return diagnostics and PDF data |
| `POST /v1/citations` | Check citations; `online` enables external lookups |
| `POST /v1/outline` | Return document headings |
| `GET /v1/engines` | List configured engines and availability |
| `GET /v1/templates` | List available templates |
| `GET /v1/templates/<id>` | Retrieve a template; `format=zip` returns a project archive |
| `GET /v1/health` | Check service availability |

Compilation accepts `main`, `project`, `engine`, `log`, `synctex`, and `allowErrors` query parameters. Request `application/pdf` to receive a PDF response instead of JSON. `allowErrors` permits returning a PDF produced alongside compilation errors.

For integration into a Node.js server, `createApi` from `latexic-engine/http` provides a request handler. The Docker application exposes the engine API when `LATEXIC_API_KEY` is configured. Its web interface has no sign-in, so keep the service on a private interface.

## Security and data

TeX documents can read files accessible to the process account. Shell commands are disabled for the restricted compilation paths, and compilation time is limited. Windows Tectonic compilation adds restricted write access; Linux, macOS, and other TeX distributions have different protection. Isolate untrusted documents in an environment without private files. Project data sent to a remote service leaves the local device.

## Licence

The engine is distributed under [AGPL-3.0-only](LICENSE). Documents processed by the engine remain the property of their authors.
