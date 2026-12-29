# Jupyter Notebook

Takes what the notebooks of your project show into the paper.

LaTeXic can open, write and run `.ipynb` files by itself. This extension adds the step after that: from a result to the document.

## How to use it

1. Choose a notebook. Its code cells are listed with their results.
2. **Add as a figure** saves the picture in the project and inserts a figure. Pictures as SVG stay sharp: in matplotlib use `%config InlineBackend.figure_formats = ['svg']`.
3. **Insert the table** turns a pandas table into LaTeX. Columns with numbers are set to the right.
4. **Insert the code** adds the code as it is.

Results are those that are saved in the notebook. After you run it again, press **Read again**.

## What is sent

Nothing.
