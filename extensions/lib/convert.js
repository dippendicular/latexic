// Moves a paper between the document classes of publishers. It reads title, authors, abstract and keywords from one, and writes them for
// another; the text itself is taken over as it is. What cannot be carried over is told. Nothing here changes the paper it was given.
const CLASSES = { article: 'plain', IEEEtran: 'ieee', acmart: 'acm', elsarticle: 'elsevier', llncs: 'springer', 'sn-jnl': 'sn' };
const oneLine = (s) => s.replace(/%.*$/gm, '').replace(/\s+/g, ' ').trim();
/** Takes commands out with what they hold. One inside another goes with it, so it must not be cut twice. */
const dropCommands = (s, names, most = 1) => { let out = ''; let from = 0; for (const c of commands(s, names, most)) if (c.at >= from) { out += s.slice(from, c.at); from = c.end; } return out + s.slice(from); };
const argOf = (s, name) => commands(s, name)[0]?.args[0] ?? '';
/** Splits at \and, which must not be part of \anderson. */
const splitAnd = (s) => s.split(/\\and(?![a-zA-Z])|\\And(?![a-zA-Z])|\\AND(?![a-zA-Z])/).map((x) => x.trim()).filter(Boolean);
const lines = (s) => s.split(/\\\\(?:\[[^\]]*\])?|\n\s*\n/).map((x) => oneLine(x).replace(/^,|,$/g, '').trim()).filter(Boolean);
const MAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
const bare = (s) => oneLine(dropCommands(s, 'thanks|orcidID|orcidlink|orcid|corref|fnref|cortext|inst|email|ead|url').replace(/\\(?:textbf|textit|textsc|emph|texttt|textrm|mbox)(?![a-zA-Z])/g, '').replace(/\\(?:large|small|normalsize|bfseries|itshape|centering)\b|\$\^\{?[^$]*\}?\$|\\textsuperscript\{[^{}]*\}|[{}]/g, ' ')).replace(/~/g, ' ').replace(/\s+,/g, ',').replace(/(?:\s*\\\\)+\s*$/, '').trim();

/** Title, authors, abstract, keywords, the body and the preamble of a paper. `text` has no comments. */
function readPaper(text) {
  const dc = commands(text, 'documentclass')[0];
  const cls = dc?.args[0]?.trim() ?? 'article';
  const kind = CLASSES[cls] ?? 'plain';
  const start = text.indexOf('\\begin{document}');
  const end = text.lastIndexOf('\\end{document}');
  const preamble = text.slice(dc?.end ?? 0, start < 0 ? undefined : start);
  const inside = start < 0 ? '' : text.slice(start + 16, end < 0 ? undefined : end);
  const front = preamble + inside;
  const authors = [];
  const notes = [];
  const abstract = (between(front, 'abstract') ?? holds(front, 'abstract'))?.text ?? '';
  const keywords = ((between(front, 'keywords?') ?? between(front, 'IEEEkeywords') ?? holds(front, 'keywords?'))?.text ?? '').split(/\\sep\b|[,;]|\\and\b|\\textperiodcentered|·/).map((k) => bare(k).replace(/\.$/, '')).filter(Boolean);
  const list = commands(front, 'author');
  const mailOf = (s) => MAIL.exec(s.replace(/\\_/g, '_'))?.[0] ?? '';
  if (kind === 'acm') {
    const marks = commands(front, 'author|affiliation|email|orcid');
    for (const c of marks) {
      const a = authors.at(-1);
      if (c.name === 'author') authors.push({ name: bare(c.args[0] ?? ''), places: [], email: '', orcid: '' });
      else if (a && c.name === 'affiliation') a.places.push(['department', 'institution', 'city', 'state', 'country'].map((k) => oneLine(argOf(c.args[0] ?? '', k))).filter(Boolean).join(', '));
      else if (a && c.name === 'email') a.email = oneLine(c.args[0] ?? ''); else if (a) a.orcid = oneLine(c.args[0] ?? '');
    }
  } else if (kind === 'elsevier' || kind === 'sn') {
    const places = {};
    for (const c of commands(front, 'affiliation|address|affil')) {
      const s = c.args[0] ?? '';
      const parts = kind === 'sn' ? ['orgdiv', 'orgname', 'city', 'state', 'country'].map((k) => oneLine(argOf(s, k))) : ['organization', 'addressline', 'city', 'state', 'country'].map((k) => oneLine(new RegExp(`${k}\\s*=\\s*\\{([^{}]*)\\}`).exec(s)?.[1] ?? ''));
      places[(c.options ?? '').trim()] = parts.filter(Boolean).join(', ') || bare(s);
    }
    for (const c of commands(front, 'author|ead|email|fnm')) {
      const a = authors.at(-1);
      if (c.name === 'author') {
        const s = c.args[0] ?? '';
        const names = kind === 'sn' ? [argOf(s, 'fnm'), argOf(s, 'sur')].filter(Boolean).join(' ') : '';
        const at = (c.options ?? '').split(',').map((k) => k.trim()).filter((k) => places[k]);
        authors.push({ name: oneLine(names) || bare(s), places: at.length ? at.map((k) => places[k]) : Object.values(places).slice(0, 1), email: '', orcid: '' });
      } else if (a && c.name !== 'fnm' && !a.email) a.email = oneLine(c.args[0] ?? '');
    }
  } else if (list.length) {
    const s = list[0].args[0] ?? '';
    if (commands(front, 'institute').length) {
      const places = splitAnd(argOf(front, 'institute')).map((p) => ({ place: bare(p.replace(MAIL, '')).replace(/[,\s]+$/, ''), email: mailOf(p) }));
      for (const a of splitAnd(s)) { const at = (argOf(a, 'inst') || '1').split(',').map((n) => places[Number(n) - 1]).filter(Boolean); authors.push({ name: bare(a), places: at.map((p) => p.place), email: at[0]?.email ?? '', orcid: bare(argOf(a, 'orcidID|orcidlink')) }); }
      if (places.some((p, i) => p.email && authors.filter((a) => a.places[0] === places[i].place).length > 1)) notes.push('An email address belongs to a whole institution there. It was given to the first author of it.');
      const seen = new Set();
      for (const a of authors) { if (a.email && seen.has(a.email)) a.email = ''; seen.add(a.email); }
    } else for (const a of splitAnd(s)) {
      const block = commands(a, 'IEEEauthorblockN')[0];
      const rest = block ? commands(a, 'IEEEauthorblockA')[0]?.args[0] ?? '' : null;
      const parts = block ? [block.args[0], ...lines(rest)] : lines(a);
      const names = bare(parts[0] ?? '').split(/\s*,\s*(?:and\s+)?|\s+and\s+/).filter(Boolean);
      const place = parts.slice(1).filter((p) => !MAIL.test(p.replace(/\\_/g, '_'))).map(bare).filter(Boolean).join(', ');
      const thanks = commands(a, 'thanks').map((c) => c.args[0]);
      for (const n of block ? names : [bare(parts[0] ?? '')]) if (n) authors.push({ name: n, places: place ? [place] : [], email: names.length > 1 && block ? '' : mailOf(a), orcid: '' });
      if (thanks.length) notes.push(`A note of the authors (\\thanks) was left out: "${oneLine(thanks[0]).slice(0, 80)}".`);
      if (block && names.length > 1 && MAIL.test(rest)) notes.push('One block had several authors, so their email addresses have to be added by hand.');
    }
  }
  let body = inside;
  for (const env of ['abstract', 'keywords?', 'IEEEkeywords', 'highlights', 'graphicalabstract', 'CCSXML', 'teaserfigure']) { const m = new RegExp(`\\\\begin\\{${env}\\}[\\s\\S]*?\\\\end\\{(?:${env})\\}`).exec(body); if (m) { body = body.slice(0, m.index) + body.slice(m.index + m[0].length); if (/high|graph|CCS|teaser/.test(env)) notes.push(`"${env}" was left out. The other class has no place for it.`); } }
  if (cls === 'elsarticle') body = body.replace(/\\begin\{frontmatter\}|\\end\{frontmatter\}/g, '');
  body = dropCommands(body, 'title|author|affiliation|affil|address|ead|email|orcid|cortext|fntext|institute|authorrunning|titlerunning|date|keywords|abstract|ccsdesc|shortauthors|journal|pagestyle|thispagestyle|markboth|bmhead', 1).replace(/\\(?:maketitle|IEEEpeerreviewmaketitle|IEEEoverridecommandlockouts|linenumbers|tableofcontents|newpageafter|raggedbottom)(?![a-zA-Z])/g, '');
  return { cls, kind, options: dc?.options ?? '', title: oneLine(dropCommands(argOf(front, 'title'), 'thanks|tnoteref')), authors, abstract: dropCommands(abstract, 'keywords').trim(), keywords, preamble, body: body.replace(/^\s*\n/, '').replace(/\n{3,}/g, '\n\n').trimEnd(), notes };
}

const initial = (n) => n.split(/\s+/).at(-1);
const placesOf = (authors) => [...new Set(authors.flatMap((a) => a.places))];
const TARGETS = {
  plain: {
    name: 'Plain article', head: '\\documentclass[11pt]{article}', style: 'plain', has: [],
    front: (p) => `\\title{${p.title}}\n\\author{${p.authors.map((a) => [a.name, ...a.places, a.email && `\\texttt{${a.email}}`].filter(Boolean).join(' \\\\ ')).join('\n\\and\n')}}\n\\date{}\n\n\\begin{document}\n\\maketitle\n\n\\begin{abstract}\n${p.abstract}\n\\end{abstract}\n${p.keywords.length ? `\\noindent\\textbf{Keywords:} ${p.keywords.join(', ')}\n` : ''}`,
  },
  ieee: {
    name: 'IEEE conference (IEEEtran)', head: '\\documentclass[conference]{IEEEtran}', style: 'IEEEtran', columns: 2, has: [], without: /^(caption|subcaption|geometry|titlesec|authblk|fancyhdr)$/,
    front: (p) => `\\title{${p.title}}\n\\author{${p.authors.map((a) => `\\IEEEauthorblockN{${a.name}}\n\\IEEEauthorblockA{${[...a.places, a.email].filter(Boolean).join(' \\\\\n')}}`).join('\n\\and\n')}}\n\n\\begin{document}\n\\maketitle\n\n\\begin{abstract}\n${p.abstract}\n\\end{abstract}\n${p.keywords.length ? `\n\\begin{IEEEkeywords}\n${p.keywords.join(', ')}\n\\end{IEEEkeywords}\n` : ''}`,
  },
  acm: {
    name: 'ACM conference (acmart)', head: '\\documentclass[sigconf]{acmart}', style: 'ACM-Reference-Format', columns: 2, has: ['natbib', 'hyperref', 'amsmath', 'amssymb', 'graphicx', 'booktabs', 'geometry', 'caption', 'microtype', 'fontenc', 'inputenc', 'xcolor'], without: /^(cite|geometry|titlesec|authblk|fancyhdr|times|newtxmath|newtxtext|mathptmx|lmodern)$/, theorems: /^(theorem|lemma|corollary|proposition|conjecture|definition|example)$/,
    front: (p) => `\\title{${p.title}}\n${p.authors.map((a) => { const all = (a.places[0] ?? '').split(/,\s*/); const rest = all.splice(Math.max(1, all.length - 2)); const inst = all.join(', '); return `\\author{${a.name}}\n${a.orcid ? `\\orcid{${a.orcid}}\n` : ''}\\affiliation{%\n  \\institution{${inst}}\n  \\city{${rest.at(-2) ?? ''}}\n  \\country{${rest.at(-1) ?? ''}}}\n${a.email ? `\\email{${a.email}}\n` : ''}`; }).join('\n')}\n\\begin{document}\n\n\\begin{abstract}\n${p.abstract}\n\\end{abstract}\n${p.keywords.length ? `\n\\keywords{${p.keywords.join(', ')}}\n` : ''}\n\\maketitle\n`,
    notes: () => ['The ACM asks for CCS concepts (\\begin{CCSXML} and \\ccsdesc) and for the rights that it sends you. Add them by hand.', 'City and country of each author were taken from the last two parts of the affiliation. Look at them.'],
  },
  elsevier: {
    name: 'Elsevier journal (elsarticle)', head: '\\documentclass[preprint,12pt]{elsarticle}', style: 'elsarticle-num', has: ['natbib', 'graphicx'], without: /^(cite|natbib|geometry|titlesec|authblk|fancyhdr)$/,
    front: (p) => { const all = placesOf(p.authors); return `\\begin{document}\n\\begin{frontmatter}\n\n\\title{${p.title}}\n\n${p.authors.map((a, i) => `\\author${a.places.length ? `[${a.places.map((x) => all.indexOf(x) + 1).join(',')}]` : ''}{${a.name}${i ? '' : '\\corref{cor}'}}\n${a.email ? `\\ead{${a.email}}\n` : ''}`).join('')}\\cortext[cor]{Corresponding author}\n${all.map((x, i) => `\\affiliation[${i + 1}]{organization={${x}}}`).join('\n')}\n\n\\begin{abstract}\n${p.abstract}\n\\end{abstract}\n${p.keywords.length ? `\n\\begin{keyword}\n${p.keywords.join(' \\sep ')}\n\\end{keyword}\n` : ''}\n\\end{frontmatter}\n`; },
    notes: () => ['The first author was made the corresponding author. Change that if it is somebody else.', 'Name the journal with \\journal{...}.'],
  },
  springer: {
    name: 'Springer LNCS (llncs)', head: '\\documentclass[runningheads]{llncs}', style: 'splncs04', has: [], without: /^(geometry|titlesec|authblk|fancyhdr|amsthm)$/, theorems: /^(theorem|lemma|corollary|proposition|conjecture|definition|example|remark|note|case|claim|problem|question|solution|exercise|property)$/,
    front: (p) => { const all = placesOf(p.authors); return `\\title{${p.title}}\n\\author{${p.authors.map((a) => `${a.name}${a.places.length ? `\\inst{${a.places.map((x) => all.indexOf(x) + 1).join(',')}}` : ''}${a.orcid ? `\\orcidID{${a.orcid}}` : ''}`).join(' \\and\n')}}\n\\authorrunning{${p.authors.length > 2 ? `${initial(p.authors[0].name)} et al.` : p.authors.map((a) => initial(a.name)).join(' and ')}}\n\\institute{${all.map((x) => [x, ...p.authors.filter((a) => a.places[0] === x && a.email).map((a) => `\\email{${a.email}}`)].join(' \\\\\n')).join('\n\\and\n')}}\n\n\\begin{document}\n\\maketitle\n\n\\begin{abstract}\n${p.abstract}\n${p.keywords.length ? `\\keywords{${p.keywords.join(' \\and ')}}\n` : ''}\\end{abstract}\n`; },
    notes: () => ['Springer wants the names in the head of the page in a short form (\\authorrunning). Look at it.'],
  },
};
const FROM_CLASS = { ieee: /\\(IEEE[a-zA-Z]+)/g, acm: /\\(settopmatter|setcopyright|copyrightyear|acm[A-Z]\w*|received|Description|begin\{acks\}|begin\{sidebar\}|begin\{marginfigure\})/g, elsevier: /\\(bibliographystyle\{model[^}]*\}|begin\{highlights\}|tnotetext|nonumnote|tnotemark)/g, springer: /\\(orcidID|index|toctitle|tocauthor)/g, sn: /\\(bmhead|backmatter|begin\{appendices\}|botrule|jyear)/g };

const BROUGHT = { acm: ['amsmath', 'graphicx', 'booktabs', 'xcolor', 'hyperref'], elsevier: ['graphicx'] };

/** `texts` as readDocument gives them. Gives { files: { path: text }, report: [{ level, text }], paper }. The first file is the main one. */
function convertPaper(texts, to) {
  const target = TARGETS[to];
  const [main, ...others] = texts.map((f) => ({ file: f.file, text: withoutComments(f.source) }));
  const paper = readPaper(main.text);
  const report = [];
  const tell = (level, text) => { if (!report.some((r) => r.text === text)) report.push({ level, text }); };
  if (!paper.title) tell('bad', 'No title was found.');
  if (!paper.authors.length) tell('bad', 'No authors were found. Add them by hand.');
  if (!paper.abstract) tell('bad', 'No abstract was found. If it is in a file of its own, move it to the main file first.');
  for (const n of paper.notes) tell('warn', n);
  for (const a of paper.authors) if (!a.places.length) tell('warn', `No affiliation was found for ${a.name}.`);
  // The preamble: packages and definitions stay, what the class itself brings or does not bear goes.
  let pre = dropCommands(paper.preamble, 'title|author|affiliation|affil|address|ead|email|orcid|institute|authorrunning|titlerunning|date|keywords|abstract|setcopyright|copyrightyear|acmYear|acmDOI|acmISBN|acmPrice|acmConference|acmJournal|settopmatter|ccsdesc|shortauthors|journal|markboth|pagestyle|received', 3).replace(/\\begin\{(CCSXML|abstract|keywords)\}[\s\S]*?\\end\{\1\}/g, '');
  for (const c of commands(pre, 'usepackage').reverse()) {
    const names = (c.args[0] ?? '').split(',').map((n) => n.trim()).filter(Boolean);
    const kept = names.filter((n) => !target.has.includes(n) && !target.without?.test(n));
    for (const n of names) if (target.without?.test(n) && !target.has.includes(n)) tell('info', `The package ${n} was left out, because it changes the layout of the publisher or clashes with its class.`);
    if (kept.length === names.length) continue;
    pre = pre.slice(0, c.at) + (kept.length ? `\\usepackage${c.options === null ? '' : `[${c.options}]`}{${kept.join(',')}}` : '') + pre.slice(c.end);
  }
  if (target.theorems) for (const c of commands(pre, 'newtheorem', 2).reverse()) if (target.theorems.test((c.args[0] ?? '').trim())) { const line = pre.indexOf('\n', c.at); pre = pre.slice(0, c.at) + pre.slice(line < 0 ? c.end : line); tell('info', `The class has "${c.args[0]}" itself, so your definition of it was left out.`); }
  // What the old class brought along has to be asked for now.
  for (const n of BROUGHT[paper.kind] ?? []) if (paper.kind !== to && !target.has.includes(n) && !target.without?.test(n) && !commands(pre, 'usepackage').some((c) => c.args[0]?.split(',').some((x) => x.trim() === n))) pre += `\n\\usepackage{${n}}`;
  if (/\\newtheorem|\\theoremstyle/.test(pre) && to === 'springer') pre = pre.replace(/\\theoremstyle\{[^{}]*\}/g, '');
  const fix = (s) => {
    let out = s;
    if (to !== 'ieee') for (const c of commands(out, 'IEEEPARstart', 2).reverse()) out = out.slice(0, c.at) + c.args.join('') + out.slice(c.end);
    if (to !== 'acm') { out = out.replace(/\\begin\{acks\}/g, '\\section*{Acknowledgements}').replace(/\\end\{acks\}/g, ''); out = dropCommands(out, 'Description'); }
    if (to !== 'sn') for (const c of commands(out, 'bmhead').reverse()) out = `${out.slice(0, c.at)}\\section*{${c.args[0]}}${out.slice(c.end)}`;
    if (paper.kind !== to) for (const m of out.matchAll(FROM_CLASS[paper.kind] ?? /$^/g)) tell('warn', `\\${m[1]} belongs to the old class and may not work. It is still in the text.`);
    for (const c of commands(out, 'bibliographystyle').reverse()) out = `${out.slice(0, c.at)}\\bibliographystyle{${target.style}}${out.slice(c.end)}`;
    return out;
  };
  const body = fix(paper.body);
  const files = {};
  const folder = main.file.replace(/[^/]*$/, '');
  const all = [body, ...others.map((f) => f.text)].join('\n');
  if (/\\(?:addbibresource|printbibliography)/.test(paper.preamble + all)) tell('warn', 'The references are made with biblatex. Most publishers want BibTeX, so this has to be changed by hand.');
  else if (!/\\bibliographystyle/.test(all) && /\\bibliography\s*\{/.test(all)) tell('warn', `No \\bibliographystyle was found. ${target.name} uses "${target.style}".`);
  const natbib = /\\cite(?:t|p|author|year|alt|alp)\b/.test(all);
  if (natbib && ['ieee', 'springer', 'plain'].includes(to) && !/\{[^{}]*natbib[^{}]*\}/.test(pre)) { pre += '\n\\usepackage[numbers]{natbib}'; tell('info', 'natbib was added, because the text uses \\citet or \\citep.'); }
  if (target.columns === 2) for (const m of all.matchAll(/\\begin\{(?:tabular|tabularx|longtable)\*?\}(?:\{[^{}]*\})?\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g)) { const n = (m[1].replace(/@\{[^{}]*\}|\{[^{}]*\}/g, '').match(/[lcrpmbXS]/g) ?? []).length; if (n > 5) tell('warn', `A table with ${n} columns may be too wide for one column. Use table* for it.`); }
  if (target.columns === 2 && /\\begin\{longtable\}/.test(all)) tell('bad', 'longtable does not work in two columns.');
  if (target.columns !== 2 && /\\begin\{(?:figure|table)\*\}/.test(all)) tell('info', 'figure* and table* are ordinary ones here, because the page has one column.');
  if (/\\(?:v|h)space\*?\{-/.test(all)) tell('warn', 'Negative spaces were made for the old layout. Look at those places.');
  if (/\\(?:columnbreak|balance|newpage|clearpage|pagebreak)\b/.test(all)) tell('warn', 'Page breaks were made for the old layout. Look at them.');
  if (paper.kind === 'plain' && !['article'].includes(paper.cls)) tell('warn', `The class "${paper.cls}" is not known here, so parts of the front page may be missing.`);
  for (const n of target.notes?.(paper) ?? []) tell('todo', n);
  files[main.file] = `${target.head}\n${pre.replace(/\n\s*\n\s*\n+/g, '\n\n').trim()}\n\n${target.front(paper)}\n${body}\n\n\\end{document}\n`;
  for (const f of others) { const next = fix(f.text); if (next !== f.text) files[f.file] = next; }
  return { files, report, paper, folder };
}
