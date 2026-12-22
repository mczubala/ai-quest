"""Child process: asks the player's search() every question of the case (stdin) and notes what the model would read."""

import contextlib
import copy
import io
import json
import re
import sys
from pathlib import Path

if __name__ == "__main__":  # started as a file, so that nothing else from the package is loaded
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from quest.play_level import FILE, Machine, describe
from quest.play_street import STOPWORDS

CONTEXT = 300  # characters the model reads; the rest is cut off
CONCEPTS = {  # word beginnings that mean the same thing: a toy version of what an embedding model learns
    "outage": ("awari", "zgas", "światł", "lamp"), "sleep": ("spał", "spi", "śpi", "zasn", "drzem", "chrap", "obudz"), "cinema": ("film", "seans", "kin", "rzęd", "projektor"),
    "car": ("aut", "jecha", "przejech", "wjech"), "key": ("klucz",), "cable": ("kabel", "kabl", "przeci", "przegry"),
    "bridge": ("most", "mości"), "drive": ("wiózł", "wioz", "prowadził", "kierowc", "kierownic"), "trace": ("ślad",), "floor": ("podło",), "lift": ("wind",), "guest": ("goś",), "sick": ("gorącz", "lekarz", "chor"),
    "shears": ("nożyc",), "buy": ("kupi", "płaci", "zapłac"), "coat": ("płaszcz",), "room": ("pok",), "ask": ("pyta", "prosi"),
    "supper": ("kolacj",), "left": ("został",), "way": ("prowadzą", "wyjści"), "invoice": ("faktur", "podpis", "właściciel"),
}


def _vector(text: str) -> dict[str, float]:
    """Plates and other codes mean nothing to an embedding, so they are left out: finding them takes keyword search."""
    words = [w for w in re.findall(r"[\w-]+", text.lower()) if w not in STOPWORDS and len(w) > 2 and not any(c.isdigit() for c in w)]
    return {next((k for k, starts in CONCEPTS.items() if w.startswith(starts)), w[:5]): 1.0 for w in words}


def similar(a: str, b: str) -> float:
    """How close two texts are in meaning, 0 to 1: cosine similarity of toy embeddings."""
    x, y = _vector(a), _vector(b)
    size = (len(x) * len(y)) ** 0.5
    return round(len(x.keys() & y.keys()) / size, 3) if size else 0.0


def ask(search, question: str, docs: list[dict]) -> dict:
    try:
        found = search(question, copy.deepcopy(docs))
        found = None if found is None or isinstance(found, (str, dict)) else list(found)
    except Exception as exc:
        return {"chunks": [], "context": "", "error": describe(exc)}
    if found is None or not all(isinstance(c, str) for c in found):
        return {"chunks": [], "context": "", "error": {"line": None, "text": "search ma zwrócić listę stringów, czyli samych fragmentów tekstu."}}
    return {"chunks": found[:12], "context": "\n".join(found)[:CONTEXT], "error": None}


def play(code: str, questions: list[str], docs: list[dict]) -> dict:
    printed, answers = io.StringIO(), []
    with contextlib.redirect_stdout(printed):
        try:
            space = Machine({"similar": similar}, __name__="maszyna")
            exec(compile(code, FILE, "exec"), space)
            search = space["search"]
        except Exception as exc:
            return {"error": describe(exc), "answers": [], "printed": printed.getvalue()[-1200:]}
        answers = [ask(search, q, docs) for q in questions]
    return {"error": None, "answers": answers, "printed": printed.getvalue()[-1200:]}


if __name__ == "__main__":
    job = json.loads(sys.stdin.read())
    print(json.dumps(play(job["code"], job["questions"], job["docs"]), ensure_ascii=False))
