"""Child process: runs the player's code on a snapshot of the street (stdin) and prints what it asked for.

The code never touches the page. It calls tools, the tools note down (name, id), and the page carries that out.
"""

import ast
import contextlib
import io
import json
import re
import sys
from pathlib import Path

if __name__ == "__main__":  # started as a file, so that nothing else from the package is loaded
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from quest.play_level import describe

FILE = "maszyna.py"  # the name describe() looks for in tracebacks
LISTS = ("cars", "people", "cassettes", "replies")
CONCEPTS = {  # word beginnings that mean the same thing: a toy version of what an embedding model learns
    "van": ("furgon", "dostawcz", "ciężarów"), "gate": ("bram", "szlaban"), "drone": ("dron", "helikopt"),
    "rain": ("deszcz", "pada", "mok", "ulew"), "power": ("prąd", "energ", "ciemn"), "food": ("bar", "zup", "głod", "jeść"),
    "see": ("widzia", "zauważ"),
}
STOPWORDS = {"kto", "co", "nad", "pod", "bez", "się", "nie", "jest", "tam", "na", "za", "do", "tu", "po", "od", "ale", "już", "tej", "ten", "przy"}


def _vector(text: str) -> dict[str, float]:
    out: dict[str, float] = {}
    for word in re.findall(r"\w+", text.lower()):
        if word in STOPWORDS:
            continue
        key = next((k for k, starts in CONCEPTS.items() if word.startswith(starts)), word[:5])
        out[key] = 0.3 if key == "see" else 1.0
    return out


def similar(a: str, b: str) -> float:
    """How close two texts are in meaning, 0 to 1: cosine similarity of toy embeddings."""
    x, y = _vector(a), _vector(b)
    size = (sum(v * v for v in x.values()) * sum(v * v for v in y.values())) ** 0.5
    return round(sum(v * y.get(k, 0) for k, v in x.items()) / size, 2) if size else 0.0


def play(world: dict, code: str, tools: list[str]) -> dict:
    actions: list[tuple[str, str]] = []

    def tool(name: str):
        def use(target):
            for item in [target] if isinstance(target, dict) else target if isinstance(target, (list, tuple, set)) else [None]:
                if not isinstance(item, dict) or "id" not in item:
                    raise TypeError(f"{name} przyjmuje element z ulicy albo listę takich elementów")
                actions.append((name, item["id"]))
        use.__name__ = name
        return use

    space = {k: world.get(k, []) for k in LISTS} | {name: tool(name) for name in tools if name not in ("similar", "find")}
    space |= {"json": json, "__name__": "maszyna"}
    if "similar" in tools:
        space["similar"] = similar
    if "find" in tools:
        space["find"] = lambda plate: next(c for c in world["cars"] if c["plate"] == plate)
    printed, value, error = io.StringIO(), None, None
    try:
        tree = ast.parse(code, FILE)
        last = tree.body.pop() if tree.body and isinstance(tree.body[-1], ast.Expr) else None
        with contextlib.redirect_stdout(printed):
            exec(compile(tree, FILE, "exec"), space)
            if last:
                value = eval(compile(ast.Expression(last.value), FILE, "eval"), space)
    except Exception as exc:
        error = describe(exc)
    return {"actions": sorted(set(actions)), "printed": printed.getvalue()[-1200:], "value": None if value is None else repr(value)[:600], "error": error}


if __name__ == "__main__":
    job = json.loads(sys.stdin.read())
    print(json.dumps(play(job["world"], job["code"], job["tools"]), ensure_ascii=False))
