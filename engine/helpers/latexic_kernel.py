"""Runs the cells of a notebook one after another in one namespace.

Reads one JSON object per line: {"id", "code"} runs a cell, {"interrupt": true} stops it.
Writes one JSON object per line: {"id", "type": "stream" | "display" | "result" | "error" | "done", ...}
"""
import ast
import base64
import io
import json
import os
import queue
import subprocess
import sys
import threading
import traceback
import _thread

# What the cells print must not mix with the answers, so those keep the real output for themselves.
_wire = os.fdopen(os.dup(1), "w", encoding="utf-8", newline="\n")
_null = os.open(os.devnull, os.O_RDONLY)
_lines = os.fdopen(os.dup(0), "r", encoding="utf-8")
os.dup2(_null, 0)
os.dup2(2, 1)
_lock = threading.Lock()
_now = {"id": None, "count": 0, "busy": False}


def _send(**message):
    with _lock:
        _wire.write(json.dumps({"id": _now["id"], **message}) + "\n")
        _wire.flush()


class _Stream(io.TextIOBase):
    encoding = "utf-8"

    def __init__(self, name):
        self.name = name

    def writable(self):
        return True

    def write(self, text):
        if text:
            _send(type="stream", name=self.name, text=str(text))
        return len(text)


sys.stdout, sys.stderr = _Stream("stdout"), _Stream("stderr")


def _bundle(value):
    data = {}
    for method, kind in (("_repr_html_", "text/html"), ("_repr_svg_", "image/svg+xml"), ("_repr_png_", "image/png"), ("_repr_jpeg_", "image/jpeg"), ("_repr_latex_", "text/latex"), ("_repr_markdown_", "text/markdown")):
        if isinstance(value, type):
            break
        try:
            found = getattr(value, method, None)
            out = found() if callable(found) else None
        except Exception:
            out = None
        if isinstance(out, tuple):
            out = out[0]
        if out is not None:
            data[kind] = base64.b64encode(out).decode() if isinstance(out, bytes) else str(out)
    data["text/plain"] = repr(value)
    return data


def display(*values, **_ignored):
    for value in values:
        _send(type="display", data=_bundle(value))


def _figures():
    pyplot = sys.modules.get("matplotlib.pyplot")
    if not pyplot:
        return
    for number in pyplot.get_fignums():
        out = io.BytesIO()
        pyplot.figure(number).savefig(out, format="png", dpi=110, bbox_inches="tight")
        _send(type="display", data={"image/png": base64.b64encode(out.getvalue()).decode(), "text/plain": "<Figure>"})
    pyplot.close("all")


def _shell(line):
    done = subprocess.run(line, shell=True, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    print(done.stdout.decode("utf-8", "replace"), end="")


def _translate(code):
    """The few notebook commands that are used everywhere: !command, %pip, %cd and %matplotlib."""
    lines = []
    for line in code.split("\n"):
        bare = line.strip()
        pad = line[: len(line) - len(line.lstrip())]
        if bare.startswith("!"):
            line = f"{pad}__shell({bare[1:]!r})"
        elif bare.startswith(("%pip ", "%conda ")):
            line = f"{pad}__shell({(chr(34) + sys.executable + chr(34) + ' -m pip ' + bare.split(None, 1)[1])!r})"
        elif bare.startswith("%cd "):
            line = f"{pad}__import__('os').chdir({bare[4:].strip()!r})"
        elif bare.startswith("%"):
            line = f"{pad}pass"
        lines.append(line)
    return "\n".join(lines)


_space = {"__name__": "__main__", "__builtins__": __builtins__, "display": display, "__shell": _shell}


def _run(cell):
    _now.update(id=cell["id"], count=_now["count"] + 1, busy=True)
    ok = True
    try:
        source = cell["code"]
        try:
            tree = ast.parse(source, "<cell>")
        except SyntaxError:
            source = _translate(source)
            tree = ast.parse(source, "<cell>")
        import linecache
        name = f"<cell {_now['count']}>"
        linecache.cache[name] = (len(source), None, source.splitlines(True), name)
        last = ast.Expression(tree.body.pop().value) if tree.body and isinstance(tree.body[-1], ast.Expr) and not source.rstrip().endswith(";") else None
        exec(compile(tree, name, "exec"), _space)
        if last is not None:
            value = eval(compile(last, name, "eval"), _space)
            if value is not None:
                _space["_"] = value
                _send(type="result", count=_now["count"], data=_bundle(value))
        _figures()
    except KeyboardInterrupt:
        ok = False
        _send(type="error", ename="KeyboardInterrupt", evalue="", traceback=["Stopped"])
    except BaseException as error:
        ok = False
        frames = traceback.extract_tb(error.__traceback__)
        shown = [f for f in frames if f.filename != __file__] or []
        text = "".join(traceback.format_list(shown)) + "".join(traceback.format_exception_only(type(error), error))
        _send(type="error", ename=type(error).__name__, evalue=str(error), traceback=text.rstrip().split("\n"))
    finally:
        _now["busy"] = False
        _send(type="done", ok=ok, count=_now["count"])


_work = queue.Queue()


def _listen():
    for line in _lines:
        message = json.loads(line)
        if message.get("interrupt"):
            with _work.mutex:
                _work.queue.clear()
            if _now["busy"]:
                _thread.interrupt_main()
        else:
            _work.put(message)
    os._exit(0)


os.environ.setdefault("MPLBACKEND", "agg")
sys.path.insert(0, os.getcwd())
threading.Thread(target=_listen, daemon=True).start()
_send(type="ready", version=sys.version.split()[0])
while True:
    try:
        _run(_work.get(timeout=0.5) if os.name == "nt" else _work.get())
    except queue.Empty:
        pass
    except KeyboardInterrupt:
        pass
