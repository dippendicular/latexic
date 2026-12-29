package dev.latexic;

/** Something wrong in the document. {@code file} and {@code line} are null when TeX does not say where. */
public record Problem(String severity, String file, Integer line, String message) {
    public boolean isError() { return "error".equals(severity); }

    @Override public String toString() { return (file == null ? "" : file + ":" + line + ": ") + severity + ": " + message; }
}
