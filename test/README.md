# Tests

| Command | What it runs | Needs |
| --- | --- | --- |
| `npm test` | The code check, and everything below but the window | |
| `npm run test:app` | `app/`: parts of the window without a window, such as settings, tabs and warnings | |
| `npm run test:engine` | `engine/`: compiling, reading LaTeX, references, the command line and the HTTP service | `npm run setup` for the ones that compile |
| `npm run test:extensions` | `extensions/`: what extensions may do, and the ones that come with LaTeXic | |
| `npm run test:window` | `window/`: builds the app, opens it and clicks through it | a screen |
| `npm run test:all` | All of it, before a release | |

`project/` checks the licences, and that the SDKs hold the newest engine. The SDKs themselves are tested by `node sdk/test/run.mjs`.

One file: `node --test test/engine/bib.test.mjs`. One test: add `--test-name-pattern="words of its name"`.

## Rules

- A fix comes with a test that fails without it.
- A test goes into the folder of what it tests, and is called `<subject>.test.mjs`.
- Tests write only to a temporary folder. The window tests open the app with a data folder of their own, never with yours.
- What a computer may not have (TeX, Typst, Python, R) is skipped with a reason, not failed.
- `helpers/` is shared code, `fixtures/` holds papers to test with. All of those are made up.
