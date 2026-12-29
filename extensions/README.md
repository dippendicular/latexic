# Extensions

Each folder here is one extension, and Latexic loads all of them when it starts. To add one, put its folder here and start Latexic again. To take one away, remove its folder.

```
extensions/
  my-extension/
    extension.json   what it is, what it needs and where it shows
    main.js          what it does
    icon.svg         the picture in the bar at the left (optional)
```

`"place"` in `extension.json` is `"side"` for the bar at the left, or `"bottom"` for the panel under the editor.

The full guide is in the app: Extensions > Make your own.

Extensions that you install from the app go to a folder of your own, so that an update of Latexic does not remove them. "Open folder" in the Extensions panel shows it. An extension that did not come with Latexic stays off until you turn it on.
