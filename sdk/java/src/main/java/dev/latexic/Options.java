package dev.latexic;

/** Options for a compile: {@code Options.DEFAULT.engine("typst").log()}. */
public record Options(String engine, String main, String project, boolean withLog, boolean withSynctex) {
    public static final Options DEFAULT = new Options(null, null, null, false, false);

    /** "tectonic" (default), "pdflatex", "xelatex", "lualatex" or "typst", when the engine offers it. */
    public Options engine(String id) { return new Options(id, main, project, withLog, withSynctex); }

    /** The main document. Found by itself when left out. */
    public Options main(String path) { return new Options(engine, path, project, withLog, withSynctex); }

    /** A name for the project: compiling it again is then faster, and replaces a compile that is still running. */
    public Options project(String name) { return new Options(engine, main, name, withLog, withSynctex); }

    public Options log() { return new Options(engine, main, project, true, withSynctex); }

    public Options synctex() { return new Options(engine, main, project, withLog, true); }
}
