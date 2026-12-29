# LaTeXic SDKs

Turn LaTeX and Typst into PDF from your own program. Import the package and start: the engine of LaTeXic is inside it as code, and it fetches Tectonic and LaTeX packages when they are first needed.

| Language | Package |
| --- | --- |
| JavaScript and TypeScript | [javascript/](javascript/README.md) |
| Python | [python/](python/README.md) |
| Go | [go/](go/README.md) |
| Java and Kotlin | [java/](java/README.md) |
| C# and .NET | [csharp/](csharp/README.md) |
| PHP | [php/](php/README.md) |
| Ruby | [ruby/](ruby/README.md) |
| Rust | [rust/](rust/README.md) |
| Dart and Flutter | [dart/](dart/README.md) |
| C++ | [cpp/](cpp/README.md) |
| Any other | [openapi.yaml](openapi.yaml) describes the HTTP interface |

All packages do the same: compile text, files, folders and zips; tell what is wrong with file and line; check citations; read the headings; and give templates to start from.

Building with an AI assistant? The README of each package has all that it needs: how to install, a first program and what to look out for.

The packages are not in the package registries yet. Until then, install them from this repository, as each README tells.

## How it works

`start` runs `engine.mjs`, which is in every package, with Node.js 22 or later. It listens on this computer only, with a new key each time, and stops with your program. `connect` uses an engine that runs elsewhere, such as one started with `latexic serve`.

## For those who work on it

- `node scripts/sdk-engine.mjs` puts the engine from `engine/` into every SDK. A test fails when they differ.
- `node sdk/test/run.mjs` lets every SDK do the same work and compares the answers.

## Licence

AGPL-3.0-only, because the engine is inside each package.
