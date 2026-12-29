## What you need

- [Node.js](https://nodejs.org) 22 or later
- [Git](https://git-scm.com)
- An internet connection for the setup

## Install

```sh
git clone https://github.com/dippendicular/latexic.git
cd latexic
npm install
npm run setup
```

`npm run setup` downloads the LaTeX compiler and common packages. You need it only once.

## Open LaTeXic

| To use | Run |
| --- | --- |
| The desktop app | `npm start` |
| LaTeXic in a browser | `npm run web`, then open `http://127.0.0.1:4680` |

The web version has no user accounts. Keep it on your own computer or a private network.

## Make your first PDF

1. Create a project from a template, or open a folder, a `.tex` file or a project ZIP.
2. Write your text in the Code or the Visual editor.
3. Press `Ctrl+Enter` to compile. The PDF opens next to your text.
4. Press `Ctrl+S` to save a version.

The first compile can take longer, because LaTeXic may need to download packages.

## If it does not compile

- Press `Ctrl+Shift+M` to see the problems, with their file and line.
- Press `F8` to go to the next problem.
- Check that you are online if a package is used for the first time.
- Still stuck? [Open an issue](https://github.com/dippendicular/latexic/issues) with a small example. Do not attach an unpublished manuscript.