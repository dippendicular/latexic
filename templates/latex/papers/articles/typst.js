import { paper } from '../../../shared.js';

export default { id: 'typst', category: 'Papers', name: 'Typst article', about: 'The same kind of paper, written in Typst', code: '= Introduction\nWrite here. A formula:\n\n$ e^(i pi) + 1 = 0 $\n\n#figure(\n  table(columns: 2,\n    [A], [B]),\n  caption: [Results],\n)', files: {
    'main.typ': `#set document(title: "Title of the paper", author: "Your name")
#set page(paper: "a4", margin: 2.5cm, numbering: "1")
#set text(size: 11pt, lang: "en")
#set par(justify: true)
#set heading(numbering: "1.1")

#align(center)[
  #text(size: 17pt, weight: "bold")[Title of the paper]

  Your name \\
  Your university
]

#align(center, block(width: 85%)[
  *Abstract.* What you did, how, and what came out of it.
])

= Introduction <introduction>
Say what the problem is. Refer to a part as @introduction and to earlier work as @example.

= Method
A formula gets a number when it has one to refer to:
#set math.equation(numbering: "(1)")
$ x = (-b plus.minus sqrt(b^2 - 4 a c)) / (2 a) $ <solution>

= Results
@results shows how a table is written.

#figure(
  table(
    columns: 3,
    table.header([*Method*], [*Size*], [*Score*]),
    [First], [100], [0.81],
    [Second], [100], [0.87],
  ),
  caption: [Example values. Replace them with your own.],
) <results>

= Conclusion
Say what follows from @results and @solution.

#bibliography("references.bib")
`,
    'references.bib': `@article{example,
  author  = {Author, Anna and Writer, Ben},
  title   = {An example entry to replace},
  journal = {Name of the journal},
  year    = {2024},
}
`,
  } };
