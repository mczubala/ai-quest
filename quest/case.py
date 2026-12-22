"""The interrogation: a case solved with the player's own retrieval.

Evidence lies in the streets. An informant answers questions, but reads only what the player's search() puts in
front of it. The eval shows which questions it can answer. The interrogation asks other questions, and there a miss
looks like any other answer: the player has to check the source before accusing anybody.
"""

import json
import re
import subprocess
import sys
import tempfile
import tomllib
from pathlib import Path

from . import sandbox, state
from .city import load_hacks
from .game import Game, LevelSave, Refused
from .levels import check_also
from .missions import ROOT
from .play_case import CONTEXT

FOLDER = ROOT / "case"
INFORMANT = (9.5, 4.5)  # behind the bar, in tiles
TIMEOUT = 8
STARS = (0, 0.7, 1.0)  # share of the interrogation answered from the right evidence
PRIZE = 250  # per star
PENALTY = 50
KEEP = 20
SKILLS = {"evals": 1, "ml": 1}  # per star, for the game master's report
SUSPECTS = {"Czapla": "gość hotelu", "Wrona": "elektryk, dawniej Zakład 9", "Sokół": "nocna zmiana w Zakładzie", "Dudek": "kurier"}
CULPRIT = "Czapla"

KINDS = {  # in the order the player should meet them: what to think about, the code
    "rank": ("search bierze pierwsze dokumenty z brzegu. Posortuj je po similarity do pytania, od najwyższego.",
             "sorted(chunks, key=lambda c: similar(question, c), reverse=True)[:3]"),
    "chunk": (f"Informator czyta tylko pierwsze {CONTEXT} znaków, a cały dokument jest dłuższy. Potnij tekst na zdania i oddaj same najlepsze (chunking).",
              'chunks += d["text"].split(". ")'),
    "old": ("Model dostał fakt z innej nocy. Pytania dotyczą nocy 14, więc odrzuć resztę po d[\"night\"], zanim zaczniesz szukać (metadata filter).",
            'if d["night"] == 14:'),
    "window": ("Jedno zdanie nie wystarcza: odpowiedź jest w następnym. Tnij na pary sąsiednich zdań, które na siebie zachodzą (overlap).",
               'parts = d["text"].split(". ")\nchunks += [parts[i] + ". " + parts[i + 1] for i in range(len(parts) - 1)]'),
    "code": ("Embeddings nie rozróżniają tablic takich jak BN-4140. Dodaj punkt za dosłowne trafienie numeru w tekście (hybrid search).",
             'codes = [w.strip("?") for w in question.split() if "-" in w]\nsimilar(question, c) + sum(code in c for code in codes)'),
}


def evidence() -> list[dict]:
    return tomllib.loads((FOLDER / "evidence.toml").read_text())["doc"]


def questions(part: str) -> list[dict]:
    return tomllib.loads((FOLDER / "questions.toml").read_text())[part]


def _code(name: str) -> str:
    return (FOLDER / name).read_text()


def _plain(text: str) -> str:
    """Case, punctuation and line breaks do not matter: the player may cut and clean the text their own way."""
    return " ".join(re.findall(r"\w+", text.lower()))


def _knows(question: dict, context: str) -> bool:
    seen = _plain(context)
    return all(_plain(n) in seen for n in question["need"]) and not any(_plain(t) in seen for t in question.get("trap", []))


def ask(code: str, asked: list[dict]) -> dict:
    """Runs search() on every question. Each answer says what the model read, from which documents, and if it was enough."""
    docs = [{k: d[k] for k in ("title", "night", "text")} for d in evidence()]
    job = json.dumps({"code": code, "questions": [q["ask"] for q in asked], "docs": docs})
    with tempfile.TemporaryDirectory() as tmp:
        try:
            out = sandbox.run_player([sys.executable, "-m", "quest.play_case"], Path(tmp), stdin=job, timeout=TIMEOUT)
            report = json.loads(out.stdout.splitlines()[-1])
        except subprocess.TimeoutExpired:
            return _broken("Szukanie się zawiesiło. Pewnie pętla, która nigdy się nie kończy.")
        except (IndexError, json.JSONDecodeError):
            return _broken("Szukanie nagle się wyłączyło.")
    texts = [_plain(d["text"]) for d in docs]
    for q, a in zip(asked, report["answers"]):
        starts = [_plain(c)[:40] for c in a["chunks"] if _plain(c)]
        a["sources"] = sorted({i for s in starts for i, text in enumerate(texts) if s in text})
        a["ok"] = not a["error"] and _knows(q, a["context"])
    report["error"] = report["error"] or next((a["error"] for a in report["answers"] if a["error"]), None)
    return report


def _broken(text: str) -> dict:
    return {"error": {"line": None, "text": text}, "answers": [], "printed": ""}


def _open(game: Game) -> bool:
    return all(game.city.get(k, LevelSave()).stars for k in load_hacks())


def _enter(*, complete: bool = True) -> Game:
    game = Game.load()
    if not _open(game):
        raise Refused("Najpierw uruchom całą dzielnicę: bramę, światła i drony.")
    if complete and len(game.case.found) < len(evidence()):
        raise Refused("Brakuje dowodów. Informator nie ma czego czytać.")
    return game


def view() -> dict:
    game = Game.load()
    mine = game.case
    return {"open": _open(game), "started": mine.started, "spot": INFORMANT, "context": CONTEXT, "code": mine.code or _code("code.py"),
            "evidence": [{"at": d["at"], "title": d["title"], "night": d["night"], "text": d["text"]} if i in mine.found else {"at": d["at"]}
                         for i, d in enumerate(evidence())],
            "found": mine.found, "versions": mine.versions, "asked": mine.asked, "solved": mine.solved, "stars": mine.stars,
            "suspects": SUSPECTS, "cleared": mine.cleared}


def start() -> dict:
    game = _enter(complete=False)
    game.case.started = True
    game.played_today()
    game.store()
    state.log("case_start")
    return view()


def pick(number: int) -> dict:
    game = _enter(complete=False)
    if not game.case.started or number not in range(len(evidence())):
        raise Refused("Tu nic nie ma.")
    if number not in game.case.found:
        game.case.found.append(number)
        game.store()
    return view()


def evaluate(code: str) -> dict:
    game, dev = _enter(), questions("dev")
    report = ask(code, dev)
    score = sum(a["ok"] for a in report["answers"])
    game.case.code = code
    game.played_today()
    if report["answers"] and not report["error"]:
        game.case.versions = [*game.case.versions, score][-KEEP:]
    game.store()
    state.log("case_eval", score=score, total=len(dev), error=bool(report["error"]))
    missed = [(list(KINDS).index(q["kind"]), i) for i, (q, a) in enumerate(zip(dev, report["answers"])) if not a["ok"]]
    show = min(missed)[1] if missed else None
    failed = dev[show]["kind"] if missed else None
    return {"error": report["error"], "printed": report["printed"], "score": score, "total": len(dev), "versions": game.case.versions,
            "failed": failed, "show": show, "tip": KINDS[failed][0] if failed else "", "line": KINDS[failed][1] if failed else "",
            "cases": [{"ask": q["ask"], "passed": a["ok"], "context": a["context"], "sources": a["sources"]} for q, a in zip(dev, report["answers"])]}


def interrogate(code: str) -> dict:
    """Production: every question gets an answer, and nobody says which ones are made up."""
    game, key = _enter(), questions("key")
    report = ask(code, key)
    mine, prize = game.case, 0
    mine.code = code
    if not report["error"]:
        mine.asked, mine.key_score = True, sum(a["ok"] for a in report["answers"])
        if mine.solved:
            prize = _pay(game)
    game.played_today()
    game.store()
    state.log("case_interrogation", score=mine.key_score, error=bool(report["error"]))
    return {"error": report["error"], "coins": prize, "stars": mine.stars, "score": mine.key_score if mine.solved else None, "total": len(key),
            "answers": [] if report["error"] else [{"ask": q["ask"], "answer": q["answer"] if a["ok"] else q["lie"], "context": a["context"], "sources": a["sources"]}
                                                   for q, a in zip(key, report["answers"])]}


def _pay(game: Game) -> int:
    mine = game.case
    share = mine.key_score / len(questions("key"))
    stars = sum(share >= need for need in STARS)
    prize = max(0, stars - mine.stars) * PRIZE // (2 if mine.peeked else 1) // (1 + len(mine.cleared))
    mine.stars = max(mine.stars, stars)
    game.collect()
    game.coins += prize
    return prize


def accuse(name: str) -> dict:
    game = _enter()
    mine = game.case
    if mine.solved:
        raise Refused("Sprawa jest już zamknięta.")
    if not mine.asked:
        raise Refused("Najpierw przesłuchanie. Nie oskarżaj nikogo bez dowodów.")
    if name not in SUSPECTS:
        raise Refused("Nie ma takiej osoby w tej sprawie.")
    state.log("case_accusation", name=name, right=name == CULPRIT)
    if name != CULPRIT:
        if name not in mine.cleared:
            mine.cleared.append(name)
        mine.asked = False  # guessing down the list costs a new interrogation each time
        game.collect()
        lost = min(PENALTY, int(game.coins))
        game.coins -= lost
        game.store()
        return {"right": False, "coins": -lost, "stars": 0}
    mine.solved = True
    prize = _pay(game)
    game.played_today()
    game.store()
    return {"right": True, "coins": prize, "stars": mine.stars, "score": mine.key_score, "total": len(questions("key"))}


def peek() -> dict:
    game = _enter()
    game.case.peeked = True
    game.store()
    state.log("case_peek")
    return {"solution": _code("solution.py")}


# ---------- quality gate ----------

def check_case() -> str | None:
    docs = _plain(" ".join(d["text"] for d in evidence()))
    everything = [*questions("dev"), *questions("key")]
    if lost := [t for q in everything for t in [*q["need"], *q.get("trap", [])] if _plain(t) not in docs]:
        return f"tego nie ma w dowodach: {lost}"
    if unknown := {q["kind"] for q in everything} - set(KINDS):
        return f"nieznany rodzaj pytania: {unknown}"

    def score(code: str, part: list[dict]) -> int:
        return sum(a["ok"] for a in ask(code, part)["answers"])

    if score(_code("code.py"), everything) > len(everything) // 3:
        return "code.py od razu odpowiada na większość pytań"
    if (got := score(_code("solution.py"), everything)) < len(everything):
        return f"solution.py odpowiada na {got} z {len(everything)} pytań"
    return check_also(FOLDER, lambda code: score(code, everything) == len(everything))
