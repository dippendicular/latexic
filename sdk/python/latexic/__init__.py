"""LaTeXic for Python: compile LaTeX and Typst to PDF. Python 3.9 or later, no dependencies.

    import latexic

    with latexic.start() as tex:
        result = tex.compile_text(r"\\documentclass{article}\\begin{document}Hello\\end{document}")
        result.save("hello.pdf")
"""
from __future__ import annotations

import base64
import json
import os
import re
import secrets
import shutil
import subprocess
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Mapping, Optional, Union

__all__ = ["start", "connect", "Client", "Result", "Problem", "LatexicError"]
__version__ = "0.1.0"

Files = Mapping[str, Union[str, bytes]]
_SKIP = re.compile(r"(node_modules|__pycache__|\..*)", re.I)
_MAX_FOLDER = 300_000_000


class LatexicError(Exception):
    """The engine could not do what it was asked. `status` is the HTTP status, 0 when there was no answer."""

    def __init__(self, message: str, status: int = 0, code: Optional[str] = None):
        super().__init__(message)
        self.status = status
        self.code = code


@dataclass(frozen=True)
class Problem:
    severity: str  # "error" or "warning"
    message: str
    file: Optional[str] = None
    line: Optional[int] = None

    def __str__(self) -> str:
        return f"{self.file}:{self.line}: {self.severity}: {self.message}" if self.file else f"{self.severity}: {self.message}"


@dataclass(frozen=True)
class Result:
    ok: bool  # there is a PDF and there are no errors
    pdf: Optional[bytes] = field(repr=False)  # can exist in spite of errors
    problems: list[Problem]
    main: str
    engine: str
    seconds: float
    passes: int
    log: Optional[str] = field(default=None, repr=False)
    synctex: Optional[bytes] = field(default=None, repr=False)

    def save(self, path: Union[str, os.PathLike]) -> Path:
        """Writes the PDF. Raises LatexicError with the first error when there is none."""
        if self.pdf is None:
            raise LatexicError("There is no PDF. " + next((str(p) for p in self.problems if p.severity == "error"), ""))
        out = Path(path)
        out.write_bytes(self.pdf)
        return out


def _read_folder(folder: Path) -> dict[str, bytes]:
    files: dict[str, bytes] = {}
    total = 0
    for here, dirs, names in os.walk(folder):
        dirs[:] = [d for d in dirs if not _SKIP.fullmatch(d)]
        for name in names:
            full = Path(here, name)
            if _SKIP.fullmatch(name) or full.is_symlink() or not full.is_file():
                continue
            total += full.stat().st_size
            if total > _MAX_FOLDER:
                raise LatexicError(f"{folder} holds more than 300 MB. Put the document in a folder of its own.")
            files[full.relative_to(folder).as_posix()] = full.read_bytes()
    return files


def _project(files: Files, main: Optional[str] = None) -> tuple[bytes, str]:
    body: dict[str, Any] = {"files": {n: v if isinstance(v, str) else {"base64": base64.b64encode(v).decode()} for n, v in files.items()}}
    if main:
        body["main"] = main
    return json.dumps(body).encode(), "application/json"


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_args):  # the key and the document stay with the address that was given
        return None


class Client:
    """Talks to an engine. Made by `start` or `connect`. May be used from several threads."""

    def __init__(self, url: str, key: Optional[str] = None, timeout: float = 1200):
        self._url = url.rstrip("/")
        self._key = key
        self._timeout = timeout
        self._process: Optional[subprocess.Popen] = None
        self.version: Optional[str] = None
        handlers: list[Any] = [_NoRedirect]
        if re.match(r"https?://(localhost|127\.0\.0\.1|\[::1\])(:|/|$)", self._url):
            handlers.append(urllib.request.ProxyHandler({}))  # a proxy cannot reach this computer
        self._opener = urllib.request.build_opener(*handlers)

    def _ask(self, method: str, path: str, body: Optional[bytes] = None, kind: Optional[str] = None) -> Any:
        headers = {**({"Content-Type": kind} if kind else {}), **({"Authorization": f"Bearer {self._key}"} if self._key else {})}
        request = urllib.request.Request(f"{self._url}/v1/{path}", body, headers, method=method)
        try:
            with self._opener.open(request, timeout=self._timeout) as answer:
                return json.load(answer)
        except urllib.error.HTTPError as e:
            try:
                data = json.load(e)
            except ValueError:
                data = {}
            raise LatexicError(data.get("error", f"Status {e.code}"), e.code, data.get("code")) from None
        except TimeoutError as e:
            raise LatexicError("The engine took too long to answer.") from e
        except (OSError, ValueError) as e:
            raise LatexicError(f"The engine at {self._url} does not answer: {e}") from e

    def _compile(self, body: bytes, kind: str, **query: Any) -> Result:
        q = urllib.parse.urlencode({k: "1" if v is True else v for k, v in query.items() if v})
        r = self._ask("POST", f"compile?{q}", body, kind)
        return Result(
            ok=r["ok"], pdf=base64.b64decode(r["pdf"]) if r["pdf"] else None, main=r["main"], engine=r["engine"], seconds=r["seconds"], passes=r["passes"],
            problems=[Problem(p["severity"], p["message"], p.get("file"), p.get("line")) for p in r["problems"]],
            log=r.get("log"), synctex=base64.b64decode(r["synctex"]) if r.get("synctex") else None,
        )

    def compile(self, files: Files, *, main: Optional[str] = None, engine: Optional[str] = None, project: Optional[str] = None, log: bool = False, synctex: bool = False) -> Result:
        """Makes a PDF from {"main.tex": "text", "logo.png": b"..."}. Mistakes in the document are in `problems`; they do not raise.

        `project` is a name for the project: compiling it again is then faster, and replaces a compile that is still running.
        """
        return self._compile(*_project(files, main), engine=engine, project=project, log=log, synctex=synctex)

    def compile_text(self, source: str, *, main: str = "main.tex", **options: Any) -> Result:
        """Makes a PDF from one document. The options are those of `compile`."""
        return self.compile({main: source}, main=main, **options)

    def compile_path(self, path: Union[str, os.PathLike], *, main: Optional[str] = None, **options: Any) -> Result:
        """Makes a PDF from a folder, a .zip, or a .tex or .typ file with everything in its folder."""
        p = Path(path)
        if p.is_dir():
            return self.compile(_read_folder(p), main=main, **options)
        if p.suffix.lower() == ".zip":
            return self._compile(p.read_bytes(), "application/zip", main=main, **options)
        if not p.is_file():
            raise FileNotFoundError(path)
        return self.compile(_read_folder(p.parent), main=main or p.name, **options)

    def citations(self, files: Files, *, online: bool = False) -> dict[str, Any]:
        """Checks citations against the .bib files. With `online`, also in Crossref and DataCite."""
        return self._ask("POST", "citations" + ("?online" if online else ""), *_project(files))

    def outline(self, files: Files, *, main: Optional[str] = None) -> dict[str, list[dict[str, Any]]]:
        """The headings of each .tex file."""
        return self._ask("POST", "outline", *_project(files, main))["files"]

    def engines(self) -> list[dict[str, Any]]:
        return self._ask("GET", "engines")["engines"]

    def templates(self) -> list[dict[str, str]]:
        return self._ask("GET", "templates")["templates"]

    def template(self, id: str) -> dict[str, Any]:
        """One template, with its `files`."""
        return self._ask("GET", "templates/" + urllib.parse.quote(id, safe=""))

    def health(self) -> bool:
        return self._ask("GET", "health").get("ok") is True

    def close(self) -> None:
        """Stops the engine, if `start` started it."""
        process, self._process = self._process, None
        if process:
            process.stdin.close()
            process.wait()
            process.stdout.close()

    def __enter__(self) -> "Client":
        return self

    def __exit__(self, *_exc: Any) -> None:
        self.close()


def _find_node() -> str:
    if os.environ.get("LATEXIC_NODE"):
        return os.environ["LATEXIC_NODE"]
    try:  # pip install "latexic[node]" brings Node along
        from nodejs_wheel import executable

        return os.path.join(executable.ROOT_DIR, "node.exe" if os.name == "nt" else "bin/node")
    except ImportError:
        pass
    found = shutil.which("node")
    if not found:
        raise LatexicError('Node.js 22 or later is needed to run the engine. Install it, or use: pip install "latexic[node]"')
    return found


def start(*, node: Union[str, os.PathLike, None] = None, data_dir: Union[str, os.PathLike, None] = None, timeout: float = 1200) -> Client:
    """Starts the engine on this computer. It stops with `close()`, or when this program ends."""
    file = str(node or _find_node())
    key = secrets.token_urlsafe(24)
    env = {**os.environ, "LATEXIC_API_KEY": key, **({"LATEXIC_CLI_DATA": str(data_dir)} if data_dir else {})}
    flags = {"creationflags": subprocess.CREATE_NO_WINDOW} if os.name == "nt" else {}
    try:
        process = subprocess.Popen([file, str(Path(__file__).with_name("engine.mjs")), "serve", "--attached"], stdin=subprocess.PIPE, stdout=subprocess.PIPE, env=env, **flags)
    except OSError as e:
        raise LatexicError(f"{file} could not be started: {e}") from e
    line = process.stdout.readline()
    if not line.strip():
        raise LatexicError(f"The engine stopped at once (code {process.wait()}). Node.js 22 or later is needed.")
    about = json.loads(line)
    client = Client(about["url"], key, timeout)
    client.version = about["version"]
    client._process = process
    return client


def connect(url: str, key: Optional[str] = None, *, timeout: float = 1200) -> Client:
    """Uses an engine that is already running, on this computer or another. Documents are sent to that address."""
    return Client(url, key, timeout)
