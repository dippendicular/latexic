using System.Diagnostics;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace Latexic;

/// <summary>The engine could not do what it was asked. Status is the HTTP status, 0 when there was no answer.</summary>
public sealed class LatexicException(string message, int status = 0, string? code = null, Exception? inner = null) : Exception(message, inner)
{
    public int Status { get; } = status;
    /// <summary>Such as UNKNOWN_ENGINE.</summary>
    public string? Code { get; } = code;
}

/// <summary>Something wrong in the document. File and Line are null when TeX does not say where.</summary>
public sealed record Problem(string Severity, string? File, int? Line, string Message)
{
    public override string ToString() => File is null ? $"{Severity}: {Message}" : $"{File}:{Line}: {Severity}: {Message}";
}

/// <summary>What a compile gives. Ok means that there is a PDF and there are no errors. A PDF can exist in spite of errors.</summary>
public sealed record Result(bool Ok, byte[]? Pdf, IReadOnlyList<Problem> Problems, string Main, string Engine, double Seconds, int Passes, string? Log = null, [property: JsonPropertyName("synctex")] byte[]? SyncTeX = null)
{
    /// <summary>Writes the PDF. Throws with the first error when there is none.</summary>
    public Task SaveAsync(string path, CancellationToken cancel = default) =>
        System.IO.File.WriteAllBytesAsync(path, Pdf ?? throw new LatexicException($"There is no PDF. {Problems.FirstOrDefault(p => p.Severity == "error")}"), cancel);
}

/// <summary>Options for a compile. All can be left out.</summary>
public sealed record CompileOptions
{
    /// <summary>"tectonic" (default), "pdflatex", "xelatex", "lualatex" or "typst", when the engine offers it.</summary>
    public string? Engine { get; init; }
    /// <summary>The main document. Found by itself when left out.</summary>
    public string? Main { get; init; }
    /// <summary>A name for the project: compiling it again is then faster, and replaces a compile that is still running.</summary>
    public string? Project { get; init; }
    public bool Log { get; init; }
    public bool SyncTeX { get; init; }
}

public sealed record Place(string File, int Line);
public sealed record Note(string Level, string Text);
public sealed record Citation(string Key, IReadOnlyList<Place> Places, bool Missing, IReadOnlyList<Note> Notes, string? SuggestedDoi);
public sealed record BibError(string File, int Line, string Message);
public sealed record CitationReport(bool Ok, IReadOnlyList<Citation> Citations, IReadOnlyList<BibError> BibErrors, IReadOnlyList<string> Unused);
public sealed record Heading(int Level, string Title, int Line, string Kind);
public sealed record EngineInfo(string Id, string Name, string Language, bool Available, string? Version, string? Distribution, bool Default);
/// <summary>Files is only there in the answer of TemplateAsync.</summary>
public sealed record Template(string Id, string Name, string About, string Category, IReadOnlyDictionary<string, string>? Files);

/// <summary>Compiles LaTeX and Typst to PDF. May be used from several threads.</summary>
public sealed partial class Client : IAsyncDisposable
{
    private const long MaxFolder = 300_000_000;
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private readonly HttpClient _http;
    private readonly string _url;
    private Process? _process;

    [GeneratedRegex(@"^(node_modules|__pycache__|\..*)$", RegexOptions.IgnoreCase)]
    private static partial Regex Skip();

    private Client(string url, string? key, TimeSpan? timeout)
    {
        _url = url.TrimEnd('/');
        // A proxy cannot reach this computer, and the document stays with the address that was given.
        _http = new HttpClient(new SocketsHttpHandler { UseProxy = !new Uri(url).IsLoopback, AllowAutoRedirect = false }) { Timeout = timeout ?? TimeSpan.FromMinutes(20) };
        if (key is not null) _http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", key);
    }

    /// <summary>The version of an engine that StartAsync started.</summary>
    public string? Version { get; private set; }

    /// <summary>Uses an engine that is already running, on this computer or another. Documents are sent to that address.</summary>
    public static Client Connect(string url, string? key = null, TimeSpan? timeout = null) => new(url, key, timeout);

    /// <summary>Starts the engine on this computer. It stops when the client is disposed, or when this program ends.</summary>
    public static async Task<Client> StartAsync(string? node = null, string? dataDir = null, TimeSpan? timeout = null, CancellationToken cancel = default)
    {
        var given = Environment.GetEnvironmentVariable("LATEXIC_NODE");
        var key = Convert.ToHexString(RandomNumberGenerator.GetBytes(24));
        var info = new ProcessStartInfo(node ?? (string.IsNullOrEmpty(given) ? "node" : given)) { RedirectStandardInput = true, RedirectStandardOutput = true, UseShellExecute = false, CreateNoWindow = true, StandardOutputEncoding = Encoding.UTF8 };
        foreach (var a in new[] { await EngineFileAsync(cancel), "serve", "--attached" }) info.ArgumentList.Add(a);
        info.Environment["LATEXIC_API_KEY"] = key;
        if (dataDir is not null) info.Environment["LATEXIC_CLI_DATA"] = dataDir;
        Process process;
        try { process = Process.Start(info)!; }
        catch (System.ComponentModel.Win32Exception e) { throw new LatexicException($"Node.js 22 or later is needed to run the engine: {e.Message}", inner: e); }
        var line = await process.StandardOutput.ReadLineAsync(cancel) ?? throw new LatexicException("The engine stopped at once. Node.js 22 or later is needed.");
        using var about = JsonDocument.Parse(line);
        return new Client(about.RootElement.GetProperty("url").GetString()!, key, timeout) { Version = about.RootElement.GetProperty("version").GetString(), _process = process };
    }

    /// <summary>The engine as a file in the user's cache, because Node cannot read it inside an assembly.</summary>
    private static async Task<string> EngineFileAsync(CancellationToken cancel)
    {
        using var memory = new MemoryStream();
        await using (var s = typeof(Client).Assembly.GetManifestResourceStream("engine.mjs")!) await s.CopyToAsync(memory, cancel);
        var code = memory.ToArray();
        var dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData, Environment.SpecialFolderOption.Create), "latexic-engine", "sdk");
        var file = Path.Combine(dir, $"engine-{Convert.ToHexString(SHA256.HashData(code))[..16].ToLowerInvariant()}.mjs");
        if (File.Exists(file) && (await File.ReadAllBytesAsync(file, cancel)).AsSpan().SequenceEqual(code)) return file;
        Directory.CreateDirectory(dir);
        var temp = Path.Combine(dir, $"{Path.GetRandomFileName()}.new");
        await File.WriteAllBytesAsync(temp, code, cancel);
        File.Move(temp, file, true);
        return file;
    }

    /// <summary>Makes a PDF from paths and their content. Mistakes in the document are in Problems; they do not throw.</summary>
    public Task<Result> CompileAsync(IReadOnlyDictionary<string, byte[]> files, CompileOptions? options = null, CancellationToken cancel = default) =>
        MakeAsync(Project(files, options?.Main), options, cancel);

    /// <summary>Makes a PDF from one document.</summary>
    public Task<Result> CompileTextAsync(string source, CompileOptions? options = null, CancellationToken cancel = default)
    {
        var use = options?.Main is null ? (options ?? new CompileOptions()) with { Main = "main.tex" } : options;
        return CompileAsync(new Dictionary<string, byte[]> { [use.Main!] = Encoding.UTF8.GetBytes(source) }, use, cancel);
    }

    /// <summary>Makes a PDF from a folder, a .zip, or a .tex or .typ file with everything in its folder.</summary>
    public async Task<Result> CompilePathAsync(string path, CompileOptions? options = null, CancellationToken cancel = default)
    {
        if (Directory.Exists(path)) return await CompileAsync(await ReadFolderAsync(path, cancel), options, cancel);
        if (!File.Exists(path)) throw new FileNotFoundException($"{path} does not exist.", path);
        if (Path.GetExtension(path).Equals(".zip", StringComparison.OrdinalIgnoreCase))
        {
            var zip = new ByteArrayContent(await File.ReadAllBytesAsync(path, cancel));
            zip.Headers.ContentType = new MediaTypeHeaderValue("application/zip");
            return await MakeAsync(zip, options, cancel);
        }
        var use = options ?? new CompileOptions();
        return await CompileAsync(await ReadFolderAsync(Path.GetDirectoryName(Path.GetFullPath(path))!, cancel), use.Main is null ? use with { Main = Path.GetFileName(path) } : use, cancel);
    }

    /// <summary>Checks citations against the .bib files. With online, also in Crossref and DataCite.</summary>
    public Task<CitationReport> CitationsAsync(IReadOnlyDictionary<string, byte[]> files, bool online = false, CancellationToken cancel = default) =>
        AskAsync<CitationReport>(HttpMethod.Post, "citations" + (online ? "?online" : ""), Project(files, null), cancel);

    /// <summary>The headings of each .tex file.</summary>
    public async Task<IReadOnlyDictionary<string, Heading[]>> OutlineAsync(IReadOnlyDictionary<string, byte[]> files, CancellationToken cancel = default) =>
        (await AskAsync<OutlineAnswer>(HttpMethod.Post, "outline", Project(files, null), cancel)).Files;

    public async Task<IReadOnlyList<EngineInfo>> EnginesAsync(CancellationToken cancel = default) => (await AskAsync<EnginesAnswer>(HttpMethod.Get, "engines", null, cancel)).Engines;

    public async Task<IReadOnlyList<Template>> TemplatesAsync(CancellationToken cancel = default) => (await AskAsync<TemplatesAnswer>(HttpMethod.Get, "templates", null, cancel)).Templates;

    /// <summary>One template, with its Files.</summary>
    public Task<Template> TemplateAsync(string id, CancellationToken cancel = default) => AskAsync<Template>(HttpMethod.Get, $"templates/{Uri.EscapeDataString(id)}", null, cancel);

    public async Task<bool> HealthAsync(CancellationToken cancel = default) => (await AskAsync<HealthAnswer>(HttpMethod.Get, "health", null, cancel)).Ok;

    /// <summary>Stops the engine, if StartAsync started it.</summary>
    public async ValueTask DisposeAsync()
    {
        _http.Dispose();
        if (_process is null) return;
        _process.StandardInput.Close();
        await _process.WaitForExitAsync();
        _process.Dispose();
        _process = null;
    }

    private sealed record OutlineAnswer(Dictionary<string, Heading[]> Files);
    private sealed record EnginesAnswer(EngineInfo[] Engines);
    private sealed record TemplatesAnswer(Template[] Templates);
    private sealed record HealthAnswer(bool Ok);
    private sealed record ErrorAnswer(string? Error, string? Code);

    private static HttpContent Project(IReadOnlyDictionary<string, byte[]> files, string? main)
    {
        var all = files.ToDictionary(f => f.Key, f => new { base64 = f.Value });
        var body = new ByteArrayContent(main is null ? JsonSerializer.SerializeToUtf8Bytes(new { files = all }) : JsonSerializer.SerializeToUtf8Bytes(new { main, files = all }));
        body.Headers.ContentType = new MediaTypeHeaderValue("application/json");
        return body;
    }

    private Task<Result> MakeAsync(HttpContent body, CompileOptions? o, CancellationToken cancel)
    {
        var q = new List<string>();
        void Add(string name, string? value) { if (!string.IsNullOrEmpty(value)) q.Add($"{name}={Uri.EscapeDataString(value)}"); }
        Add("engine", o?.Engine); Add("main", o?.Main); Add("project", o?.Project);
        if (o?.Log == true) q.Add("log=1");
        if (o?.SyncTeX == true) q.Add("synctex=1");
        return AskAsync<Result>(HttpMethod.Post, "compile?" + string.Join('&', q), body, cancel);
    }

    private async Task<T> AskAsync<T>(HttpMethod method, string path, HttpContent? body, CancellationToken cancel)
    {
        using var request = new HttpRequestMessage(method, $"{_url}/v1/{path}") { Content = body };
        int status;
        byte[] data;
        try
        {
            using var answer = await _http.SendAsync(request, cancel);
            status = (int)answer.StatusCode;
            data = await answer.Content.ReadAsByteArrayAsync(cancel);
        }
        catch (HttpRequestException e) { throw new LatexicException($"The engine at {_url} does not answer: {e.Message}", inner: e); }
        catch (TaskCanceledException e) when (!cancel.IsCancellationRequested) { throw new LatexicException("The engine took too long to answer.", inner: e); }
        try
        {
            if (status == 200) return JsonSerializer.Deserialize<T>(data, Json)!;
            var error = JsonSerializer.Deserialize<ErrorAnswer>(data, Json);
            throw new LatexicException(error?.Error ?? $"Status {status}", status, error?.Code);
        }
        catch (JsonException e) { throw new LatexicException($"The engine gave an unexpected answer (status {status}).", status, inner: e); }
    }

    private static async Task<Dictionary<string, byte[]>> ReadFolderAsync(string dir, CancellationToken cancel)
    {
        var files = new Dictionary<string, byte[]>();
        long total = 0;
        async Task Visit(DirectoryInfo folder, string before)
        {
            foreach (var e in folder.EnumerateFileSystemInfos())
            {
                if (Skip().IsMatch(e.Name) || e.LinkTarget is not null) continue;
                if (e is DirectoryInfo d) { await Visit(d, $"{before}{d.Name}/"); continue; }
                total += ((FileInfo)e).Length;
                if (total > MaxFolder) throw new LatexicException($"{dir} holds more than 300 MB. Put the document in a folder of its own.");
                files[before + e.Name] = await File.ReadAllBytesAsync(e.FullName, cancel);
            }
        }
        await Visit(new DirectoryInfo(dir), "");
        return files;
    }
}
