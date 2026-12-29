# LaTeXic Results

Keeps the numbers of your experiments in one place, and puts them into the text and into tables. When an experiment is run again, you see which numbers in the paper are out of date.

## How to use it

1. Save your results as `results.json`, or as CSV files in a folder called `results`. Press **Make an example** to see one.
2. Press **Set up in this document**. It adds `\usepackage{latexic-results}`.
3. Write `\result{experiment_01.accuracy}` in the text, or press **Insert** beside a number.
4. After the results have changed, press **Update numbers** and compile.

Nothing in your document or in the package changes until you press a button. LaTeXic Results never runs your programs.

## results.json

    {
      "format": { "default": "digits=2", "accuracy": "percent, digits=1" },
      "experiments": {
        "experiment_01": {
          "title": "Baseline",
          "meta": { "dataset": "MNIST", "split": "test", "seed": 1 },
          "metrics": {
            "accuracy": 0.871,
            "loss": { "value": 0.412, "std": 0.013 },
            "time": { "value": 12.5, "unit": "ms" }
          }
        }
      }
    }

The short form `{ "experiment_01": { "accuracy": 0.871 } }` works too. Metrics inside others are named with dots: `\result{experiment_01.test.f1}`.

## CSV

Either one experiment in each row, with its name in the first column:

    experiment,accuracy,loss
    baseline,0.871,0.412

or one number in each row, with the columns `experiment`, `metric` and `value` (and `std` and `unit`). Columns called dataset, split, seed, commit, date, updated or note are shown as details.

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
