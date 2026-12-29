// The compilers that LaTeXic knows. No Node here, because the page reads it as well.
export const DEFAULT_ENGINE = 'tectonic';

/** `runsCode`: documents for it can hold a program that the engine runs, so it is only for documents that are trusted. */
export const ENGINES = {
  tectonic: { name: 'Tectonic', language: 'latex', about: 'Comes with LaTeXic and fetches packages by itself' },
  pdflatex: { name: 'pdfLaTeX', language: 'latex', about: 'What most journals use' },
  xelatex: { name: 'XeLaTeX', language: 'latex', about: 'Unicode, and the fonts of this computer' },
  lualatex: { name: 'LuaLaTeX', language: 'latex', about: 'Unicode, fonts, and Lua programs inside documents', runsCode: true },
  typst: { name: 'Typst', language: 'typst', about: 'For Typst documents (.typ)' },
};
/** The engine for a document when nobody chose one. */
export const usualEngine = (main) => (/\.typ$/i.test(main ?? '') ? 'typst' : DEFAULT_ENGINE);
export const languageOf = (main) => (/\.typ$/i.test(main ?? '') ? 'typst' : 'latex');
export const isEngine = (id) => typeof id === 'string' && Object.hasOwn(ENGINES, id);
