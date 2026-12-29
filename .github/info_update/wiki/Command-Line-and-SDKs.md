## Command line

Run this once in the `latexic` folder:

```sh
npm link
```

Then use `latexic` in any project folder:

| Command | What it does |
| --- | --- |
| `latexic compile` | Makes a PDF |
| `latexic watch` | Compiles again whenever a file changes |
| `latexic templates` | Lists the templates |
| `latexic new <template> <folder>` | Starts a project from a template |
| `latexic check` | Checks citations against the `.bib` files |
| `latexic engines` | Shows the available compilers |
| `latexic serve` | Answers HTTP requests from other programs |

Run `latexic --help` for all commands and options.

## SDKs

With an SDK, your own program can turn LaTeX and Typst into PDF. There are SDKs for JavaScript and TypeScript, Python, Go, Java and Kotlin, C#, PHP, Ruby, Rust, Dart and C++.

They need Node.js 22 or later. They are not in the package registries yet, so install them from this repository. The [SDK guide](https://github.com/dippendicular/latexic/blob/master/sdk/README.md) links to the instructions for each language.

The SDK packages contain the LaTeXic engine and are licensed under AGPL-3.0-only. Check that this fits your project before you distribute it.

## HTTP API

`latexic serve` listens on port 4681 on your own computer. The [engine documentation](https://github.com/dippendicular/latexic/blob/master/engine/README.md) describes the requests.