# Research dataset explorer

Finds datasets that have a DOI, so that you can use and cite them properly.

## How to use it

1. Choose where to look. *DataCite* covers datasets from multiple archives and can take time to respond. Zenodo search has returned HTTP 403 and may be unavailable.
2. Search. Each result shows its licence. "No licence given" means that you should ask before you use the data.
3. **Cite** adds it to your `.bib` file with its DOI and publisher, marked as a dataset, and puts `\cite{...}` at the cursor.

**Data availability statement** inserts a section that cites the datasets you added this way. Read it and change it to what is true for your study.

## What is sent

Your search words go to `zenodo.org` or `api.datacite.org`, whichever you chose.
