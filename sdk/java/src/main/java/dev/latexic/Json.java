package dev.latexic;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Just enough JSON to talk to the engine, because Java brings none. */
final class Json {
    private final String s;
    private int i;

    private Json(String s) { this.s = s; }

    /** Map, List, String, Double, Boolean or null. */
    static Object read(String text) {
        Json j = new Json(text);
        Object v = j.value();
        j.space();
        if (j.i < text.length()) throw j.wrong();
        return v;
    }

    static String quote(String text) {
        StringBuilder b = new StringBuilder(text.length() + 16).append('"');
        for (int k = 0; k < text.length(); k++) {
            char c = text.charAt(k);
            if (c == '"' || c == '\\') b.append('\\').append(c);
            else if (c < 0x20 || Character.isSurrogate(c)) b.append(String.format("\\u%04x", (int) c));
            else b.append(c);
        }
        return b.append('"').toString();
    }

    private IllegalArgumentException wrong() { return new IllegalArgumentException("Not valid JSON at " + i); }

    private void space() { while (i < s.length() && " \t\r\n".indexOf(s.charAt(i)) >= 0) i++; }

    private boolean next(char c) {
        space();
        if (i < s.length() && s.charAt(i) == c) { i++; return true; }
        return false;
    }

    private Object value() {
        space();
        if (i >= s.length()) throw wrong();
        switch (s.charAt(i)) {
            case '{' -> {
                i++;
                Map<String, Object> m = new LinkedHashMap<>();
                if (next('}')) return m;
                do {
                    space();
                    String k = string();
                    if (!next(':')) throw wrong();
                    m.put(k, value());
                } while (next(','));
                if (!next('}')) throw wrong();
                return m;
            }
            case '[' -> {
                i++;
                List<Object> l = new ArrayList<>();
                if (next(']')) return l;
                do l.add(value()); while (next(','));
                if (!next(']')) throw wrong();
                return l;
            }
            case '"' -> { return string(); }
            default -> {
                for (Object[] w : new Object[][] {{"true", true}, {"false", false}, {"null", null}}) if (s.startsWith((String) w[0], i)) { i += ((String) w[0]).length(); return w[1]; }
                int from = i;
                while (i < s.length() && "+-.eE0123456789".indexOf(s.charAt(i)) >= 0) i++;
                if (from == i) throw wrong();
                return Double.valueOf(s.substring(from, i));
            }
        }
    }

    private String string() {
        if (i >= s.length() || s.charAt(i++) != '"') throw wrong();
        int plain = i;
        while (i < s.length() && s.charAt(i) != '"' && s.charAt(i) != '\\') i++;
        StringBuilder b = new StringBuilder(s.substring(plain, i));
        while (true) {
            if (i >= s.length()) throw wrong();
            char c = s.charAt(i++);
            if (c == '"') return b.toString();
            if (c != '\\') { b.append(c); continue; }
            if (i >= s.length()) throw wrong();
            char e = s.charAt(i++);
            switch (e) {
                case 'n' -> b.append('\n');
                case 't' -> b.append('\t');
                case 'r' -> b.append('\r');
                case 'b' -> b.append('\b');
                case 'f' -> b.append('\f');
                case 'u' -> { if (i + 4 > s.length()) throw wrong(); b.append((char) Integer.parseInt(s.substring(i, i + 4), 16)); i += 4; }
                default -> b.append(e);
            }
        }
    }
}
