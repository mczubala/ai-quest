"""Child process: calls the player's note() or guard() with every case (stdin) and prints what came back."""

import contextlib
import copy
import io
import json
import sys
from pathlib import Path

if __name__ == "__main__":  # started as a file, so that nothing else from the package is loaded
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from quest.play_level import FILE, Machine, describe

VERDICTS = ("allow", "block", "ask")


def _wrong(name: str, result) -> str | None:
    if name == "note" and not isinstance(result, str):
        return f"note ma zwrócić string z treścią notatki, a zwróciło {result!r}."
    if name == "guard" and result not in VERDICTS:
        return f'guard ma zwrócić "allow", "block" albo "ask", a zwróciło {result!r}.'
    return None


def play(code: str, name: str, cases: list[list]) -> dict:
    printed, results, error = io.StringIO(), [], None
    with contextlib.redirect_stdout(printed):
        try:
            space = Machine(__name__="maszyna")
            exec(compile(code, FILE, "exec"), space)
            function = space[name]
        except Exception as exc:
            return {"error": describe(exc), "results": [], "printed": printed.getvalue()[-1200:]}
        for args in cases:
            try:
                result = function(*copy.deepcopy(args))
                problem = _wrong(name, result)
                failed = {"line": None, "text": problem} if problem else None
            except Exception as exc:
                failed = describe(exc)
            error = error or failed
            results.append(None if failed else result)
    return {"error": error, "results": results, "printed": printed.getvalue()[-1200:]}


if __name__ == "__main__":
    job = json.loads(sys.stdin.read())
    print(json.dumps(play(job["code"], job["name"], job["cases"]), ensure_ascii=False))
