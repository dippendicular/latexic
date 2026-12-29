package dev.latexic;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

/**
 * What a compile gives. {@code ok} means that there is a PDF and there are no errors. A PDF can exist in spite of errors.
 * {@code pdf}, {@code log} and {@code synctex} can be null.
 */
public record Result(boolean ok, byte[] pdf, List<Problem> problems, String main, String engine, double seconds, int passes, String log, byte[] synctex) {
    /** Writes the PDF. Throws with the first error when there is none. */
    public Path save(Path path) throws IOException {
        if (pdf == null) throw new LatexicException("There is no PDF. " + problems.stream().filter(Problem::isError).findFirst().map(Problem::toString).orElse(""), 0, null, null);
        return Files.write(path, pdf);
    }
}
