# LaTeXic Publish

Gets a paper ready to hand in. Your paper itself is never changed: what is made goes into a new project or a zip.

## Check

Choose a journal or conference. Each rule shows what is required, what was found, and what the publisher says about it. Some rules only you can check, such as the number of pages of the main text.

Verified profiles record their publisher source and review date. Check the current publisher guidance before submission.

**Profiles** lets you make your own from the guide of your journal, change a copy, and share it as a file. When you change a profile, its version goes up, and the report names the version it was made with.

## Anonymous

Makes a copy for double-blind review. It leaves out names, places, addresses, ORCIDs, notes about the authors, acknowledgements, funding, biographies, the author in the details of the PDF, and all comments. Then it lists what is still there and may give you away, such as a link to your repository or "our earlier work". A program cannot find everything, so read the copy yourself.

## Letter

Fills in a cover letter. Declarations, such as "not under consideration by another journal", are only in it when you tick them. They are never ticked for you. You can keep templates of your own; `{{title}}` and the like are filled in.

## Package

Saves a zip with the files that the paper uses, the PDF, the cover letter and the report. Files that it does not use stay out. The anonymous copy is always a zip of its own.

## Convert

Moves title, authors, affiliations, abstract, keywords and text to the class of another publisher: IEEE (IEEEtran), ACM (acmart), Elsevier (elsarticle), Springer (llncs) or a plain article. It reads these and `sn-jnl`. What needs a look afterwards is listed. Tables, long formulas and the places of figures always do.

It does not have the templates of single journals, such as the one of IEEE Access.

## Profile format

Profiles are JSON files identified by `latexic-profile`, `id`, `version`, and `venue`. Record the publisher's guidance URL and verification date in `source` and `checked`. The `rules` array contains the checks to apply. A profile created by a user is identified separately from a verified publisher profile.

Rules with `min` and `max`: `title.characters`, `title.words`, `abstract.words`, `abstract.citations`, `text.words`, `keywords.count`, `figures.count`, `tables.count`, `displays.count`, `references.count`, `highlights.count`, `highlights.characters`, `pages`. Rules with `name` (data, interest, funding, ethics, authors, thanks, ai): `section`, `nosection`. Others: `anonymous`, `linenumbers`, `doi`, and `yourself` with a text in `about`.

## What is sent

Nothing. The publisher's page opens in your browser when you press its button.
