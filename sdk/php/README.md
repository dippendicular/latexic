# LaTeXic for PHP

Turns LaTeX and Typst into PDF. The engine is part of the package, and there is no TeX to install.

## Install

PHP 8.1 or later, no extensions beyond the usual ones. Node.js 22 or later runs the engine. `proc_open` must be allowed.

From GitHub, in `composer.json`:

```json
{
  "repositories": [{ "type": "vcs", "url": "https://github.com/dippendicular/latexic" }],
  "require": { "latexic/latexic": "dev-master" }
}
```

## Use

```php
<?php
require 'vendor/autoload.php';

$tex = Latexic\Client::start();
$result = $tex->compileText('\documentclass{article}\begin{document}Hello\end{document}');
foreach ($result->problems as $p) {
    fwrite(STDERR, "{$p['file']}:{$p['line']}: {$p['message']}\n");
}
if ($result->pdf !== null) {
    $result->save('hello.pdf');
}
$tex->close();
```

What else it can do:

```php
$tex->compile(['main.tex' => $source, 'img/logo.png' => $bytes], project: 'invoice');
$tex->compilePath('paper');   // a folder, a .zip, or paper/main.tex
$tex->citations(['main.tex' => $source, 'refs.bib' => $bib]);
$tex->outline(['main.tex' => $source]);
$tex->engines(); $tex->templates(); $tex->template('letter');
```

Use the client's `connect` operation to connect to an existing engine. Provide the service address and its authentication key; project files sent to that service leave the local device.

## Good to know

- **One client, many compiles.** Starting takes about a second. Start once and close at the end, not for each document.
- **Two kinds of mistakes.** A mistake in the document is in `problems`, with its file and line, and nothing is thrown. `Latexic\LatexicException` means that the request itself could not be done.
- **`ok` or `pdf`.** `ok` means a PDF without errors. There can be a PDF in spite of errors, so look at `ok` before you hand it on.
- **Name a project** that is compiled again and again (`project`). Later compiles are faster, and a new one replaces one that is still running. Then the older call fails with status 409.
- **The first compile is slow.** It downloads Tectonic, and LaTeX packages when a document first uses them. They are kept for the next time. Do not set a short time limit, and compile once while you build a container.
- **Several engines.** `tectonic` is the default and needs no TeX installation. `typst` is used for `.typ` files. `pdflatex`, `xelatex` and `lualatex` are only for a service that offers them with `--engines`.
- **Folders are read whole.** `compilePath` takes everything in the folder, except hidden folders and `node_modules`. With `connect`, that is sent to the address you gave.
- **Documents of people you do not trust** need a container: TeX can read files that the user of the engine can read.

## Settings

| Variable | What it does |
| --- | --- |
| `LATEXIC_NODE` | The Node.js program that runs the engine |
| `LATEXIC_CLI_DATA` | Where downloaded programs, LaTeX packages and results are kept |

## Licence

AGPL-3.0-only, because the engine is inside. See [LICENSE](LICENSE). The documents and PDFs that you make are yours.
