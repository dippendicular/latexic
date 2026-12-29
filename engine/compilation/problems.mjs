// Turns engine output into a list of problems the editor can point at.

const stripComment = (s) => s.replace(/\s+$/, '');

/** Finds the offending source text for each "! message" in a TeX log. */
function logErrors(log) {
  const lines = log.split(/\r?\n/);
  const found = [];
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].startsWith('! ')) continue;
    const message = lines[i].slice(2);
    for (let j = i + 1; j < Math.min(i + 25, lines.length) && !lines[j].startsWith('! '); j++) {
      const m = /^l\.(\d+) ?(.*)$/.exec(lines[j]);
      if (m) { found.push({ message, line: +m[1], context: stripComment(m[2]) }); break; }
    }
  }
  return found;
}

export function resolveFile(name, files) {
  const clean = name.replace(/\\/g, '/').replace(/^\.\//, '');
  return [clean, `${clean}.tex`].find((n) => files.includes(n)) ?? null;
}

export function parseProblems(stderr, log, files, main, blg = '') {
  const out = [];
  const seen = new Set();
  const add = (p) => {
    const key = [p.severity, p.file, p.line, p.message].join('|');
    if (!seen.has(key)) { seen.add(key); out.push(p); }
  };
  const details = logErrors(log);

  for (const line of stderr.split(/\r?\n/)) {
    const m = /^(error|warning): (.*)$/.exec(line);
    if (!m) continue;
    const [, severity, rest] = m;
    // Chatter that says nothing about the document.
    if (/^\s{2,}\S|Requested font "|^\S+:\d+:\s+->|warnings were issued by|ToUnicode CMap|nullfont|Object @page\.\d+ already defined|xdvipdfmx|omitting circular Makefile|did not produce ".*\.xdv"/.test(rest)) continue;
    const at = /^(.*?):(\d+): (.*)$/.exec(rest);
    if (at) {
      const file = resolveFile(at[1], files);
      let message = at[3];
      if (severity === 'error') {
        const d = details.find((e) => e.line === +at[2] && e.message.startsWith(message.slice(0, 40)));
        const token = d && /Undefined control sequence/.test(message) && /\\([A-Za-z@]+|.)$/.exec(d.context);
        if (token) message = `Undefined control sequence ${token[0]}`;
      }
      if (/runsystem\(/.test(message)) message = 'Running shell commands from a document is turned off.';
      if (message.trim()) add({ severity, file, line: file ? +at[2] : null, message });
    } else if (/program not found/.test(rest)) {
      add({ severity, file: null, line: null, message: 'This document needs a helper program (such as Biber) that is not installed.' });
    } else if (/Access is denied/.test(rest)) {
      add({ severity, file: null, line: null, message: 'The document tried to write a file outside its own folder, so it was blocked.' });
    } else if (!/accessing absolute path|errors were issued by|halted on potentially-recoverable/.test(rest)) {
      add({ severity, file: null, line: null, message: rest });
    }
  }

  for (const m of blg.matchAll(/^(?:Warning--(.*)|(I couldn't open (?:database|style) file .*|I found no .*)|(?:\[\d+\] \S+> )?(WARN|ERROR) - (.*))\r?$/gm)) {
    add({ severity: m[2] || m[3] === 'ERROR' ? 'error' : 'warning', file: null, line: null, message: `Bibliography: ${m[1] ?? m[2] ?? m[4]}` });
  }

  // TeX wraps its log at 79 columns, so join each warning up to the next blank line.
  const re = /^(?:LaTeX|Package (\S+)) Warning: ([\s\S]*?)(?:\n\s*\n|$(?![\s\S]))/gm;
  for (const m of log.replace(/\r/g, '').matchAll(re)) {
    const text = m[2].replace(/\n\([^)]*\)\s*/g, ' ').replace(/\n/g, '').replace(/\s+/g, ' ').trim();
    if (/There were undefined|Label\(s\) may have changed|rerun|inputenc package ignored/i.test(text)) continue;
    const at = / on input line (\d+)\.?$/.exec(text);
    // The log does not reliably say which file a warning is in, so only link it for single-file projects.
    const single = files.filter((f) => f.endsWith('.tex')).length === 1;
    add({
      severity: 'warning', file: at && single ? main : null, line: at && single ? +at[1] : null,
      message: (m[1] ? `${m[1]}: ` : '') + (single ? text.replace(/ on input line \d+\.?$/, '') : text),
    });
  }
  return out.sort((a, b) => (a.severity === 'error' ? 0 : 1) - (b.severity === 'error' ? 0 : 1));
}
