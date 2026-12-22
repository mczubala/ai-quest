"""The city: hacks that change the streets. Same folders as factory levels, but with a dry run and a deploy.

A dry run shows only the first cases. A deploy runs all of them, and a failed one puts the player on the run.
What the fixed device then does in the streets lives in quest/web/city.js.

Once every hack is deployed, outages (outages/<id>) send new data to a device, and the player repairs their own code.
"""

from functools import cache

from . import state
from .game import GARAGE, Game, LevelSave, Refused
from .levels import Level, check_level, load_levels, run_level
from .missions import ROOT

HACKS = ROOT / "city"
OUTAGES = ROOT / "outages"
PRIZE = 500
OUTAGE_PRIZE = 250
FINE = 50
CASSETTES = 10
CASSETTE_PRIZE = 40


def load_hacks() -> dict[str, Level]:
    return load_levels(HACKS)


def load_outages() -> dict[str, Level]:
    return load_levels(OUTAGES)


def _open(game: Game, hacks: dict[str, Level]) -> str | None:
    """Hacks come one at a time. The next one starts when the previous is deployed."""
    return next((k for k in hacks if not game.city.get(k, LevelSave()).stars), None)


def _outage(game: Game, hacks: dict[str, Level]) -> Level | None:
    """The next thing to break. Nothing breaks until the whole district runs on the player's code."""
    if _open(game, hacks):
        return None
    return next((o for k, o in load_outages().items() if not game.city.get(k, LevelSave()).stars), None)


def _hack(game: Game, hack_id: str) -> tuple[Level, LevelSave]:
    hacks = load_hacks()
    outage = _outage(game, hacks)
    if outage and hack_id == outage.id:
        return outage, game.city.setdefault(hack_id, LevelSave())
    if hack_id not in hacks or (hack_id != _open(game, hacks) and not game.city.get(hack_id, LevelSave()).stars):
        raise Refused("Nikt jeszcze nie dzwonił w tej sprawie.")
    return hacks[hack_id], game.city.setdefault(hack_id, LevelSave())


def _shown(hack: Level) -> dict:
    shown = {k: getattr(hack, k) for k in ("call", "goal", "gets", "gives", "lesson", "example", "csharp", "samples", "bins")}
    return shown | {"wanted": _wanted(hack.id, bool(hack.hack))}


@cache
def _wanted(hack_id: str, is_outage: bool) -> list[dict]:
    """What the cases of a dry run should give, so that the player sees them before writing any code."""
    hack = (load_outages() if is_outage else load_hacks())[hack_id]
    return [{k: e[k] for k in ("label", "expected")} for e in run_level(hack, hack.solution)["events"][:hack.samples]]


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
            entry |= _shown(hack) | {"code": saved.code or hack.code, "starter": hack.code,
                                     "log": hack.log if saved.stars else ""}
        listed.append(entry)
    if outage := _outage(game, hacks):
        mine = game.city[outage.hack].code or hacks[outage.hack].solution
        saved = game.city.get(outage.id, LevelSave())
        broken = _shown(outage) | {"id": outage.id, "title": outage.title, "hack": outage.hack, "learned": outage.learned,
                                   "done": False, "code": saved.code or mine, "starter": mine, "log": ""}
    return {"hacks": listed, "current": current, "outage": broken if outage else None, "courier_best": game.courier_best, "coins": int(game.coins), "cassettes": game.cassettes, "cassette_count": CASSETTES,
            "warmups": game.warmups(), "garage": [{"id": k, "name": n, "does": d, "price": p, "owned": k in game.garage} for k, (n, d, p) in GARAGE.items()]}


def _report(hack: Level, code: str, only: int | None = None) -> dict:
    report = run_level(hack, code)
    events = report["events"][:only]
    return {"error": report["error"], "printed": report["printed"], "total": len(report["events"]),
            "cases": [{k: e[k] for k in ("label", "bin", "expected", "note", "ok")} for e in events],
            "passed": report["passed"] if only is None else not report["error"] and all(e["ok"] for e in events)}


def dry_run(hack_id: str, code: str) -> dict:
    game = Game.load()
    hack, saved = _hack(game, hack_id)
    saved.code = code
    game.played_today()
    game.store()
    report = _report(hack, code, hack.samples)
    state.log("city_test", hack=hack_id, passed=report["passed"], error=(report["error"] or {}).get("text"))
    return report


def deploy(hack_id: str, code: str) -> dict:
    game = Game.load()
    hack, saved = _hack(game, hack_id)
    report = _report(hack, code)
    saved.code, saved.runs = code, saved.runs + 1
    prize = 0
    if report["passed"] and not saved.stars:
        saved.stars = 1
        prize = (OUTAGE_PRIZE if hack.hack else PRIZE) // (2 if saved.peeked else 1)
        game.collect()
        game.coins += prize
        if hack.hack:
            game.city[hack.hack].code = code  # the device now runs the repaired version
    game.played_today()
    game.store()
    state.log("city_deploy", hack=hack_id, passed=report["passed"], run=saved.runs, error=(report["error"] or {}).get("text"))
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


def delivery(streak: int) -> dict:
    """A courier run on time. Pays little next to a hack: driving is the break, code is the job."""
    game = Game.load()
    coins = 20 + 10 * max(0, min(streak, 5))
    game.collect()
    game.coins += coins
    game.courier_best = max(game.courier_best, streak + 1)
    game.played_today()
    game.store()
    state.log("city_delivery", streak=streak)
    return {"coins": coins, "best": game.courier_best}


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


def check_outage(outage: Level) -> str | None:
    """`code.py` stands for what the player has deployed by then, so it must pass everything before this outage."""
    if outage.hack not in load_hacks():
        return f"nie ma haka {outage.hack!r}"
    if problem := check_hack(outage):
        return problem
    before = [load_hacks()[outage.hack], *(o for o in load_outages().values() if o.hack == outage.hack and o.id < outage.id)]
    for code, name in ((outage.code, "code.py"), (outage.solution, "solution.py")):
        if failed := next((b.id for b in before if not run_level(b, code)["passed"]), None):
            return f"{name} psuje to, co działało w {failed}"
    return None
