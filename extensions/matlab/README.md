# MATLAB integration

Runs the `.m` files of your project and brings results into the document.

## What you need

[MATLAB](https://www.mathworks.com) or the free [GNU Octave](https://octave.org) on your computer, and its program in the `PATH`. To check, type `matlab -help` or `octave --version` in the terminal of LaTeXic.

## How to use it

- **Run** starts a file in the terminal of LaTeXic, where you see what it prints.
- To use a plot in the paper, save it at the end of the script. The line for that is in the panel. The new file shows up in the project, and you can insert it as a figure.
- **Matrix to LaTeX** takes `[1 2; 3 4]`, or rows copied from the command window, also with a factor such as `1.0e+03 *`. Matrices need the package `amsmath`.

## What is sent

Nothing.
