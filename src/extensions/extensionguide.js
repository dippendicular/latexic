// The guide for people who write extensions, and the project that they start with.
import { encode } from 'latexic-engine/project/project.js';
import { API_VERSION, PERMISSIONS } from './extensionmanifest.js';

export const starter = () => ({
  'extension.json': encode(JSON.stringify({ id: 'my-extension', name: 'My extension', version: '1.0.0', description: 'Counts the figures in the open file.', author: '', permissions: ['read'], place: 'side' }, null, 2)),
  'icon.svg': encode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v14H4z"/><path d="m4 16 5-5 4 4 2.5-2.5L20 17"/></svg>\n'),
  'main.js': encode(`// Runs when LaTeXic starts. Everything it can do is in "latexic"; see GUIDE.md.
const out = document.createElement('p');
document.body.append(out);

async function count() {
  const { path, text } = await latexic.document();
  const n = (text ?? '').split('\\\\begin{figure').length - 1;
  out.textContent = \`\${n} figures in \${path}\`;
  latexic.status(\`\${n} figures\`);
}
latexic.on('change', count);
latexic.on('open', count);
latexic.command('count', 'Count the figures', async () => { await count(); latexic.panel.open(); });
count();
`), 'GUIDE.md': encode(GUIDE),
});
export const GUIDE = `# Extensions for LaTeXic

An extension is a folder, or a zip of one, with these files:

- \`extension.json\`: what it is and what it needs
- \`main.js\`: what it does
- \`icon.svg\`: its picture in the bar at the left. Its shape is used, not its colours. Without it, the first letter shows

To make one, choose Extensions > Make your own. That opens a project with a working example.
Then choose Extensions > Run this project as an extension, each time you want to try a change.
To share it, choose Save > Zip. Others install that zip in the Extensions view.

What you install goes to a folder of your own (Extensions > Open folder). The ones that came with LaTeXic are in
the folder \`extensions\` where LaTeXic is installed. A folder that you put there yourself stays off until you turn it on.

## extension.json

    {
      "id": "my-extension",
      "name": "My extension",
      "version": "1.0.0",
      "description": "One sentence.",
      "author": "You",
      "permissions": ["read"],
      "place": "side",
      "desktop": false
    }

\`place\` is where it shows: \`side\` for the bar at the left, \`bottom\` for the panel under the editor.
\`desktop: true\` hides it in the browser version. \`"lib": ["chat"]\` adds the chat window that Claude, OpenAI and Llama use: \`chat({ service, about })\`, where \`service\` has \`models({ key })\` and \`ask({ key, model, system, messages, signal }, onText)\`. Any AI service can be added this way. Permissions:

${Object.entries(PERMISSIONS).map(([k, v]) => `- \`${k}\`: ${v[0].toLowerCase()}${v.slice(1)}`).join('\n')}

## main.js

It runs in a page of its own, which is also its window in LaTeXic: add what you want to show to \`document.body\`.
The page has LaTeXic's colours as CSS variables (\`--ink\`, \`--muted\`, \`--accent\`, \`--line\`, \`--good\`, \`--error\` and more).
It cannot reach the internet without \`network\`, and never the disk. All of these give a promise:

| Call | What it does | Permission |
| --- | --- | --- |
| \`latexic.document()\` | \`{ path, text, selection, main, project }\` of the open file | read |
| \`latexic.files.list()\` | The paths of all files | read |
| \`latexic.files.read(path)\` | The text of a file | read |
| \`latexic.files.write(path, text)\` | Replaces a file. The version before stays in History | write |
| \`latexic.insert(text)\` | Adds text at the cursor | write |
| \`latexic.problems([{ file, line, severity, message }])\` | Shows them with the warnings | |
| \`latexic.goto(file, line)\` | Goes there | |
| \`latexic.command(id, title, run)\` | Adds it to the Extensions menu and to Search | |
| \`latexic.status(text, title)\` | A short text. A number in it shows on the icon; at the bottom the text is the name of the tab | |
| \`latexic.panel.open()\`, \`.close()\` | Its window | |
| \`latexic.notify(title, text)\` | A notification | notify |
| \`latexic.storage.get(key)\`, \`.set(key, value)\` | Keeps up to 1 MB on this device | |
| \`latexic.terminal(command, title)\` | Runs a command in the terminal, after asking | terminal |
| \`latexic.image(name, bytes, { insert, caption })\` | Adds a picture (PNG, JPEG, SVG or PDF), after showing it. Gives its path, or null | write |
| \`latexic.fetch(url, { method, headers, body, onText, signal })\` | Asks one of the sites in \`"hosts"\`: \`{ ok, status, text, json() }\`. With \`onText\` the answer arrives piece by piece, \`signal\` stops it | network |
| \`latexic.secrets.ask(name, { label, check })\` | Lets the person enter a password or API key and keeps it, encrypted, if \`check(value)\` does not throw. Desktop app only, like the two below | secrets |
| \`latexic.secrets.get(name)\` | Gives it back, or null. No other extension can read it | secrets |
| \`latexic.secrets.delete(name)\` | Forgets it | secrets |
| \`latexic.openLink(url)\` | Opens an https page in the browser, after asking | link |

Events, with \`latexic.on(name, run)\`:

- \`change\` \`{ path }\`: something was typed (needs read)
- \`open\` \`{ path }\`: another file is showing (needs read)
- \`project\` \`{ name }\`: another project was opened (needs read)
- \`compiled\` \`{ ok, errors, warnings, seconds }\`
- \`panel\` \`true\` or \`false\`: its window opened or closed
`;
