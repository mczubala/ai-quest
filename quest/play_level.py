"""Child process: runs the player's code (stdin) in a level's world and prints one JSON report."""

import contextlib
import importlib.util
import io
import json
import sys
import traceback
from dataclasses import asdict
from pathlib import Path

FILE = "maszyna.py"


class MissingFunction(KeyError):
    """A KeyError, so that Python still falls back to builtins when the player's code uses them."""


class Machine(dict):
    def __missing__(self, name: str):
        raise MissingFunction(name)


def describe(exc: BaseException) -> dict:
    if isinstance(exc, SyntaxError):
        return {"line": exc.lineno, "text": f"Python nie rozumie tej linii ({type(exc).__name__}: {exc.msg})"}
    if isinstance(exc, MissingFunction):
        return {"line": None, "text": f"Brakuje funkcji {exc.args[0]}. Przywróć jej nazwę po słowie def."}
    lines = [f.lineno for f in traceback.extract_tb(exc.__traceback__) if f.filename == FILE]
    return {"line": lines[-1] if lines else None, "text": f"{type(exc).__name__}: {exc}"}


def play(level_dir: Path, code: str) -> dict:
    spec = importlib.util.spec_from_file_location("world", level_dir / "world.py")
    world = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(world)
    machine, printed = Machine(getattr(world, "TOOLS", {})), io.StringIO()
    machine["__name__"] = "maszyna"
    try:
        with contextlib.redirect_stdout(printed):
            exec(compile(code, FILE, "exec"), machine)
            result = world.run(machine)
    except Exception as exc:
        return {"events": [], "passed": False, "good": 0, "message": "", "meter": {},
                "printed": printed.getvalue()[-1500:], "error": describe(exc)}
    good = sum(e.ok for e in result.events)
    passed = result.passed if result.passed is not None else good == len(result.events) > 0
    return {"events": [{**asdict(e), "ok": e.ok} for e in result.events], "passed": passed, "good": good,
            "message": result.message, "meter": result.meter, "printed": printed.getvalue()[-1500:], "error": None}


if __name__ == "__main__":
    print(json.dumps(play(Path(sys.argv[1]), sys.stdin.read()), ensure_ascii=False))
