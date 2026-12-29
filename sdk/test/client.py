import json, os, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent / "python"))
import latexic

d = Path(sys.argv[1])


def code(fn):
    try:
        fn()
    except latexic.LatexicError as e:
        return e.code or e.status


with latexic.start(data_dir=os.environ.get("LATEXIC_CLI_DATA")) as tex:
    out = {"health": tex.health(), "version": tex.version[0].isdigit()}
    good = tex.compile({"main.tex": (d / "good.tex").read_text("utf-8"), "img/dot.png": (d / "dot.png").read_bytes()}, log=True, synctex=True)
    out.update(pdf=good.ok and good.pdf.startswith(b"%PDF-"), unicode=good.ok, picture=good.ok, log=len(good.log) > 100, synctex=len(good.synctex) > 20)
    bad = tex.compile_text((d / "bad.tex").read_text("utf-8"))
    out.update(badOk=bad.ok, badFile=bad.problems[0].file, badLine=bad.problems[0].line, badPdf=bad.pdf is not None)
    out["folder"] = tex.compile_path(d / "folder").main
    out["file"] = tex.compile_path(d / "two" / "other.tex").main
    out["zip"] = tex.compile_path(d / "project.zip").main
    cite = tex.citations({"a.tex": r"\cite{x,nobody}", "r.bib": "@misc{x, title={T}}\n@misc{z, title={U}}"})
    out.update(missing=[c["key"] for c in cite["citations"] if c["missing"]], unused=cite["unused"])
    out["headings"] = [h["title"] for h in tex.outline({"main.tex": r"\documentclass{article}\begin{document}\section{One}\subsection{Two}\end{document}"})["main.tex"]]
    out["tectonic"] = any(e["id"] == "tectonic" and e["available"] for e in tex.engines())
    out["templates"] = len(tex.templates()) > 5
    out["letter"] = "main.tex" in tex.template("letter")["files"]
    out["noTemplate"] = code(lambda: tex.template("no such"))
    out["noEngine"] = code(lambda: tex.compile_text("x", engine="word"))
out["closed"] = code(tex.health) == 0
print(json.dumps(out))
