"""Child process: runs the player's code (stdin) in a level's world and prints one JSON report."""

import contextlib
import dis
import importlib.util
import io
import json
import reprlib
import sys
import traceback
from dataclasses import asdict
from pathlib import Path

FILE = "maszyna.py"
MAX_STEPS = 400

short = reprlib.Repr()
short.maxstring = short.maxother = 48
short.maxlist = short.maxdict = 4


class Recorder:
    """Records every line of player code that runs, with the values it saw, so the page can rewind time.

    `call` numbers the calls made by the world: with one call per document it is also the document's number.
    """

    def __init__(self) -> None:
        self.steps: list[dict] = []
        self.calls: list = []  # frames, kept alive so a resumed coroutine is not counted twice

    def __call__(self, frame, event, arg):
        if frame.f_code.co_filename != FILE or frame.f_code.co_name == "<module>" or len(self.steps) >= MAX_STEPS:
            return None
        if not self._called_by_player(frame) and not any(f is frame for f in self.calls):
            self.calls.append(frame)
        return self._line

    @staticmethod
    def _called_by_player(frame) -> bool:
        while frame := frame.f_back:
            if frame.f_code.co_filename == FILE:
                return True
        return False

    def _line(self, frame, event, arg):
        if len(self.steps) >= MAX_STEPS:
            return None
        # `await` pauses a coroutine: Python reports it as a return and a StopIteration, but the player did neither.
        paused = event == "return" and not dis.opname[frame.f_code.co_code[frame.f_lasti]].startswith("RETURN")
        if paused or event == "exception" and arg[0] is StopIteration:
            return self._line
        step = {"line": frame.f_lineno, "call": len(self.calls) - 1,
                "vars": {k: short.repr(v) for k, v in frame.f_locals.items() if not k.startswith(".")}}
        if event == "return":
            if self.steps and "error" in self.steps[-1]:
                return self._line
            step["returned"] = short.repr(arg)
        elif event == "exception":
            step["error"] = f"{arg[0].__name__}: {arg[1]}"
        self.steps.append(step)
        return self._line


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
    recorder = Recorder()
    try:
        with contextlib.redirect_stdout(printed):
            exec(compile(code, FILE, "exec"), machine)
            sys.settrace(recorder)
            try:
                result = world.run(machine)
            finally:
                sys.settrace(None)
    except Exception as exc:
        return {"events": [], "passed": False, "good": 0, "message": "", "meter": {},
                "printed": printed.getvalue()[-1500:], "error": describe(exc), "steps": recorder.steps}
    good = sum(e.ok for e in result.events)
    passed = result.passed if result.passed is not None else good == len(result.events) > 0
    return {"events": [{**asdict(e), "ok": e.ok} for e in result.events], "passed": passed, "good": good,
            "message": result.message, "meter": result.meter, "printed": printed.getvalue()[-1500:], "error": None, "steps": recorder.steps}


if __name__ == "__main__":
    print(json.dumps(play(Path(sys.argv[1]), sys.stdin.read()), ensure_ascii=False))
