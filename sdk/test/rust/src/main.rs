use latexic::{Client, Error, Files, Options, StartOptions};
use serde_json::{json, Value};
use std::{env, fs};

fn code<T>(r: Result<T, Error>) -> Value {
    match r {
        Err(Error::Engine { code: Some(c), .. }) => c.into(),
        Err(Error::Engine { status, .. }) => status.into(),
        Err(Error::Unreachable(_)) => 0.into(),
        _ => Value::Null,
    }
}
fn main() -> Result<(), Error> {
    let d = env::args().nth(1).unwrap();
    let tex = Client::start_with(&StartOptions { data_dir: env::var_os("LATEXIC_CLI_DATA").map(Into::into), ..Default::default() })?;
    let none = Options::default();
    let files = Files::from([("main.tex".into(), fs::read(format!("{d}/good.tex"))?), ("img/dot.png".into(), fs::read(format!("{d}/dot.png"))?)]);
    let good = tex.compile(&files, &Options { log: true, synctex: true, ..Default::default() })?;
    let bad = tex.compile_text(&fs::read_to_string(format!("{d}/bad.tex"))?, &none)?;
    let cite = tex.citations(&Files::from([("a.tex".into(), br"\cite{x,nobody}".to_vec()), ("r.bib".into(), b"@misc{x, title={T}}\n@misc{z, title={U}}".to_vec())]), false)?;
    let outline = tex.outline(&Files::from([("main.tex".into(), br"\documentclass{article}\begin{document}\section{One}\subsection{Two}\end{document}".to_vec())]))?;
    let mut out = json!({
        "health": tex.health()?, "version": tex.version.as_ref().unwrap().starts_with(|c: char| c.is_ascii_digit()),
        "pdf": good.ok && good.pdf.as_ref().unwrap().starts_with(b"%PDF-"), "unicode": good.ok, "picture": good.ok, "log": good.log.unwrap().len() > 100, "synctex": good.synctex.unwrap().len() > 20,
        "badOk": bad.ok, "badFile": bad.problems[0].file, "badLine": bad.problems[0].line, "badPdf": bad.pdf.is_some(),
        "folder": tex.compile_path(format!("{d}/folder"), &none)?.main, "file": tex.compile_path(format!("{d}/two/other.tex"), &none)?.main, "zip": tex.compile_path(format!("{d}/project.zip"), &none)?.main,
        "missing": cite.citations.iter().filter(|c| c.missing).map(|c| &c.key).collect::<Vec<_>>(), "unused": cite.unused,
        "headings": outline["main.tex"].iter().map(|h| &h.title).collect::<Vec<_>>(),
        "tectonic": tex.engines()?.iter().any(|e| e.id == "tectonic" && e.available), "templates": tex.templates()?.len() > 5, "letter": tex.template("letter")?.files.contains_key("main.tex"),
        "noTemplate": code(tex.template("no such")), "noEngine": code(tex.compile_text("x", &Options { engine: Some("word".into()), ..Default::default() })),
    });
    drop(tex); // waits until the engine has stopped
    out["closed"] = (code(Client::connect("http://127.0.0.1:1", None).health()) == 0).into();
    println!("{out}");
    Ok(())
}
