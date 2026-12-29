# Licensing

What may be done with each part of LaTeXic. This page explains; the licence texts decide. It is not legal advice.

| Part | Where | Licence |
| --- | --- | --- |
| The application, the engine, the command line, the server and the extensions that come along | everything not named below | [AGPL-3.0-only](../LICENSE) |
| Document templates and their pictures | `files` in `engine/templates.js`, `public/templates/` | [CC0-1.0](../templates/LICENSE), see the [inventory](../templates/README.md) |
| Extension SDK: type definitions, schema and starting point for extensions | `sdk/extension/` | [Apache-2.0](../sdk/extension/LICENSE) |
| Documentation | `docs/`, the README files, `CONTRIBUTING.md` | [CC-BY-4.0](LICENSE) |
| Name, logo and icons of LaTeXic | `public/brand/`, `build/icon.*` | rights reserved, see [TRADEMARK.md](../TRADEMARK.md) |
| Work of others | named in [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md) | its own licence, unchanged |

Licence texts and `CLA.md` are not covered by the licence of the documentation.

## Your documents are yours

**Writing with LaTeXic does not put your work under the AGPL.** The licence covers the program, not what you make with it. Your source files,
the PDF, pictures, data and version history belong to you or to whoever you agreed with, such as a publisher. This is also true
when you begin with a template: templates are under CC0-1.0, so nothing of the AGPL gets into your document.

Two things are outside our hands: the classes, packages and fonts that your document uses have licences of their own, and what you quote or include keeps the rights of
its authors.

## Using the program

- Use it for anything, also at work and for money, without asking.
- If you give a copy or a changed version to others, give them the source under AGPL-3.0-only too.
- If others use **your changed version** over a network, offer them its source (section 13 of the licence).

## Contributions and other licences

LaTeXic may also be offered under other terms, for example a commercial licence. That needs the rights to all of its code, so contributions of code from
others will need the agreement in [CLA.md](../CLA.md). That text is a draft and not in force. Nothing that is published under AGPL-3.0 can be taken back:
those versions stay free.

## Audit of dependencies

State of 29 December 2026. `node scripts/notices.mjs --check` repeats the part about npm packages, and a test fails when a package that is needed to run
has a licence that was not looked at.

- **npm packages that are shipped**: MIT, Apache-2.0, OFL-1.1 and Unlicense. All can be combined with AGPL-3.0.
- **npm packages used only to build**: MIT, ISC, BSD, Apache-2.0, MPL-2.0, BlueOak-1.0.0, Python-2.0 and similar. They are not handed out.
- **Tectonic, Biber, Typst**: programs of their own that LaTeXic starts. They are not combined with its code.
- **Typst for browsers** (web version only): Apache-2.0, which may be combined with AGPL-3.0. Its fonts are under OFL-1.1, the GUST Font License and
  the licence of Bitstream Vera, and are handed out unchanged with their notice.
- **Electron**: MIT. It brings FFmpeg under LGPL-2.1 as a separate library that can be replaced.

No conflict with AGPL-3.0 was found in the npm packages.

## Open questions

These were not resolved, and compatibility is not assumed.

1. **Parts inside the Tectonic program.** Its licence says that it derives from works under many open-source licences. If parts under the GPL are inside,
   handing out the program may ask for an offer of its source. Until this is settled: link to the source of the exact version with every download.
2. **Biber** is packed with Perl and many modules. Only the licence of Biber itself was checked. The same is true
   for the Rust libraries inside both builds of Typst.
3. **TeX packages in the app.** The bundle comes from TeX Live, which accepts only free software, but the files that are packed into the app were not
   checked one by one. This includes `llncs.cls`, whose licence has changed between versions.
4. **Extensions of others.** The SDK is under Apache-2.0. Whether an extension that only sends messages to LaTeXic is independent of the AGPL is not settled by that. A
   written exception from the owner would make it clear.
5. **The name.** "LaTeXic" is close to LaTeX, and TeX is a name of the American Mathematical Society. No search for trademarks was made.
6. **Earlier versions.** Before December 2026 the repository was public without a licence. If anyone else contributed code then, their permission is needed.
