# Public information pages

The texts of the GitHub wiki and of the pinned discussions. Edit them here. After a push to `master`, the workflow [info-update.yml](../workflows/info-update.yml) publishes them.

| Files | Published to |
| --- | --- |
| `wiki/*.md` | The wiki page with the same name |
| `discussions/*.md` | The discussion whose `number` is at the top of the file |

## When you are asked to update these pages

This is for people and for AI agents such as Claude Code and Codex.

1. See what changed since these pages were last edited: `git log -1 --format=%H -- .github/info_update`, then the commits and the uncommitted changes after it.
2. Check each fact against its source:

   | Fact | Source |
   | --- | --- |
   | Version | `version` in `package.json` |
   | Setup and start commands | `scripts` in `package.json`, `README.md` |
   | Commands and options | `node engine/cli/cli.mjs --help` |
   | Extensions and their categories | `extensions/*/extension.json` |
   | Keyboard shortcuts | `src/app/shortcuts.js` |
   | SDK languages | `sdk/README.md` |
   | Downloads | The releases page on GitHub |

3. Change only what is no longer true or is missing. Keep the rest word for word.
4. If the version changed, check the table of supported versions in `SECURITY.md` in the root of the repository. It is not published from here.
5. Run `node .github/info_update/publish.mjs check`.
6. Tell the owner what you changed, and why. Commit or push only when asked.

## Rules

- Describe only what works now. Do not announce plans, or features that nobody has tried in the app.
- These pages are public. Never copy from `.agents/`, and never include keys, private paths or personal details.
- Write short, plain English. The name is LaTeXic.
- Link to wiki pages as `[[Getting Started]]`. In a file name, a space is a hyphen: `Getting-Started.md`.
- Keep facts that change often in the wiki, and link to them from the discussions.

## Good to know

- An edit made on the GitHub website is lost at the next publish that changes that page. Edit here instead.
- For a new wiki page, add the file and a line in `wiki/_Sidebar.md`.
- Deleting a file here does not delete its wiki page. Delete that on the website.
- For a new discussion, create it on the website first. Then add a file with its title and number.
- If GitHub does not let the workflow edit the discussions, add a repository secret `INFO_UPDATE_TOKEN`: a fine-grained token for this repository only, with read and write access to Discussions.
