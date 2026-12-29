import dev.latexic.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.stream.Collectors;

public class Conformance {
    interface Work { void run() throws Exception; }
    static Object code(Work w) throws Exception { try { w.run(); return null; } catch (LatexicException e) { return e.code() != null ? "\"" + e.code() + "\"" : e.status(); } }
    static byte[] b(String s) { return s.getBytes(StandardCharsets.UTF_8); }
    static String q(String s) { return "\"" + s + "\""; }
    static String list(Collection<?> l) { return l.stream().map(x -> q(x.toString())).collect(Collectors.joining(",", "[", "]")); }

    public static void main(String[] args) throws Exception {
        Path d = Path.of(args[0]);
        String data = System.getenv("LATEXIC_CLI_DATA");
        Map<String, Object> out = new LinkedHashMap<>();
        Latexic tex = Latexic.start(null, data == null ? null : Path.of(data));
        out.put("health", tex.health());
        out.put("version", Character.isDigit(tex.version().charAt(0)));
        Result good = tex.compile(Map.of("main.tex", Files.readAllBytes(d.resolve("good.tex")), "img/dot.png", Files.readAllBytes(d.resolve("dot.png"))), Options.DEFAULT.log().synctex());
        out.put("pdf", good.ok() && new String(good.pdf(), 0, 5, StandardCharsets.US_ASCII).equals("%PDF-"));
        out.put("unicode", good.ok());
        out.put("picture", good.ok());
        out.put("log", good.log().length() > 100);
        out.put("synctex", good.synctex().length > 20);
        Result bad = tex.compileText(Files.readString(d.resolve("bad.tex")));
        out.put("badOk", bad.ok());
        out.put("badFile", q(bad.problems().get(0).file()));
        out.put("badLine", bad.problems().get(0).line());
        out.put("badPdf", bad.pdf() != null);
        out.put("folder", q(tex.compilePath(d.resolve("folder")).main()));
        out.put("file", q(tex.compilePath(d.resolve("two/other.tex")).main()));
        out.put("zip", q(tex.compilePath(d.resolve("project.zip")).main()));
        Map<String, Object> cite = tex.citations(Map.of("a.tex", b("\\cite{x,nobody}"), "r.bib", b("@misc{x, title={T}}\n@misc{z, title={U}}")), false);
        out.put("missing", list(((List<?>) cite.get("citations")).stream().map(c -> (Map<?, ?>) c).filter(c -> (Boolean) c.get("missing")).map(c -> c.get("key")).toList()));
        out.put("unused", list((List<?>) cite.get("unused")));
        out.put("headings", list(tex.outline(Map.of("main.tex", b("\\documentclass{article}\\begin{document}\\section{One}\\subsection{Two}\\end{document}"))).get("main.tex").stream().map(h -> h.get("title")).toList()));
        out.put("tectonic", tex.engines().stream().anyMatch(e -> e.get("id").equals("tectonic") && (Boolean) e.get("available")));
        out.put("templates", tex.templates().size() > 5);
        out.put("letter", ((Map<?, ?>) tex.template("letter").get("files")).containsKey("main.tex"));
        out.put("noTemplate", code(() -> tex.template("no such")));
        out.put("noEngine", code(() -> tex.compileText("x", Options.DEFAULT.engine("word"))));
        tex.close();
        out.put("closed", Integer.valueOf(0).equals(code(tex::health)));
        System.out.println(out.entrySet().stream().map(e -> q(e.getKey()) + ":" + e.getValue()).collect(Collectors.joining(",", "{", "}")));
    }
}
