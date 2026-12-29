# latexic-engine

Turns LaTeX into PDF without a window: from Node, from any language over HTTP, or from the command line. The Latexic desktop app, web app and command are built on it.

- Compiles text, folders and zips, and finds the main document itself
- Reports problems with their file and line
- Compiles the same project again in one pass where possible
- Finds the source line behind a place in the PDF
- Checks citations against the `.bib` files, and against Crossref and DataCite if you ask
- Comes with templates for papers, resumes, letters and slides

It needs Node 22 or later on Windows, Linux or macOS. There is no need to install TeX: the first compile downloads [Tectonic](https://tectonic-typesetting.github.io) and Biber (`setup()` does it earlier). LaTeX packages are downloaded when a document first uses them, and kept.

The package is not on npm yet. In this repository, make a file you can install anywhere:

```sh
npm pack -w latexic-engine
npm install /path/to/latexic-engine-0.4.0.tgz
```

## From Node (and Electron)

```js
import { writeFile } from 'node:fs/promises';
import { createEngine } from 'latexic-engine';

const engine = createEngine();
const result = await engine.compile({
  files: { 'main.tex': '\\documentclass{article}\\begin{document}Hello\\end{document}' },
});
if (result.ok) await writeFile('main.pdf', result.pdf);
else console.log(result.problems); // [{ severity, file, line, message }]
await engine.close();
```

`compile` also takes `path` (a `.tex` file, folder or zip), `main`, `onProgress`, `onPreview` and `signal`. Pass the same `id` each time you compile the same project: later compiles are faster, and a new one replaces one still running.

`result.sourceAt(page, x, y)` gives `{ file, line }` for a place on a page, in points from its top left. All types are in [index.d.ts](index.d.ts).

In Electron, use it in the main process, not in a window.

## From any language, over HTTP

```sh
npx latexic serve                                       # this computer only, port 4681
LATEXIC_API_KEY=choose-a-long-key npx latexic serve --host 0.0.0.0   # other computers too
```

| Request | Answer |
| --- | --- |
| `POST /v1/compile` | `{ ok, main, seconds, passes, problems, pdf }`, with the PDF in base64 |
| `POST /v1/compile` with `Accept: application/pdf` | The PDF, or status 422 with `problems` |
| `POST /v1/citations` | `{ ok, citations, bibErrors, unused }`; add `?online` to look entries up |
| `POST /v1/outline` | The headings of each `.tex` file |
| `GET /v1/templates`, `GET /v1/templates/<id>?format=zip` | The templates, and one of them as a project |
| `GET /v1/health` | `{ ok: true }`; needs no key |

Send a project in one of three ways: a zip (`application/zip`), one document (`application/x-tex`), or JSON:

```json
{ "main": "main.tex", "files": { "main.tex": "...", "logo.png": { "base64": "..." } } }
```

Add these to the address of a compile when you need them:

- `main=paper.tex`: the main document, for zips
- `project=my-paper`: a name for the project, so that compiling it again is faster
- `log`: include the TeX log
- `synctex`: include the SyncTeX data
- `allowErrors`: give the PDF even if there were errors

With a key, send `Authorization: Bearer <key>`.

curl:

```sh
curl --data-binary @paper.zip -H "Content-Type: application/zip" -H "Accept: application/pdf" http://127.0.0.1:4681/v1/compile -o paper.pdf
```

Python:

```python
import base64, json, urllib.request

body = json.dumps({"files": {"main.tex": r"\documentclass{article}\begin{document}Hello\end{document}"}}).encode()
request = urllib.request.Request("http://127.0.0.1:4681/v1/compile", body, {"Content-Type": "application/json"})
result = json.load(urllib.request.urlopen(request))
if result["ok"]:
    open("main.pdf", "wb").write(base64.b64decode(result["pdf"]))
else:
    print(result["problems"])
```

To answer the same requests inside your own server, use `createApi(engine, { key })` from `latexic-engine/http`. It is a function from `Request` to `Response`.

## In Docker

The Latexic image answers these requests when it has a key:

```sh
docker run -p 127.0.0.1:4680:4680 -e LATEXIC_API_KEY=choose-a-long-key latexic:0.4.0
```

The web app is on the same port and has no sign-in, so keep that port private.

## Documents from people you do not trust

TeX is a programming language. The engine turns off shell commands, limits the time of each pass, and on Windows keeps the TeX program from writing outside its own folders. On Linux and macOS the operating system does not add that last protection, and on every system a document may be able to read files that the engine's user can read. For a public service, run it in a container that holds nothing private.
