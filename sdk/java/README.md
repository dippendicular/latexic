# LaTeXic for Java and Kotlin

Turns LaTeX and Typst into PDF. The engine is part of the package, and there is no TeX to install.

## Install

Java 17 or later, no other libraries. Node.js 22 or later runs the engine.

It is not on Maven Central yet. Put it in your local Maven repository:

```sh
git clone --depth 1 https://github.com/dippendicular/latexic
mvn -f latexic/sdk/java/pom.xml install
```

```xml
<dependency><groupId>dev.latexic</groupId><artifactId>latexic</artifactId><version>0.1.0</version></dependency>
```

## Use

```java
import dev.latexic.Latexic;
import java.nio.file.Path;

try (Latexic tex = Latexic.start()) {
    var result = tex.compileText("\\documentclass{article}\\begin{document}Hello\\end{document}");
    result.problems().forEach(System.err::println);
    if (result.pdf() != null) result.save(Path.of("hello.pdf"));
}
```

What else it can do:

```java
tex.compile(Map.of("main.tex", source, "img/logo.png", data), Options.DEFAULT.project("invoice"));
tex.compilePath(Path.of("paper"));   // a folder, a .zip, or paper/main.tex
tex.citations(Map.of("main.tex", source, "refs.bib", bib), false);
tex.outline(Map.of("main.tex", source));
tex.engines(); tex.templates(); tex.template("letter");
```

Use the client's `connect` operation to connect to an existing engine. Provide the service address and its authentication key; project files sent to that service leave the local device.

## Good to know

- **One client, many compiles.** Starting takes about a second. Start once and close at the end, not for each document.
- **Two kinds of mistakes.** A mistake in the document is in `problems`, with its file and line, and nothing is thrown. `LatexicException` means that the request itself could not be done.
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
