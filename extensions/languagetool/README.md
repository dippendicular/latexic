# LanguageTool

Checks spelling, grammar and, if you like, style with [LanguageTool](https://languagetool.org).

## How to use it

Open a `.tex` file and press **Check this file**. For each place you see what is wrong and up to four corrections; press one to use it. **Add word** keeps a name or a technical term from being shown again.

LaTeX commands, formulas, tables and citations are marked as such, so they are not corrected.

## What is sent

With *languagetool.org*, the text of the open file goes to their server. You are asked before the first time. Without an account it takes about 75 KB in a minute, so a long file is sent in parts.

## Keep everything on your computer

LanguageTool can run on your own computer; then nothing leaves it.

1. Download LanguageTool from languagetool.org and unpack it. It needs Java.
2. In that folder run `java -cp languagetool-server.jar org.languagetool.server.HTTPServer --port 8081`
3. In this extension choose *This computer (port 8081)*.
