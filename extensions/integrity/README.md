# LaTeXic Integrity

Compares the numbers of your paper with each other, and shows places that do not fit. It works by rules on this computer, without AI, an account or the internet, and it never changes your document.

It does not know whether your numbers are right, and it does not judge your research. When it finds nothing, that does not mean that there is nothing.

## How to use it

Turn it on and open its window. It reads the document while you write. Each finding says what does not fit, the numbers it used, and every place, which you can click.

| | |
| --- | --- |
| **Error** | The numbers contradict each other, such as a total that is not the sum of its parts |
| **Warning** | Most likely a mistake, but there can be a reason |
| **Potential inconsistency** | Two places may speak of the same thing. Only you can tell |
| **Information** | Nothing is wrong, but it could be clearer |

**Dismiss** a finding that has a reason. It comes back when its numbers change. **Save a report** gives a Markdown file for your co-authors.

## What it compares

- **Tables**: totals, means, "45 (37.5%)", and F1 from precision and recall
- **Percentages in the text**: "45 of 120 (37.5%)"
- **Parts and wholes**: training, validation and test sets, and groups of participants
- **Sample size**: the abstract and the rest of the paper
- **Statistical tests**: the p value is calculated again from t, F, χ², r and z, with the rounding of the test allowed for
- **Confidence intervals**: the order of the bounds, and the estimate between them
- **Text and tables**: what a sentence says a model reached, and the value in the table
- **Changes**: "from 81.2% to 89.3%, by 8.1 points"
- **Between sections**: the same result in the abstract, the results and the conclusion
- **Notation**: abbreviations with two meanings, names written in two ways, and decimals in a column

Each can be switched off under **Rules and names**. There you also add measures, datasets and names that it does not know.

It follows `\input` and `\include`, your own commands for numbers (`\newcommand{\acc}{91.4}`), `siunitx`, and the numbers of LaTeXic Results.

## What it does not read

- Numbers in pictures, plots and PDF files
- Sentences with a citation, because the number may be from another paper
- A table inside a table, and text that is not in English

## Write so that it can compare

- `$t(28) = 2.10$, $p = .045$`: the test, its degrees of freedom and p in one sentence
- "RetinaLite reaches an accuracy of 91.4% on EyeSet-2": the name as it is in the table, the measure and the dataset
- "(ours)" behind your model in the table lets it find "our method" in the text
