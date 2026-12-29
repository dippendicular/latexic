package dev.latexic;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.FileVisitResult;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.nio.file.SimpleFileVisitor;
import java.nio.file.StandardCopyOption;
import java.nio.file.attribute.BasicFileAttributes;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.Arrays;
import java.util.Base64;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Compiles LaTeX and Typst to PDF. Java 17 or later, no dependencies. May be used from several threads.
 *
 * <pre>{@code
 * try (Latexic tex = Latexic.start()) {
 *     tex.compileText("\\documentclass{article}\\begin{document}Hello\\end{document}").save(Path.of("hello.pdf"));
 * }
 * }</pre>
 */
public final class Latexic implements AutoCloseable {
    private static final Pattern SKIP = Pattern.compile("node_modules|__pycache__|\\..*", Pattern.CASE_INSENSITIVE | Pattern.DOTALL);
    private static final long MAX_FOLDER = 300_000_000;

    private final String url;
    private final String key;
    private final HttpClient http;
    private Duration timeout = Duration.ofMinutes(20);
    private Process process;
    private String version;

    private Latexic(String url, String key) {
        this.url = url.replaceAll("/+$", "");
        this.key = key;
        HttpClient.Builder b = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofSeconds(30));
        // A proxy cannot reach this computer.
        if (this.url.matches("https?://(localhost|127\\.0\\.0\\.1|\\[::1])([:/].*)?")) b.proxy(HttpClient.Builder.NO_PROXY);
        http = b.build();
    }

    /** Uses an engine that is already running, on this computer or another. Documents are sent to that address. The key can be null. */
    public static Latexic connect(String url, String key) { return new Latexic(url, key); }

    /** Starts the engine on this computer. It stops with {@link #close}, or when this program ends. */
    public static Latexic start() { return start(null, null); }

    /** As {@link #start()}, with the Node.js program and the folder for packages and results. Both can be null. */
    public static Latexic start(Path node, Path dataDir) {
        String given = System.getenv("LATEXIC_NODE");
        String program = node != null ? node.toString() : given != null && !given.isEmpty() ? given : "node";
        byte[] random = new byte[24];
        new SecureRandom().nextBytes(random);
        String key = HexFormat.of().formatHex(random);
        try {
            ProcessBuilder b = new ProcessBuilder(program, engineFile().toString(), "serve", "--attached").redirectError(ProcessBuilder.Redirect.INHERIT);
            b.environment().put("LATEXIC_API_KEY", key);
            if (dataDir != null) b.environment().put("LATEXIC_CLI_DATA", dataDir.toString());
            Process p;
            try { p = b.start(); } catch (IOException e) { throw new LatexicException("Node.js 22 or later is needed to run the engine: " + e.getMessage(), 0, null, e); }
            String line = new BufferedReader(new InputStreamReader(p.getInputStream(), StandardCharsets.UTF_8)).readLine();
            if (line == null) throw new LatexicException("The engine stopped at once. Node.js 22 or later is needed.", 0, null, null);
            Map<String, Object> about = map(Json.read(line));
            Latexic t = new Latexic((String) about.get("url"), key);
            t.version = (String) about.get("version");
            t.process = p;
            return t;
        } catch (IOException e) { throw new LatexicException("The engine could not be started: " + e.getMessage(), 0, null, e); }
    }

    /** The engine as a file in the user's cache, because Node cannot read it inside a jar. */
    private static Path engineFile() throws IOException {
        byte[] code;
        try (InputStream in = Latexic.class.getResourceAsStream("engine.mjs")) {
            if (in == null) throw new IOException("engine.mjs is missing from the jar");
            code = in.readAllBytes();
        }
        String local = System.getenv("LOCALAPPDATA");
        Path dir = (local != null ? Path.of(local) : Path.of(System.getProperty("user.home"), ".cache")).resolve("latexic-engine").resolve("sdk");
        String sum;
        try { sum = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(code), 0, 8); } catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
        Path file = dir.resolve("engine-" + sum + ".mjs");
        if (Files.exists(file) && Arrays.equals(Files.readAllBytes(file), code)) return file;
        Files.createDirectories(dir);
        Path temp = Files.createTempFile(dir, "engine-", ".new");
        try {
            Files.write(temp, code);
            Files.move(temp, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        } finally { Files.deleteIfExists(temp); }
        return file;
    }

    /** The longest time to wait for an answer. 20 minutes when it is not set. */
    public Latexic timeout(Duration t) { timeout = t; return this; }

    /** The version of an engine that {@link #start()} started, or null. */
    public String version() { return version; }

    /** Makes a PDF from paths and their content. Mistakes in the document are in {@code problems}; they do not throw. */
    public Result compile(Map<String, byte[]> files, Options options) { return make(project(files, options.main()), "application/json", options); }

    public Result compile(Map<String, byte[]> files) { return compile(files, Options.DEFAULT); }

    /** Makes a PDF from one document. */
    public Result compileText(String source, Options options) {
        Options use = options.main() == null ? options.main("main.tex") : options;
        return compile(Map.of(use.main(), source.getBytes(StandardCharsets.UTF_8)), use);
    }

    public Result compileText(String source) { return compileText(source, Options.DEFAULT); }

    /** Makes a PDF from a folder, a .zip, or a .tex or .typ file with everything in its folder. */
    public Result compilePath(Path path, Options options) throws IOException {
        if (Files.isDirectory(path)) return compile(readFolder(path), options);
        if (!Files.isRegularFile(path)) throw new NoSuchFileException(path.toString());
        String name = path.getFileName().toString();
        if (name.toLowerCase().endsWith(".zip")) return make(Files.readAllBytes(path), "application/zip", options);
        return compile(readFolder(path.toAbsolutePath().getParent()), options.main() == null ? options.main(name) : options);
    }

    public Result compilePath(Path path) throws IOException { return compilePath(path, Options.DEFAULT); }

    /** Checks citations against the .bib files: ok, citations, bibErrors and unused. With {@code online}, also in Crossref and DataCite. */
    public Map<String, Object> citations(Map<String, byte[]> files, boolean online) { return ask("POST", "citations" + (online ? "?online" : ""), project(files, null), "application/json"); }

    /** The headings of each .tex file: level, title, line and kind. */
    @SuppressWarnings("unchecked")
    public Map<String, List<Map<String, Object>>> outline(Map<String, byte[]> files) { return (Map<String, List<Map<String, Object>>>) ask("POST", "outline", project(files, null), "application/json").get("files"); }

    @SuppressWarnings("unchecked")
    public List<Map<String, Object>> engines() { return (List<Map<String, Object>>) ask("GET", "engines", null, null).get("engines"); }

    @SuppressWarnings("unchecked")
    public List<Map<String, Object>> templates() { return (List<Map<String, Object>>) ask("GET", "templates", null, null).get("templates"); }

    /** One template, with its {@code files}. */
    public Map<String, Object> template(String id) { return ask("GET", "templates/" + encode(id), null, null); }

    public boolean health() { return Boolean.TRUE.equals(ask("GET", "health", null, null).get("ok")); }

    /** Stops the engine, if {@code start} started it. */
    @Override public void close() {
        if (process == null) return;
        try { process.getOutputStream().close(); } catch (IOException e) { /* it is gone already */ }
        try { process.waitFor(); } catch (InterruptedException e) { process.destroy(); Thread.currentThread().interrupt(); }
        process = null;
    }

    private static String encode(String s) { return URLEncoder.encode(s, StandardCharsets.UTF_8).replace("+", "%20"); }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> map(Object o) { return (Map<String, Object>) o; }

    private static byte[] project(Map<String, byte[]> files, String main) {
        StringBuilder b = new StringBuilder("{");
        if (main != null) b.append("\"main\":").append(Json.quote(main)).append(',');
        b.append("\"files\":{");
        String comma = "";
        for (Map.Entry<String, byte[]> f : files.entrySet()) {
            b.append(comma).append(Json.quote(f.getKey())).append(":{\"base64\":\"").append(Base64.getEncoder().encodeToString(f.getValue())).append("\"}");
            comma = ",";
        }
        return b.append("}}").toString().getBytes(StandardCharsets.UTF_8);
    }

    private Result make(byte[] body, String type, Options o) {
        StringBuilder q = new StringBuilder("compile?");
        if (o.engine() != null) q.append("engine=").append(encode(o.engine())).append('&');
        if (o.main() != null) q.append("main=").append(encode(o.main())).append('&');
        if (o.project() != null) q.append("project=").append(encode(o.project())).append('&');
        if (o.withLog()) q.append("log=1&");
        if (o.withSynctex()) q.append("synctex=1");
        Map<String, Object> r = ask("POST", q.toString(), body, type);
        List<Problem> problems = ((List<?>) r.get("problems")).stream().map(Latexic::map)
            .map(p -> new Problem((String) p.get("severity"), (String) p.get("file"), p.get("line") == null ? null : ((Double) p.get("line")).intValue(), (String) p.get("message"))).toList();
        return new Result((Boolean) r.get("ok"), bytes(r.get("pdf")), problems, (String) r.get("main"), (String) r.get("engine"), (Double) r.get("seconds"), ((Double) r.get("passes")).intValue(), (String) r.get("log"), bytes(r.get("synctex")));
    }

    private static byte[] bytes(Object base64) { return base64 == null ? null : Base64.getDecoder().decode((String) base64); }

    private Map<String, Object> ask(String method, String path, byte[] body, String type) {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(url + "/v1/" + path)).timeout(timeout).method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofByteArray(body));
        if (type != null) b.header("Content-Type", type);
        if (key != null) b.header("Authorization", "Bearer " + key);
        HttpResponse<String> r;
        try { r = http.send(b.build(), HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8)); } catch (IOException e) {
            throw new LatexicException("The engine at " + url + " does not answer: " + e, 0, null, e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new LatexicException("The wait for the engine was interrupted.", 0, null, e);
        }
        Map<String, Object> data;
        try { data = map(Json.read(r.body())); } catch (RuntimeException e) { throw new LatexicException("The engine gave an unexpected answer (status " + r.statusCode() + ").", r.statusCode(), null, e); }
        if (r.statusCode() != 200) throw new LatexicException(String.valueOf(data.getOrDefault("error", "Status " + r.statusCode())), r.statusCode(), (String) data.get("code"), null);
        return data;
    }

    private static Map<String, byte[]> readFolder(Path dir) throws IOException {
        Map<String, byte[]> files = new LinkedHashMap<>();
        long[] total = {0};
        Files.walkFileTree(dir, new SimpleFileVisitor<>() {
            @Override public FileVisitResult preVisitDirectory(Path d, BasicFileAttributes a) { return !d.equals(dir) && SKIP.matcher(d.getFileName().toString()).matches() ? FileVisitResult.SKIP_SUBTREE : FileVisitResult.CONTINUE; }

            @Override public FileVisitResult visitFile(Path f, BasicFileAttributes a) throws IOException {
                if (!a.isRegularFile() || SKIP.matcher(f.getFileName().toString()).matches()) return FileVisitResult.CONTINUE;
                total[0] += a.size();
                if (total[0] > MAX_FOLDER) throw new LatexicException(dir + " holds more than 300 MB. Put the document in a folder of its own.", 0, null, null);
                files.put(dir.relativize(f).toString().replace('\\', '/'), Files.readAllBytes(f));
                return FileVisitResult.CONTINUE;
            }
        });
        return files;
    }
}
