# Semantic Scholar

Finds published papers in [Semantic Scholar](https://www.semanticscholar.org), with how often each one is cited.

## How to use it

Search for a title, a topic or an author. You can limit the year: `2023`, `2020-2024` or `2020-`.

**Cite** adds the paper to your `.bib` file and puts `\cite{...}` at the cursor. **Add to .bib** only adds it. A paper that is there already is not added twice.

## "Semantic Scholar is busy"

Everybody without a key shares one limit, so this happens often. The extension tries three times. If it still fails, wait a little or add a key of your own under *Use a key of your own*. The key is kept with the settings of the extension and is not encrypted.

## What is sent

Your search words, and your key if you added one, go to `api.semanticscholar.org`.
