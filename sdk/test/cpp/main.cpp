#include <cctype>
#include <cstdlib>
#include <fstream>
#include <iostream>
#include <iterator>
#include <latexic.hpp>

using nlohmann::json;
static json code(auto fn) { try { fn(); return nullptr; } catch (const latexic::Error &e) { return e.code.empty() ? json(e.status) : json(e.code); } }
int main(int, char **argv) {
    const std::string d = argv[1];
    const auto read = [&](const std::string &n) { std::ifstream f(d + "/" + n, std::ios::binary); return std::string(std::istreambuf_iterator<char>(f), {}); };
    const char *data = std::getenv("LATEXIC_CLI_DATA");
    auto tex = latexic::Client::start({.data_dir = data ? data : ""});
    const auto good = tex.compile({{"main.tex", read("good.tex")}, {"img/dot.png", read("dot.png")}}, {.log = true, .synctex = true});
    const auto bad = tex.compile_text(read("bad.tex"));
    const json cite = tex.citations({{"a.tex", "\\cite{x,nobody}"}, {"r.bib", "@misc{x, title={T}}\n@misc{z, title={U}}"}});
    json out = {{"health", tex.health()}, {"version", std::isdigit((unsigned char)tex.version()[0]) != 0}, {"pdf", good.ok && good.pdf->starts_with("%PDF-")}, {"unicode", good.ok}, {"picture", good.ok}, {"log", good.log->size() > 100}, {"synctex", good.synctex->size() > 20},
        {"badOk", bad.ok}, {"badFile", *bad.problems[0].file}, {"badLine", *bad.problems[0].line}, {"badPdf", bad.pdf.has_value()},
        {"folder", tex.compile_path(d + "/folder").main}, {"file", tex.compile_path(d + "/two/other.tex").main}, {"zip", tex.compile_path(d + "/project.zip").main}, {"missing", json::array()}, {"unused", cite["unused"]}, {"headings", json::array()}, {"tectonic", false}, {"templates", tex.templates().size() > 5}, {"letter", tex.template_files("letter")["files"].contains("main.tex")}};
    for (const auto &c : cite["citations"]) if (c["missing"]) out["missing"].push_back(c["key"]);
    const json outline = tex.outline({{"main.tex", "\\documentclass{article}\\begin{document}\\section{One}\\subsection{Two}\\end{document}"}});
    for (const auto &h : outline["main.tex"]) out["headings"].push_back(h["title"]);
    for (const auto &e : tex.engines()) if (e["id"] == "tectonic") out["tectonic"] = e["available"];
    out["noTemplate"] = code([&] { tex.template_files("no such"); });
    out["noEngine"] = code([&] { tex.compile_text("x", {.engine = "word"}); });
    tex.close();
    out["closed"] = code([&] { tex.health(); }) == 0;
    std::cout << out.dump() << std::endl;
}
