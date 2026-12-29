# Extensions

Each folder here is one extension, and LaTeXic loads all of them when it starts. To add one, put its folder here and start LaTeXic again. To take one away, remove its folder.

```
extensions/
  my-extension/
    extension.json   what it is, what it needs and where it shows
    main.js          what it does
    icon.svg         the picture in the bar at the left (optional)
```

`"place"` in `extension.json` is `"side"` for the bar at the left, or `"bottom"` for the panel under the editor.

The full guide is in the app: Extensions > Make your own.

Extensions that you install from the app go to a folder of your own, so that an update of LaTeXic does not remove them. "Open folder" in the Extensions panel shows it. An extension that did not come with LaTeXic stays off until you turn it on.

## An extension that asks an AI service

LaTeXic itself knows no AI service. `claude`, `openai` and `llama` here are ordinary extensions, and yours can do the same with any other service.

`extension.json` names the site and asks for a place to keep the key:

```json
{
  "id": "my-ai",
  "name": "My AI",
  "api": "1.3",
  "permissions": ["secrets", "network", "read", "write", "link"],
  "hosts": ["api.example.com"],
  "desktop": true
}
```

`main.js` uses the key and reads the answer as it arrives:

```js
// Asks for the key once. `check` throws when the key does not work, and then it is not kept.
await latexic.secrets.ask('key', { label: 'API key', check: (key) => tryIt(key) });

const key = await latexic.secrets.get('key');
const answer = await latexic.fetch('https://api.example.com/v1/chat', {
  method: 'POST',
  headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
  body: JSON.stringify({ question }),
  onText: (piece) => show(piece),
  signal: stop.signal, // an AbortController of yours
});
if (!answer.ok) throw new Error(answer.text);
```

- The person decides whether to give a key. The operating system encrypts it, and LaTeXic gives it to no other extension.
- Never write a key into `main.js`: everybody who has the extension can read it there.
- `latexic.fetch` reaches only the sites in `hosts`, and LaTeXic shows them before the extension is installed.
- `"lib": ["chat"]` gives you the chat window of the three extensions here. [lib/chat.js](lib/chat.js) says what it needs from your service.
