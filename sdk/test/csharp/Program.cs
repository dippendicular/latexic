using System.Text;
using System.Text.Json;
using Latexic;

var d = args[0];
var b = Encoding.UTF8;
async Task<object?> Code(Func<Task> fn) { try { await fn(); return null; } catch (LatexicException e) { return (object?)e.Code ?? e.Status; } }
var tex = await Client.StartAsync(dataDir: Environment.GetEnvironmentVariable("LATEXIC_CLI_DATA"));
var o = new Dictionary<string, object?> { ["health"] = await tex.HealthAsync(), ["version"] = char.IsDigit(tex.Version![0]) };
var good = await tex.CompileAsync(new Dictionary<string, byte[]> { ["main.tex"] = File.ReadAllBytes($"{d}/good.tex"), ["img/dot.png"] = File.ReadAllBytes($"{d}/dot.png") }, new() { Log = true, SyncTeX = true });
o["pdf"] = good.Ok && b.GetString(good.Pdf!, 0, 5) == "%PDF-";
o["unicode"] = o["picture"] = good.Ok;
o["log"] = good.Log!.Length > 100;
o["synctex"] = good.SyncTeX!.Length > 20;
var bad = await tex.CompileTextAsync(File.ReadAllText($"{d}/bad.tex"));
(o["badOk"], o["badFile"], o["badLine"], o["badPdf"]) = (bad.Ok, bad.Problems[0].File, bad.Problems[0].Line, bad.Pdf is not null);
o["folder"] = (await tex.CompilePathAsync($"{d}/folder")).Main;
o["file"] = (await tex.CompilePathAsync($"{d}/two/other.tex")).Main;
o["zip"] = (await tex.CompilePathAsync($"{d}/project.zip")).Main;
var cite = await tex.CitationsAsync(new Dictionary<string, byte[]> { ["a.tex"] = b.GetBytes(@"\cite{x,nobody}"), ["r.bib"] = b.GetBytes("@misc{x, title={T}}\n@misc{z, title={U}}") });
o["missing"] = cite.Citations.Where(c => c.Missing).Select(c => c.Key);
o["unused"] = cite.Unused;
o["headings"] = (await tex.OutlineAsync(new Dictionary<string, byte[]> { ["main.tex"] = b.GetBytes(@"\documentclass{article}\begin{document}\section{One}\subsection{Two}\end{document}") }))["main.tex"].Select(h => h.Title);
o["tectonic"] = (await tex.EnginesAsync()).Any(e => e is { Id: "tectonic", Available: true });
o["templates"] = (await tex.TemplatesAsync()).Count > 5;
o["letter"] = (await tex.TemplateAsync("letter")).Files!.ContainsKey("main.tex");
o["noTemplate"] = await Code(() => tex.TemplateAsync("no such"));
o["noEngine"] = await Code(() => tex.CompileTextAsync("x", new() { Engine = "word" }));
var address = tex;
await tex.DisposeAsync();
try { await address.HealthAsync(); o["closed"] = false; } catch (ObjectDisposedException) { o["closed"] = true; }
Console.WriteLine(JsonSerializer.Serialize(o));
