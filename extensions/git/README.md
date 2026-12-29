# Git integration

Shows what changed in your project and lets you commit, push and pull without a terminal.

## What you need

- The desktop version of LaTeXic and [Git](https://git-scm.com).
- To work with GitHub or GitLab, a repository there. Sign in once in a terminal, for example with `git push`; this extension uses that sign-in and never asks for a password.

## How to use it

1. **Start a repository**, or open a folder that is one already.
2. Write what you changed and press **Commit**. Without a choice, all changes go in. **Add** next to a file chooses only some.
3. **Push** sends your commits, **Pull** gets those of others. Pull only works when nothing has to be merged; if both sides changed, merge in a terminal.

LaTeXic asks once for each project before it runs programs in it, because a repository can contain settings that start programs.

## Version history or Git?

LaTeXic's own version history works by itself and stays on your computer. Git is for sharing work. They do not disturb each other: LaTeXic's versions are left out of the repository.
