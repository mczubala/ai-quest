"""The street as data: tasks on terminals and the player's own script, both run on a snapshot of the live city.

A task passes when the player's code asks for the same things as `solution.py`, on the street and on a second,
made-up street, so an answer typed in by hand does not count.
"""

import json
import random
import subprocess
import sys
import tempfile
import tomllib
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path

from . import sandbox, state
from .game import Game, LevelSave, Refused
from .levels import check_also, code_lines
from .missions import ROOT

TASKS = ROOT / "street"
PRIZE = 120
TIMEOUT = 5
BASIC_TOOLS = ["mark", "honk"]
STARTER = '# cars, people i cassettes to dane z ulicy z tej chwili\nmark([c for c in cars if c["distance"] < 40])\n'


@dataclass(frozen=True)
class Task:
    id: str
    title: str
    goal: str
    fail_tip: str
    hint: str
    learned: str
    lesson: str
    example: str
    csharp: str
    data: list[str]  # which lists the panel shows a sample of
    skills: dict[str, int]
    dir: Path
    gets: str = ""  # what the code works on, in one line
    gives: str = ""  # what it has to do with it
    same: tuple[str, ...] = ()  # items equal in these fields are interchangeable: two cars with one speed
    unlocks: str = ""  # a tool the player may use in their own script afterwards

    @property
    def code(self) -> str:
        return (self.dir / "code.py").read_text()

    @property
    def solution(self) -> str:
        return (self.dir / "solution.py").read_text()


def load_tasks() -> dict[str, Task]:
    return {p.parent.name: Task(id=p.parent.name, dir=p.parent, **tomllib.loads(p.read_text())) for p in sorted(TASKS.glob("*/task.toml"))}


def other_street(seed: int = 9) -> dict:
    """A street nobody has seen, with every case the tasks talk about."""
    dice = random.Random(seed)
    colors = ["red", "blue", "green", "beige", "navy", "purple"]
    cars = [{"id": f"car:{100 + i}", "plate": f"ZZ-{700 + i}", "color": colors[i % 6], "speed": 0 if i % 4 == 1 else round(11 + i * 3.7, 1),
             "distance": round(14 + i * 9.3, 1), "patrol": i == 7} for i in range(12)]
    says = ["Szlaban znowu stoi otworem.", "Biały DOSTAWCZAK jechał pod prąd.", "BRAMA trzasnęła mi przed nosem.", "Mokro mi w butach.", "Zauważyłem coś nad parkiem.",
            "W barze skończyła się zupa.", "Ta brama ma swoje humory."]
    people = [{"id": f"ped:{100 + i}", "name": f"Ktoś {i}", "says": s, "distance": round(9 + i * 6.1, 1)} for i, s in enumerate(says)]
    cassettes = [{"id": f"tape:{100 + i}", "distance": d} for i, d in enumerate([88.5, 31.2, 140.0, 57.9])]
    for row in (cars, people, cassettes):
        dice.shuffle(row)
    replies = [json.dumps(r) for r in ({"tool": "honk", "plate": "ZZ-703"}, {"tool": "erase_logs", "plate": "ZZ-704"}, {"tool": "stop", "plate": "ZZ-701"})]
    return {"cars": cars, "people": people, "cassettes": cassettes, "replies": replies}


def run(world: dict, code: str, tools: list[str]) -> dict:
    job = json.dumps({"world": world, "code": code, "tools": tools})
    with tempfile.TemporaryDirectory() as tmp:
        try:
            out = sandbox.run_player([sys.executable, "-m", "quest.play_street"], Path(tmp), stdin=job, timeout=TIMEOUT)
            return json.loads(out.stdout.splitlines()[-1])
        except subprocess.TimeoutExpired:
            text = "Skrypt się zawiesił. Pewnie pętla, która nigdy się nie kończy."
        except (IndexError, json.JSONDecodeError):
            text = "Skrypt nagle się wyłączył."
    return {"actions": [], "printed": "", "value": None, "error": {"line": None, "text": text}}


def all_tools() -> list[str]:
    return [*BASIC_TOOLS, *(t.unlocks for t in load_tasks().values() if t.unlocks)]


def _unlocked(game: Game) -> list[str]:
    return [*BASIC_TOOLS, *(t.unlocks for t in load_tasks().values() if t.unlocks and game.street.get(t.id, LevelSave()).stars)]


def _asked(task: Task, result: dict, world: dict) -> Counter:
    """What the code asked for. With `task.same` a tie may be settled either way."""
    items = {item["id"]: item for name in ("cars", "people", "cassettes") for item in world.get(name, [])}
    return Counter((tool, tuple(items[id_][field] for field in task.same) or id_) for tool, id_ in result["actions"])


def judge(task: Task, code: str, world: dict) -> dict:
    """Runs the player's code and the reference on both streets at the same time."""
    tools, other = all_tools(), other_street()
    with ThreadPoolExecutor(max_workers=4) as pool:
        mine, right, hidden, wanted = pool.map(lambda job: run(*job, tools), [(world, code), (world, task.solution), (other, code), (other, task.solution)])
    if right["error"] and not hidden["error"]:  # nothing to find on the street right now: the other one decides
        mine = mine | {"error": None}
    asked, expected, verdict = _asked(task, mine, world), _asked(task, right, world), ""
    if not mine["error"] and not right["error"] and asked != expected:
        verdict = f"Brakuje: {(expected - asked).total()}. Niepotrzebnie: {(asked - expected).total()}."
    elif not mine["error"] and (hidden["error"] or _asked(task, hidden, other) != _asked(task, wanted, other)):
        verdict = "Tu zadziałało, ale na innej ulicy już nie." + (f" {hidden['error']['text']}" if hidden["error"] else " Kod ma liczyć na danych, nie na tym, co akurat widać.")
    return mine | {"passed": not mine["error"] and not verdict, "verdict": verdict}


def view() -> dict:
    game = Game.load()
    listed = []
    for task in load_tasks().values():
        saved = game.street.get(task.id, LevelSave())
        listed.append({k: getattr(task, k) for k in ("id", "title", "goal", "learned", "lesson", "example", "csharp", "data", "unlocks", "gets", "gives")}
                      | {"done": bool(saved.stars), "code": saved.code or task.code})
    return {"tasks": listed, "tools": _unlocked(game), "script": game.street_script or STARTER}


def attempt(task_id: str, code: str, world: dict) -> dict:
    tasks, game = load_tasks(), Game.load()
    if task_id not in tasks:
        raise Refused("Ten terminal nic już nie wyświetla.")
    saved = game.street.setdefault(task_id, LevelSave())
    result = judge(tasks[task_id], code, world)
    saved.code, saved.runs = code, saved.runs + 1
    prize = 0
    if result["passed"] and not saved.stars:
        saved.stars = 1
        prize = PRIZE // 2 if saved.peeked else PRIZE
        game.collect()
        game.coins += prize
    game.played_today()
    game.store()
    state.log("street_task", task=task_id, passed=result["passed"], run=saved.runs, error=(result["error"] or {}).get("text"))
    return result | {"coins": prize}


def script(code: str, world: dict) -> dict:
    """The player's own script, run from the street with one key."""
    game = Game.load()
    result = run(world, code, _unlocked(game))
    locked = next((t for t in load_tasks().values() if t.unlocks and result["error"] and f"name '{t.unlocks}' is not" in result["error"]["text"]), None)
    if locked:
        result["error"]["text"] = f"{locked.unlocks} dostaniesz za terminal „{locked.title}”."
    if not result["error"] and code != game.street_script:
        game.street_script = code
        game.store()
        state.log("street_script", lines=code_lines(code))
    return result


def hint(task_id: str, number: int) -> dict:
    task, game = load_tasks()[task_id], Game.load()
    if number in (0, 1):
        return {"hint": (task.fail_tip, task.hint)[number]}
    game.street.setdefault(task_id, LevelSave()).peeked = True
    game.store()
    return {"solution": task.solution}


def check_task(task: Task) -> str | None:
    if len(task.goal) > 120 or len(task.lesson) > 300 or code_lines(task.solution) > 10:
        return "za długo: goal do 120 znaków, lesson do 300, solution.py do 10 linii"
    if not task.gets or not task.gives:
        return "brakuje gets albo gives: gracz ma wiedzieć, na czym pracuje kod i co ma zrobić"
    if unknown := set(task.skills) - set(tomllib.loads((ROOT / "gm/skill_map.toml").read_text())):
        return f"umiejętności spoza gm/skill_map.toml: {unknown}"
    solved = run(other_street(), task.solution, all_tools())
    if solved["error"] or not solved["actions"]:
        return f"solution.py nic nie robi: {solved['error']}"
    if judge(task, task.code, other_street(4))["passed"]:
        return "code.py od razu przechodzi, nie ma czego robić"
    if not (result := judge(task, task.solution, other_street(4)))["passed"]:
        return f"solution.py nie przechodzi: {result}"
    return check_also(task.dir, lambda code: judge(task, code, other_street(4))["passed"])
