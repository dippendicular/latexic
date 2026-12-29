package dev.latexic;

/** The engine could not do what it was asked. */
public final class LatexicException extends RuntimeException {
    private static final long serialVersionUID = 1L;
    private final int status;
    private final String code;

    LatexicException(String message, int status, String code, Throwable cause) {
        super(message, cause);
        this.status = status;
        this.code = code;
    }

    /** The HTTP status, 0 when there was no answer. */
    public int status() { return status; }

    /** Such as UNKNOWN_ENGINE, or null. */
    public String code() { return code; }
}
