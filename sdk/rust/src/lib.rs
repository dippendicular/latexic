//! Compiles LaTeX and Typst to PDF with the LaTeXic engine, which is part of this crate. Node.js 22 or later runs it.
//!
//! ```no_run
//! # fn main() -> Result<(), latexic::Error> {
//! let tex = latexic::Client::start()?;
//! let result = tex.compile_text(r"\documentclass{article}\begin{document}Hello\end{document}", &Default::default())?;
//! result.save("hello.pdf")?;
//! # Ok(()) }
//! ```

use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde::{de::DeserializeOwned, Deserialize, Deserializer};
use std::{
    collections::{hash_map::DefaultHasher, BTreeMap},
    env, fmt, fs,
    hash::{Hash, Hasher},
    io::{self, BufRead, BufReader, Read},
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    time::Duration,
};

const ENGINE: &str = include_str!("engine.mjs");
const MAX_FOLDER: u64 = 300_000_000;

/// Paths such as "chapters/one.tex" with their content.
pub type Files = BTreeMap<String, Vec<u8>>;

#[derive(Debug)]
pub enum Error {
    /// The engine could not do what it was asked. `code` is for example "UNKNOWN_ENGINE".
    Engine { status: u16, code: Option<String>, message: String },
    /// The engine could not be started or does not answer.
    Unreachable(String),
    Io(io::Error),
}

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Error::Engine { message, .. } | Error::Unreachable(message) => f.write_str(message),
            Error::Io(e) => e.fmt(f),
        }
    }
}
impl std::error::Error for Error {}
impl From<io::Error> for Error {
    fn from(e: io::Error) -> Self {
        Error::Io(e)
    }
}

/// Something wrong in the document. `file` and `line` are `None` when TeX does not say where.
#[derive(Debug, Clone, Deserialize)]
pub struct Problem {
    /// "error" or "warning"
    pub severity: String,
    pub file: Option<String>,
    pub line: Option<u32>,
    pub message: String,
}
impl fmt::Display for Problem {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        if let (Some(file), Some(line)) = (&self.file, self.line) {
            write!(f, "{file}:{line}: ")?;
        }
        write!(f, "{}: {}", self.severity, self.message)
    }
}

fn bytes<'de, D: Deserializer<'de>>(d: D) -> Result<Option<Vec<u8>>, D::Error> {
    Option::<String>::deserialize(d)?.map(|s| STANDARD.decode(s).map_err(serde::de::Error::custom)).transpose()
}

/// What a compile gives. `ok` means that there is a PDF and there are no errors. A PDF can exist in spite of errors.
#[derive(Debug, Clone, Deserialize)]
pub struct CompileResult {
    pub ok: bool,
    #[serde(deserialize_with = "bytes")]
    pub pdf: Option<Vec<u8>>,
    pub problems: Vec<Problem>,
    pub main: String,
    pub engine: String,
    pub seconds: f64,
    pub passes: u32,
    pub log: Option<String>,
    #[serde(default, deserialize_with = "bytes")]
    pub synctex: Option<Vec<u8>>,
}
impl CompileResult {
    /// Writes the PDF. Gives the first error of the document when there is none.
    pub fn save(&self, path: impl AsRef<Path>) -> Result<(), Error> {
        match &self.pdf {
            Some(pdf) => Ok(fs::write(path, pdf)?),
            None => {
                let first = self.problems.iter().find(|p| p.severity == "error").map(|p| p.to_string()).unwrap_or_default();
                Err(Error::Engine { status: 0, code: None, message: format!("There is no PDF. {first}") })
            }
        }
    }
}

/// Options for a compile. `Default::default()` is fine.
#[derive(Debug, Clone, Default)]
pub struct Options {
    /// "tectonic" (default), "pdflatex", "xelatex", "lualatex" or "typst", when the engine offers it.
    pub engine: Option<String>,
    /// The main document. Found by itself when left out.
    pub main: Option<String>,
    /// A name for the project: compiling it again is then faster, and replaces a compile that is still running.
    pub project: Option<String>,
    pub log: bool,
    pub synctex: bool,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Place {
    pub file: String,
    pub line: u32,
}
#[derive(Debug, Clone, Deserialize)]
pub struct Note {
    pub level: String,
    pub text: String,
}
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Citation {
    pub key: String,
    pub places: Vec<Place>,
    pub missing: bool,
    pub notes: Vec<Note>,
    pub suggested_doi: Option<String>,
}
#[derive(Debug, Clone, Deserialize)]
pub struct BibError {
    pub file: String,
    pub line: u32,
    pub message: String,
}
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CitationReport {
    pub ok: bool,
    pub citations: Vec<Citation>,
    pub bib_errors: Vec<BibError>,
    pub unused: Vec<String>,
}
#[derive(Debug, Clone, Deserialize)]
pub struct Heading {
    pub level: u32,
    pub title: String,
    pub line: u32,
    pub kind: String,
}
#[derive(Debug, Clone, Deserialize)]
pub struct EngineInfo {
    pub id: String,
    pub name: String,
    pub language: String,
    pub available: bool,
    pub version: Option<String>,
    pub distribution: Option<String>,
    pub default: bool,
}
#[derive(Debug, Clone, Deserialize)]
pub struct Template {
    pub id: String,
    pub name: String,
    pub about: String,
    pub category: String,
    /// Only in the answer of [`Client::template`].
    #[serde(default)]
    pub files: BTreeMap<String, String>,
}

/// How [`Client::start_with`] starts the engine.
#[derive(Debug, Clone, Default)]
pub struct StartOptions {
    /// The Node.js program. Found by itself, or named by LATEXIC_NODE, when left out.
    pub node: Option<PathBuf>,
    /// Where packages and results are kept.
    pub data_dir: Option<PathBuf>,
}

/// Talks to an engine. Can be shared between threads. An engine that was started stops when this is dropped.
pub struct Client {
    url: String,
    key: Option<String>,
    http: ureq::Agent,
    child: Option<Child>,
    /// The version of an engine that `start` started.
    pub version: Option<String>,
}

impl Drop for Client {
    fn drop(&mut self) {
        if let Some(mut child) = self.child.take() {
            drop(child.stdin.take()); // it stops when this closes
            let _ = child.wait();
        }
    }
}

/// The engine as a file in the user's cache, because Node reads it from a file.
fn engine_file() -> io::Result<PathBuf> {
    let home = |k: &str| env::var_os(k).map(PathBuf::from);
    let cache = home("LOCALAPPDATA").or_else(|| home("XDG_CACHE_HOME")).or_else(|| home("HOME").map(|h| h.join(".cache"))).unwrap_or_else(env::temp_dir);
    let mut hash = DefaultHasher::new();
    ENGINE.hash(&mut hash);
    let dir = cache.join("latexic-engine").join("sdk");
    let file = dir.join(format!("engine-rs-{:016x}.mjs", hash.finish()));
    if fs::read(&file).is_ok_and(|old| old == ENGINE.as_bytes()) {
        return Ok(file);
    }
    fs::create_dir_all(&dir)?;
    let temp = dir.join(format!("engine-rs-{}-{}.new", std::process::id(), random()?));
    fs::write(&temp, ENGINE)?;
    fs::rename(&temp, &file)?;
    Ok(file)
}

/// 48 characters that others cannot guess.
fn random() -> io::Result<String> {
    let mut b = [0u8; 24];
    getrandom(&mut b)?;
    Ok(b.iter().map(|x| format!("{x:02x}")).collect())
}
#[cfg(unix)]
fn getrandom(b: &mut [u8]) -> io::Result<()> {
    fs::File::open("/dev/urandom")?.read_exact(b)
}
#[cfg(windows)]
fn getrandom(b: &mut [u8]) -> io::Result<()> {
    #[link(name = "advapi32")]
    extern "system" {
        #[link_name = "SystemFunction036"]
        fn rtl_gen_random(buffer: *mut u8, length: u32) -> u8;
    }
    // SAFETY: the pointer and the length describe the slice.
    if unsafe { rtl_gen_random(b.as_mut_ptr(), b.len() as u32) } == 0 {
        return Err(io::Error::last_os_error());
    }
    Ok(())
}

fn skipped(name: &str) -> bool {
    name.starts_with('.') || name.eq_ignore_ascii_case("node_modules") || name.eq_ignore_ascii_case("__pycache__")
}
fn read_folder(dir: &Path) -> Result<Files, Error> {
    fn visit(folder: &Path, before: &str, files: &mut Files, total: &mut u64) -> Result<(), Error> {
        for e in fs::read_dir(folder)? {
            let e = e?;
            let name = e.file_name().to_string_lossy().into_owned();
            let kind = e.file_type()?;
            if skipped(&name) {
                continue;
            }
            if kind.is_dir() {
                visit(&e.path(), &format!("{before}{name}/"), files, total)?;
            } else if kind.is_file() {
                *total += e.metadata()?.len();
                if *total > MAX_FOLDER {
                    return Err(io::Error::other("The folder holds more than 300 MB. Put the document in a folder of its own.").into());
                }
                files.insert(format!("{before}{name}"), fs::read(e.path())?);
            }
        }
        Ok(())
    }
    let mut files = Files::new();
    visit(dir, "", &mut files, &mut 0)?;
    Ok(files)
}
fn project(files: &Files, main: Option<&str>) -> Vec<u8> {
    let all: serde_json::Map<_, _> = files.iter().map(|(n, b)| (n.clone(), serde_json::json!({ "base64": STANDARD.encode(b) }))).collect();
    let mut body = serde_json::json!({ "files": all });
    if let Some(m) = main {
        body["main"] = m.into();
    }
    body.to_string().into_bytes()
}
fn encode(s: &str) -> String {
    s.bytes().map(|b| if b.is_ascii_alphanumeric() || b"-._~".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") }).collect()
}

impl Client {
    /// Uses an engine that is already running, on this computer or another. Documents are sent to that address.
    pub fn connect(url: &str, key: Option<&str>) -> Client {
        let url = url.trim_end_matches('/').to_string();
        let mut config = ureq::Agent::config_builder().http_status_as_error(false).max_redirects(0).timeout_global(Some(Duration::from_secs(1200)));
        // A proxy cannot reach this computer.
        if ["http://127.0.0.1", "http://localhost", "http://[::1]"].iter().any(|h| url.starts_with(h)) {
            config = config.proxy(None);
        }
        Client { url, key: key.map(str::to_string), http: config.build().into(), child: None, version: None }
    }

    /// Starts the engine on this computer.
    pub fn start() -> Result<Client, Error> {
        Client::start_with(&StartOptions::default())
    }

    pub fn start_with(o: &StartOptions) -> Result<Client, Error> {
        let given = env::var_os("LATEXIC_NODE").filter(|s| !s.is_empty()).map(PathBuf::from);
        let node = o.node.clone().or(given).unwrap_or_else(|| "node".into());
        let key = random()?;
        let mut command = Command::new(node);
        command.arg(engine_file()?).args(["serve", "--attached"]).env("LATEXIC_API_KEY", &key).stdin(Stdio::piped()).stdout(Stdio::piped());
        if let Some(d) = &o.data_dir {
            command.env("LATEXIC_CLI_DATA", d);
        }
        let mut child = command.spawn().map_err(|e| Error::Unreachable(format!("Node.js 22 or later is needed to run the engine: {e}")))?;
        let mut line = String::new();
        BufReader::new(child.stdout.take().expect("stdout is piped")).read_line(&mut line)?;
        #[derive(Deserialize)]
        struct About {
            url: String,
            version: String,
        }
        let about: About = match serde_json::from_str(&line) {
            Ok(a) => a,
            Err(_) => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(Error::Unreachable("The engine stopped at once. Node.js 22 or later is needed.".into()));
            }
        };
        let mut client = Client::connect(&about.url, Some(&key));
        client.version = Some(about.version);
        client.child = Some(child);
        Ok(client)
    }

    fn ask<T: DeserializeOwned>(&self, path: &str, body: Option<(&str, &[u8])>) -> Result<T, Error> {
        let url = format!("{}/v1/{path}", self.url);
        let key = self.key.as_ref().map(|k| format!("Bearer {k}"));
        let answer = match body {
            Some((kind, bytes)) => {
                let mut r = self.http.post(&url).header("Content-Type", kind);
                if let Some(k) = &key {
                    r = r.header("Authorization", k);
                }
                r.send(bytes)
            }
            None => {
                let mut r = self.http.get(&url);
                if let Some(k) = &key {
                    r = r.header("Authorization", k);
                }
                r.call()
            }
        };
        let lost = |e: ureq::Error| Error::Unreachable(format!("The engine at {} does not answer: {e}", self.url));
        let mut answer = answer.map_err(lost)?;
        let status = answer.status().as_u16();
        let data = answer.body_mut().with_config().limit(u64::MAX).read_to_vec().map_err(lost)?;
        let strange = || Error::Engine { status, code: None, message: format!("The engine gave an unexpected answer (status {status}).") };
        if status == 200 {
            return serde_json::from_slice(&data).map_err(|_| strange());
        }
        #[derive(Deserialize)]
        struct Wrong {
            error: String,
            code: Option<String>,
        }
        let wrong: Wrong = serde_json::from_slice(&data).map_err(|_| strange())?;
        Err(Error::Engine { status, code: wrong.code, message: wrong.error })
    }

    fn make(&self, kind: &str, body: &[u8], o: &Options) -> Result<CompileResult, Error> {
        let mut q = String::new();
        for (name, value) in [("engine", &o.engine), ("main", &o.main), ("project", &o.project)] {
            if let Some(v) = value {
                q += &format!("{name}={}&", encode(v));
            }
        }
        if o.log {
            q += "log=1&";
        }
        if o.synctex {
            q += "synctex=1";
        }
        self.ask(&format!("compile?{q}"), Some((kind, body)))
    }

    /// Makes a PDF from files. Mistakes in the document are in `problems`; they are not an `Err`.
    pub fn compile(&self, files: &Files, o: &Options) -> Result<CompileResult, Error> {
        self.make("application/json", &project(files, o.main.as_deref()), o)
    }

    /// Makes a PDF from one document.
    pub fn compile_text(&self, source: &str, o: &Options) -> Result<CompileResult, Error> {
        let main = o.main.clone().unwrap_or_else(|| "main.tex".into());
        self.compile(&Files::from([(main.clone(), source.into())]), &Options { main: Some(main), ..o.clone() })
    }

    /// Makes a PDF from a folder, a .zip, or a .tex or .typ file with everything in its folder.
    pub fn compile_path(&self, path: impl AsRef<Path>, o: &Options) -> Result<CompileResult, Error> {
        let path = path.as_ref();
        if fs::metadata(path)?.is_dir() {
            return self.compile(&read_folder(path)?, o);
        }
        if path.extension().is_some_and(|e| e.eq_ignore_ascii_case("zip")) {
            return self.make("application/zip", &fs::read(path)?, o);
        }
        let folder = path.parent().filter(|p| !p.as_os_str().is_empty()).unwrap_or(Path::new("."));
        let main = o.main.clone().or_else(|| path.file_name().map(|n| n.to_string_lossy().into_owned()));
        self.compile(&read_folder(folder)?, &Options { main, ..o.clone() })
    }

    /// Checks citations against the .bib files. With `online`, also in Crossref and DataCite.
    pub fn citations(&self, files: &Files, online: bool) -> Result<CitationReport, Error> {
        self.ask(if online { "citations?online" } else { "citations" }, Some(("application/json", &project(files, None))))
    }

    /// The headings of each .tex file.
    pub fn outline(&self, files: &Files) -> Result<BTreeMap<String, Vec<Heading>>, Error> {
        #[derive(Deserialize)]
        struct Answer {
            files: BTreeMap<String, Vec<Heading>>,
        }
        Ok(self.ask::<Answer>("outline", Some(("application/json", &project(files, None))))?.files)
    }

    pub fn engines(&self) -> Result<Vec<EngineInfo>, Error> {
        #[derive(Deserialize)]
        struct Answer {
            engines: Vec<EngineInfo>,
        }
        Ok(self.ask::<Answer>("engines", None)?.engines)
    }

    pub fn templates(&self) -> Result<Vec<Template>, Error> {
        #[derive(Deserialize)]
        struct Answer {
            templates: Vec<Template>,
        }
        Ok(self.ask::<Answer>("templates", None)?.templates)
    }

    /// One template, with its files.
    pub fn template(&self, id: &str) -> Result<Template, Error> {
        self.ask(&format!("templates/{}", encode(id)), None)
    }

    pub fn health(&self) -> Result<bool, Error> {
        #[derive(Deserialize)]
        struct Answer {
            ok: bool,
        }
        Ok(self.ask::<Answer>("health", None)?.ok)
    }
}
