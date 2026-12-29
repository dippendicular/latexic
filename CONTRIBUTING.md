# Contributing

Thank you for helping. Reports of bugs, ideas, and corrections to a guideline of a publisher (with a link to its own page) are welcome now.

External code contributions are not being merged yet. Please open an issue to discuss a proposed change.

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

The repository layout is described in the [README](README.md). Include enough information for a maintainer to understand and review the change.

## What to look at for licences

- Your own work only. Name anything that comes from elsewhere, with its licence, before it goes in.
- After a change of dependencies run `node scripts/maintenance/notices.mjs`.
- Templates go in under CC0-1.0 and get a row in the [inventory](templates/README.md).
