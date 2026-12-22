"""The city: hacks that change the streets. Same folders as factory levels, but with a dry run and a deploy.

A dry run shows only the first cases. A deploy runs all of them, and a failed one puts the player on the run.
What the fixed device then does in the streets lives in quest/web/city.js.
"""

from datetime import date

from . import state
from .game import Game, LevelSave, Refused
from .levels import Level, check_level, load_levels, run_level
from .missions import ROOT

HACKS = ROOT / "city"
PRIZE = 500
FINE = 50
CASSETTES = 10
CASSETTE_PRIZE = 40


def load_hacks() -> dict[str, Level]:
    return load_levels(HACKS)


def _open(game: Game, hacks: dict[str, Level]) -> str | None:
    """Hacks come one at a time. The next one starts when the previous is deployed."""
    return next((k for k in hacks if not game.city.get(k, LevelSave()).stars), None)


def _hack(game: Game, hack_id: str) -> tuple[Level, LevelSave]:
    hacks = load_hacks()
    if hack_id not in hacks or (hack_id != _open(game, hacks) and not game.city.get(hack_id, LevelSave()).stars):
        raise Refused("Nikt jeszcze nie dzwonił w tej sprawie.")
    return hacks[hack_id], game.city.setdefault(hack_id, LevelSave())


def view() -> dict:
    game, hacks = Game.load(), load_hacks()
    game.collect()
    game.store()
    current = _open(game, hacks)
    listed = []
    for hack in hacks.values():
        saved = game.city.get(hack.id, LevelSave())
        entry = {"id": hack.id, "title": hack.title, "learned": hack.learned, "done": bool(saved.stars)}
        if saved.stars or hack.id == current:
            entry |= {"call": hack.call, "goal": hack.goal, "lesson": hack.lesson, "example": hack.example, "csharp": hack.csharp,
                      "code": saved.code or hack.code, "starter": hack.code, "samples": hack.samples, "bins": hack.bins,
                      "log": hack.log if saved.stars else ""}
        listed.append(entry)
    return {"hacks": listed, "current": current, "coins": int(game.coins), "cassettes": game.cassettes, "cassette_count": CASSETTES}


def _report(hack: Level, code: str, only: int | None = None) -> dict:
    report = run_level(hack, code)
    events = report["events"][:only]
    return {"error": report["error"], "printed": report["printed"], "total": len(report["events"]),
            "cases": [{k: e[k] for k in ("label", "bin", "expected", "note", "ok")} for e in events],
            "passed": report["passed"] if only is None else not report["error"] and all(e["ok"] for e in events)}


def _played(game: Game) -> None:
    if (today := date.today().isoformat()) not in game.play_days:
        game.play_days.append(today)


def dry_run(hack_id: str, code: str) -> dict:
    game = Game.load()
    hack, saved = _hack(game, hack_id)
    saved.code = code
    _played(game)
    game.store()
    report = _report(hack, code, hack.samples)
    state.log("city_test", hack=hack_id, passed=report["passed"])
    return report


def deploy(hack_id: str, code: str) -> dict:
    game = Game.load()
    hack, saved = _hack(game, hack_id)
    report = _report(hack, code)
    saved.code, saved.runs = code, saved.runs + 1
    prize = 0
    if report["passed"] and not saved.stars:
        saved.stars = 1
        prize = PRIZE // 2 if saved.peeked else PRIZE
        game.collect()
        game.coins += prize
    _played(game)
    game.store()
    state.log("city_deploy", hack=hack_id, passed=report["passed"], run=saved.runs)
    return report | {"coins": prize, "log": hack.log if saved.stars else ""}


def hint(hack_id: str, number: int) -> dict:
    game = Game.load()
    hack, saved = _hack(game, hack_id)
    hints = (hack.fail_tip, hack.hint)
    if 0 <= number < len(hints):
        return {"hint": hints[number]}
    saved.peeked = True
    game.store()
    state.log("city_peek", hack=hack_id)
    return {"solution": hack.solution}


def caught() -> dict:
    game = Game.load()
    game.collect()
    fine = min(FINE, int(game.coins))
    game.coins -= fine
    game.store()
    state.log("city_caught")
    return {"coins": -fine}


def cassette(number: int) -> dict:
    game = Game.load()
    if number not in range(CASSETTES) or number in game.cassettes:
        raise Refused("Tej kasety już tu nie ma.")
    game.cassettes.append(number)
    game.collect()
    game.coins += CASSETTE_PRIZE
    game.store()
    return {"coins": CASSETTE_PRIZE}


def check_hack(hack: Level) -> str | None:
    if problem := check_level(hack):
        return problem
    total = len(run_level(hack, hack.solution)["events"])
    if not hack.call or not 0 < hack.samples < total:
        return "hak potrzebuje rozmowy (call) i mniej przypadków w teście (samples) niż na produkcji"
    if _report(hack, hack.code, hack.samples)["passed"]:
        return "usterki nie widać w teście, a gracz ma ją zobaczyć przed wdrożeniem"
    return None
