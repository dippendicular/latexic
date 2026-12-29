# LaTeXic Results

Keeps the numbers of your experiments in one place, and puts them into the text and into tables. When an experiment is run again, you see which numbers in the paper are out of date.

## How to use it

1. Save your results as `results.json`, or as CSV files in a folder called `results`.
2. Press **Set up in this document**. It adds `\usepackage{latexic-results}`.
3. Write `\result{experiment_01.accuracy}` in the text, or press **Insert** beside a number.
4. After the results have changed, press **Update numbers** and compile.

Nothing in your document or in the package changes until you press a button. LaTeXic Results never runs your programs.

## results.json

The file can define `format` settings and an `experiments` object. Each experiment can contain a title, metadata, and metrics. A metric may be a number or an object with a value, standard deviation, and unit.

The file also accepts a direct mapping of experiment names to metrics. Use dot-separated names to refer to nested metrics.

## CSV

CSV files can contain one experiment per row, with its name in the first column, or one measurement per row with `experiment`, `metric`, and `value` columns. Optional `std` and `unit` columns describe uncertainty and units. Dataset, split, seed, commit, date, updated, and note columns are treated as metadata.

## Formats

In `results.json`, or for one number: `\result[digits=3]{experiment_01.loss}`.

| Format | What it does |
| --- | --- |
| `digits=2` | Digits after the point. Halves are rounded up |
| `percent` | Times 100. With `unit`, the % sign is written too |
| `std` | Adds ± and the deviation |
| `unit` | Adds the unit |
| `group` | 12,500 instead of 12500 |
| `sign` | A + before numbers above zero |
| `factor=3` | Times 1000 |
| `raw` | As it is in the file, without rounding |

What is written with the number counts most, then the format of that value, of its metric, and `default`.

## Tables

**New table** makes a table from the experiments and metrics that you choose, with the best value in bold if you want. A comment above it says how it was made, so **Update numbers** can make it again. Changes that you make inside such a table are lost then; remove the two comments to keep them.

## For others

`latexic-results.sty` is an ordinary LaTeX package with the values in it, so the project compiles without LaTeXic. **For a publisher** makes a copy with the numbers themselves in the text. Your project stays as it is.

## Good to know

- `\result` works in text, formulas, captions and tables, but not in the `S` columns of siunitx.
- "Out of date" means that a number differs from the results file. Whether the file belongs to your latest run is something only you know.

## What is sent

Nothing.
