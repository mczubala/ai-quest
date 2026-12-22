"""Factory progress and economy: stars, coins, machines that keep earning, the shop and emergency mode."""

import json
import time
from dataclasses import asdict, dataclass, field
from datetime import date

from . import state
from .levels import Level, code_lines, load_levels, run_level

SAVE = state.STATE / "game.json"
COINS_PER_STAR = 100
COINS_PER_STAR_HOUR = 12
OFFLINE_CAP_HOURS = 8
SHOP_BONUS = 0.25
HARD_PRIZE = 300
HARD_PENALTY = 25
INCIDENT_DAYS = 3  # a machine fixed this long ago, never fixed in emergency mode, breaks down again
SHOP = {"lamps": ("Oświetlenie hali", 150), "fan": ("Wentylacja", 400), "tapes": ("Ściana taśm", 800),
        "cat": ("Miska dla kota", 1500), "radio": ("Nasłuch radiowy", 3000), "reactor": ("To pod podłogą", 6000)}
GARAGE = {  # name, what it does, price; the effects live in quest/web/city.js
    "tires": ("Opony deszczowe", "Auto trzyma się drogi na mokrym", 400),
    "neon": ("Neon pod podwoziem", "Nic nie daje. Wygląda", 500),
    "armor": ("Stalowa rama", "Zderzenia bolą o połowę mniej", 800),
    "turbo": ("Turbo", "Lepsze przyspieszenie i 15% szybciej", 1200),
    "scanner": ("Skaner patroli", "Pościg gubi trop 2 s szybciej", 1800),
}
# Machines that teach what a mission needs. They open together with the missions, out of order.
WARMUPS = {
    "note": ("05-f-string", "07-petla-for"),
    "guard": ("03-lista-in", "06-dict-get"),
    "drone": ("06-dict-get", "08-comprehension"),
    "case": ("07-petla-for", "09-rag-top-3"),
}


class Refused(Exception):
    """The player asked for something the rules do not allow."""


@dataclass
class LevelSave:
    code: str = ""
    runs: int = 0
    stars: int = 0
    peeked: bool = False
    hard: bool = False  # also fixed in emergency mode
    fixed_on: str = ""  # ISO date of the first win


@dataclass
class JobSave:
    """One job in the workshop (quest/workshop.py)."""
    done: bool = False
    peeked: bool = False
    runs: int = 0  # CI runs


@dataclass
class DroneSave:
    """The agent the player writes (quest/drone.py)."""
    code: str = ""
    released: str = ""  # the version that flies over the city
    stars: int = 0
    peeked: bool = False
    test_score: int = 0
    versions: list[int] = field(default_factory=list)  # dev set score of every eval, oldest first
    flights: list[bool] = field(default_factory=list)  # live missions of the released version
    flown_at: float = 0


@dataclass
class CaseSave:
    """The interrogation (quest/case.py)."""
    started: bool = False
    found: list[int] = field(default_factory=list)  # evidence picked up in the streets
    code: str = ""
    versions: list[int] = field(default_factory=list)  # eval scores, oldest first
    asked: bool = False  # interrogated since the last wrong accusation
    key_score: int = 0  # answers of the last interrogation that came from the right evidence
    cleared: list[str] = field(default_factory=list)  # accused by mistake
    solved: bool = False
    stars: int = 0
    peeked: bool = False


@dataclass
class RivalSave:
    """The rival drone (quest/rival.py). Its two parts are "note" (the attack) and "guard" (the defence)."""
    code: dict[str, str] = field(default_factory=dict)
    versions: dict[str, list[int]] = field(default_factory=dict)  # eval scores, oldest first
    peeked: list[str] = field(default_factory=list)
    landed: bool = False  # note() brought it down
    taken: bool = False  # and the player picked it up
    stars: int = 0  # for guard()


@dataclass
class Game:
    coins: float = 0
    levels: dict[str, LevelSave] = field(default_factory=dict)
    shop: list[str] = field(default_factory=list)
    play_days: list[str] = field(default_factory=list)
    paid_until: float = field(default_factory=time.time)
    jobs: dict[str, JobSave] = field(default_factory=dict)
    project_job: str = ""  # the job whose files are already in player/ora
    city: dict[str, LevelSave] = field(default_factory=dict)  # hacks in the city, one star when deployed
    cassettes: list[int] = field(default_factory=list)  # tapes found in the streets
    courier_best: int = 0  # longest run of deliveries on time
    street: dict[str, LevelSave] = field(default_factory=dict)  # terminal tasks, one star when solved
    street_script: str = ""  # the player's own script, run with one key
    drone: DroneSave = field(default_factory=DroneSave)
    case: CaseSave = field(default_factory=CaseSave)
    rival: RivalSave = field(default_factory=RivalSave)
    garage: list[str] = field(default_factory=list)  # car parts bought with energy

    @classmethod
    def load(cls) -> "Game":
        if not SAVE.exists():
            return cls()
        raw = json.loads(SAVE.read_text())
        raw["levels"] = {k: LevelSave(**v) for k, v in raw["levels"].items()}
        raw["street"] = {k: LevelSave(**v) for k, v in raw.get("street", {}).items()}
        raw["city"] = {k: LevelSave(**v) for k, v in raw.get("city", {}).items()}
        raw["jobs"] = {k: JobSave(**v) for k, v in raw.get("jobs", {}).items()}
        raw["drone"] = DroneSave(**raw.get("drone", {}))
        raw["case"] = CaseSave(**raw.get("case", {}))
        raw["rival"] = RivalSave(**raw.get("rival", {}))
        return cls(**raw)

    def store(self) -> None:
        SAVE.parent.mkdir(exist_ok=True)
        tmp = SAVE.with_suffix(".tmp")
        tmp.write_text(json.dumps(asdict(self), indent=2, ensure_ascii=False))
        tmp.replace(SAVE)

    def incident(self, today: date | None = None) -> str | None:
        """The oldest fix that broke down again. It stays broken until it is fixed in emergency mode."""
        today = today or date.today()
        due = [(s.fixed_on, k) for k, s in self.levels.items()
               if s.stars and not s.hard and s.fixed_on and (today - date.fromisoformat(s.fixed_on)).days >= INCIDENT_DAYS]
        return min(due)[1] if due else None

    @property
    def district_runs(self) -> bool:
        """Every hack is deployed. This opens the missions."""
        return all(self.city.get(k, LevelSave()).stars for k in load_levels(state.ROOT / "city"))

    def warmups(self) -> dict[str, list[dict]]:
        """For every mission, the machines the player should fix first and has not yet."""
        levels = load_levels()
        return {mission: [{"id": k, "title": levels[k].title, "learned": levels[k].learned} for k in needed
                          if k in levels and not self.levels.get(k, LevelSave()).stars] for mission, needed in WARMUPS.items()}

    @property
    def per_hour(self) -> float:
        broken = self.incident()
        stars = sum(s.stars + s.hard for k, s in self.levels.items() if k != broken)
        return stars * COINS_PER_STAR_HOUR * (1 + SHOP_BONUS * len(self.shop))

    def played_today(self) -> None:
        if (today := date.today().isoformat()) not in self.play_days:
            self.play_days.append(today)

    def collect(self) -> float:
        """Pay out what the machines earned since the last visit, at most OFFLINE_CAP_HOURS."""
        now = time.time()
        hours = min(max(now - self.paid_until, 0) / 3600, OFFLINE_CAP_HOURS)
        earned = hours * self.per_hour
        self.coins += earned
        self.paid_until = now
        return earned

    def unlocked(self, levels: dict[str, Level]) -> list[str]:
        """Finished levels, the first unfinished one, and the warm-ups for open missions."""
        ids = list(levels)
        first_open = next((i for i, k in enumerate(ids) if not self.levels.get(k, LevelSave()).stars), len(ids))
        early = {k for needed in WARMUPS.values() for k in needed} if self.district_runs else set()
        return ids[:first_open + 1] + [k for k in ids[first_open + 1:] if k in early or self.levels.get(k, LevelSave()).stars]


def _open_level(game: Game, levels: dict[str, Level], level_id: str) -> tuple[Level, LevelSave]:
    if level_id not in game.unlocked(levels):
        raise Refused("Ta maszyna jest jeszcze zamknięta.")
    return levels[level_id], game.levels.setdefault(level_id, LevelSave())


def view() -> dict:
    game, levels = Game.load(), load_levels()
    for saved in game.levels.values():  # saves from before incidents start their clock today
        if saved.stars and not saved.fixed_on:
            saved.fixed_on = date.today().isoformat()
    earned = game.collect()
    game.store()
    unlocked = game.unlocked(levels)
    incident = game.incident()
    incident = incident if incident in levels else None
    return {
        "coins": int(game.coins), "per_hour": round(game.per_hour), "earned": int(earned), "incident": incident,
        "shop": [{"id": k, "name": n, "price": p, "owned": k in game.shop} for k, (n, p) in SHOP.items()],
        "levels": [_level_view(lv, game.levels.get(lv.id, LevelSave()), lv.id in unlocked, lv.id == incident)
                   for lv in levels.values()],
    }


def _level_view(lv: Level, saved: LevelSave, is_open: bool, incident: bool = False) -> dict:
    base = {"id": lv.id, "title": lv.title, "learned": lv.learned, "stars": saved.stars, "hard": saved.hard,
            "open": is_open, "incident": incident}
    if not is_open:
        return base
    return base | {"goal": lv.goal, "gets": lv.gets, "gives": lv.gives, "fail_tip": lv.fail_tip, "hint": lv.hint, "lesson": lv.lesson, "example": lv.example,
                   "csharp": lv.csharp, "log": lv.log if saved.stars else "",
                   "bins": lv.bins, "starter": lv.code, "code": saved.code or lv.code, "runs": saved.runs, "par": lv.par}


def preview(level_id: str) -> dict:
    """Documents waiting on the belt, without spoiling where they go."""
    level, _ = _open_level(Game.load(), load_levels(), level_id)
    return {"events": [{"label": e["label"], "kind": e["kind"], "value": e["value"]} for e in run_level(level, level.solution)["events"]]}


def play(level_id: str, code: str) -> dict:
    game, levels = Game.load(), load_levels()
    level, _ = _open_level(game, levels, level_id)
    report = run_level(level, code)

    game.collect()
    saved = game.levels[level_id]
    saved.code, saved.runs = code, saved.runs + 1
    today = date.today().isoformat()
    game.played_today()
    report["stars"] = [report["passed"], report["passed"] and not saved.peeked, report["passed"] and code_lines(code) <= level.par]
    report["first_win"] = report["passed"] and not saved.stars
    if report["passed"] and not saved.fixed_on:
        saved.fixed_on = today
    gained = max(sum(report["stars"]) - saved.stars, 0)
    saved.stars += gained
    game.coins += gained * COINS_PER_STAR
    report["coins"] = gained * COINS_PER_STAR
    game.store()
    state.log("level_run", level=level_id, passed=report["passed"], run=saved.runs, stars=saved.stars, error=(report["error"] or {}).get("text"))
    return report


def play_hard(level_id: str, code: str) -> dict:
    """Emergency mode: a fixed machine breaks again. No help on the page, failures cost energy, one prize per level."""
    game, levels = Game.load(), load_levels()
    level, saved = _open_level(game, levels, level_id)
    if not saved.stars:
        raise Refused("Najpierw napraw tę maszynę w zwykłym trybie.")
    report = run_level(level, code)
    game.collect()
    change = -HARD_PENALTY if not report["passed"] else 0 if saved.hard else HARD_PRIZE
    saved.hard = saved.hard or report["passed"]
    change = max(change, -int(game.coins))
    game.coins += change
    report["coins"] = change
    game.store()
    state.log("level_hard", level=level_id, passed=report["passed"])
    return report


def peek(level_id: str) -> dict:
    game, levels = Game.load(), load_levels()
    level, saved = _open_level(game, levels, level_id)
    saved.peeked = True
    game.store()
    state.log("level_peek", level=level_id)
    return {"solution": level.solution}


def buy(item: str) -> dict:
    game = Game.load()
    game.collect()
    price, owned = (GARAGE[item][2], game.garage) if item in GARAGE else (SHOP[item][1], game.shop) if item in SHOP else (0, [item])
    if item in owned:
        raise Refused("Tego nie da się kupić.")
    if game.coins < price:
        raise Refused("Za mało energii.")
    game.coins -= price
    owned.append(item)
    game.store()
    state.log("bought", item=item)
    return {"coins": int(game.coins)}


def rate(level_id: str, rating: str) -> dict:
    if level_id not in load_levels() or rating not in ("fire", "meh", "boring"):
        raise Refused("Nieznana ocena.")
    state.append_feedback({"at": date.today().isoformat(), "mission": level_id, "rating": rating, "comment": ""})
    return {}
