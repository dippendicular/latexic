# LaTeXic for C# and .NET

Turns LaTeX and Typst into PDF. The engine is part of the package, and there is no TeX to install.

## Install

.NET 8 or later, no other packages. Node.js 22 or later runs the engine.

It is not on NuGet yet. Clone the repository and add the project:

```sh
git clone --depth 1 https://github.com/dippendicular/latexic
dotnet add reference latexic/sdk/csharp/Latexic.csproj
```

## Use

```csharp
using Latexic;

await using var tex = await Client.StartAsync();
var result = await tex.CompileTextAsync(@"\documentclass{article}\begin{document}Hello\end{document}");
foreach (var p in result.Problems) Console.Error.WriteLine(p);
if (result.Pdf is not null) await result.SaveAsync("hello.pdf");
```

What else it can do:

```csharp
await tex.CompileAsync(new Dictionary<string, byte[]> { ["main.tex"] = source, ["img/logo.png"] = data }, new() { Project = "invoice" });
await tex.CompilePathAsync("paper");   // a folder, a .zip, or paper/main.tex
await tex.CitationsAsync(files);
await tex.OutlineAsync(files);
await tex.EnginesAsync(); await tex.TemplatesAsync(); await tex.TemplateAsync("letter");
```

Use the client's `connect` operation to connect to an existing engine. Provide the service address and its authentication key; project files sent to that service leave the local device.

## Good to know

- **One client, many compiles.** Starting takes about a second. Start once and close at the end, not for each document.
- **Two kinds of mistakes.** A mistake in the document is in `problems`, with its file and line, and nothing is thrown. `LatexicException` means that the request itself could not be done.
- **`ok` or `pdf`.** `ok` means a PDF without errors. There can be a PDF in spite of errors, so look at `ok` before you hand it on.
- **Name a project** that is compiled again and again (`project`). Later compiles are faster, and a new one replaces one that is still running. Then the older call fails with status 409.
- **The first compile is slow.** It downloads Tectonic, and LaTeX packages when a document first uses them. They are kept for the next time. Do not set a short time limit, and compile once while you build a container.
- **Several engines.** `tectonic` is the default and needs no TeX installation. `typst` is used for `.typ` files. `pdflatex`, `xelatex` and `lualatex` are only for a service that offers them with `--engines`.
- **Folders are read whole.** `CompilePathAsync` takes everything in the folder, except hidden folders and `node_modules`. With `connect`, that is sent to the address you gave.
- **Documents of people you do not trust** need a container: TeX can read files that the user of the engine can read.

## Settings

| Variable | What it does |
| --- | --- |
| `LATEXIC_NODE` | The Node.js program that runs the engine |
| `LATEXIC_CLI_DATA` | Where downloaded programs, LaTeX packages and results are kept |

## Licence

AGPL-3.0-only, because the engine is inside. See [LICENSE](LICENSE). The documents and PDFs that you make are yours.
