# Contributing

Thank you for helping. Reports of bugs, ideas, and corrections to a guideline of a publisher (with a link to its own page) are welcome now.

**Code from others is not merged yet.** It first needs a contributor agreement, so that LaTeXic can stay under AGPL-3.0 and also be offered under other
licences. [CLA.md](CLA.md) is a **draft** that the project owner has not approved. It is not in force and nobody is asked to sign it. This page will say when that changes. Until then,
please open an issue instead of a pull request with code.

## Sharing a template

Share your own work under CC0-1.0. Remove private information and identify any third-party material and its licence. Open an issue describing the template and attach a zip; the New project page can download an existing project as a zip. A person will review submissions before any are included. Do not send unpublished or confidential work.

## Reporting a bug

Say what you did, what you expected, and what happened, with the version from Settings > Backup and reset. A small document that shows the problem helps most.
Do not attach a manuscript that is not public.

## Working on the code

```sh
npm install
npm run setup   # downloads the LaTeX engine, once
npm start       # builds and opens the app
npm test        # lint and tests
```

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains the parts and [CLAUDE.md](CLAUDE.md) holds the rules of the repository. A fix comes with a test that fails without it.

## What to look at for licences

- Your own work only. Name anything that comes from elsewhere, with its licence, before it goes in.
- After a change of dependencies run `node scripts/maintenance/notices.mjs`.
- Templates go in under CC0-1.0 and get a row in the [inventory](templates/README.md). See [docs/LICENSING.md](docs/LICENSING.md).
