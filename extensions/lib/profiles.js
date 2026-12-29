// What publishers ask for. Every rule was read on the page in `source` on the day in `checked`, and `quote` is what it says there.
// Rules that could not be read are not here. Do not add one from memory.
const PROFILES = [
  {
    'latexic-profile': 1, id: 'plos-one', version: '1.0.0', venue: 'PLOS ONE', publisher: 'PLOS', type: 'Research article', status: 'verified',
    source: 'https://journals.plos.org/plosone/s/submission-guidelines', checked: '2026-12-29', effective: null,
    rules: [
      { check: 'title.characters', max: 250, quote: '250 characters' },
      { check: 'abstract.words', max: 300, quote: 'Not exceed 300 words.' },
      { check: 'abstract.citations', max: 0, quote: 'Do not include citations in abstracts.' },
      { check: 'linenumbers', quote: 'Include page numbers and line numbers in the manuscript file. Use continuous line numbers.' },
      { check: 'nosection', name: 'funding', quote: 'Do not include funding sources in the Acknowledgments or anywhere else in the manuscript file.' },
      { check: 'nosection', name: 'interest', about: 'Competing interests are entered in the submission system, not in the manuscript.' },
      { check: 'yourself', about: 'A short title of at most 100 characters is entered as well.', quote: '100 characters' },
      { check: 'yourself', about: 'The contributions of the authors are entered in the submission system.', quote: 'Use the CRediT taxonomy' },
      { check: 'yourself', about: 'The first submission is the PDF, not the LaTeX.', quote: 'For your initial submission, upload the PDF as your manuscript file.' },
      { check: 'yourself', about: 'The cover letter has at most one page.', quote: 'The length limit is 1 page.' },
      { check: 'yourself', about: 'Ethics statements about people and animals go into Methods.' },
    ],
  },
  {
    'latexic-profile': 1, id: 'ieee-access', version: '1.0.0', venue: 'IEEE Access', publisher: 'IEEE', type: 'Article', status: 'verified', convert: 'ieee',
    source: 'https://ieeeaccess.ieee.org/authors/submission-guidelines/', checked: '2026-12-29', effective: null,
    rules: [
      { check: 'keywords.count', min: 3, max: 10, quote: 'You must select a minimum of 3 (and a maximum of 10) manuscript keywords upon submission.' },
      { check: 'pages', max: 20, soft: true, quote: 'we strongly recommend keeping the page count under 20 pages.' },
      { check: 'yourself', about: 'It has to be in the template of IEEE Access itself, which LaTeXic does not have. IEEEtran is not the same.', quote: 'double column, single-spaced format using a required IEEE Access template.' },
      { check: 'yourself', about: 'Hand in the source and the PDF.', quote: 'both required upon submission.' },
      { check: 'yourself', about: 'Every author needs a short biography.' },
      { check: 'yourself', about: 'The files may have 40 MB at most.', quote: 'should not exceed 40MB.' },
    ],
  },
  {
    'latexic-profile': 1, id: 'neurips-2026', version: '1.0.0', venue: 'NeurIPS 2026, main track', publisher: 'NeurIPS', type: 'Conference paper', status: 'verified', review: 'double-blind',
    source: 'https://neurips.cc/Conferences/2026/MainTrackHandbook', checked: '2026-12-29', effective: '2026', note: 'The deadline of 2026 has passed. Read the handbook of the next year before you use these.',
    rules: [
      { check: 'pages', max: 9, of: 'the main text, with all figures and tables', quote: 'The main text of a submitted paper is limited to nine content pages, including all figures and tables.' },
      { check: 'anonymous', quote: 'All submissions must be anonymized and may not contain any identifying information' },
      { check: 'yourself', about: 'The checklist in the template has to be filled in.', quote: 'authors are required to complete the paper checklist included in the paper template.' },
      { check: 'yourself', about: 'It has to be in the LaTeX template of NeurIPS.', quote: 'This is the only template we will accept' },
    ],
  },
  {
    'latexic-profile': 1, id: 'elsevier-highlights', version: '1.0.0', venue: 'Highlights for journals of Elsevier', publisher: 'Elsevier', type: 'Highlights only', status: 'verified', convert: 'elsevier',
    source: 'https://www.elsevier.com/researcher/author/tools-and-resources/highlights', checked: '2026-12-29', effective: null, note: 'Only what Elsevier says about highlights. Each journal has a guide of its own for everything else.',
    rules: [
      { check: 'highlights.count', min: 3, max: 5, quote: 'Highlights are three to five (three to four for Cell Press articles) bullet points.' },
      { check: 'highlights.characters', max: 85, quote: '85 characters or fewer, including spaces.' },
      { check: 'yourself', about: 'They are handed in as a Word document.', quote: 'Must be provided as a Word document.' },
    ],
  },
  {
    'latexic-profile': 1, id: 'example-double-blind', version: '1.0.0', venue: 'Example: a conference with anonymous review', publisher: '', type: 'Conference paper', status: 'example', review: 'double-blind',
    source: null, checked: null, effective: null, note: 'Made up, to show what a profile can do. These are the rules of no real conference.',
    rules: [
      { check: 'abstract.words', max: 200 }, { check: 'keywords.count', min: 3, max: 6 }, { check: 'displays.count', max: 8 }, { check: 'references.count', max: 50 },
      { check: 'section', name: 'data' }, { check: 'section', name: 'interest' }, { check: 'anonymous' }, { check: 'linenumbers' },
    ],
  },
];
