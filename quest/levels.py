"""Factory levels: every level is a folder levels/<id>/ with level.toml, code.py, solution.py and world.py."""

import json
import re
import subprocess
import sys
import tempfile
import tomllib
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from . import sandbox
from .missions import ROOT

LEVELS = ROOT / "levels"
TIMEOUT = 6


@dataclass(frozen=True)
class Level:
    id: str
    title: str
    goal: str  # one sentence: what should happen
    fail_tip: str  # shown after the second failed run, or on demand (right away on the first level)
    hint: str  # names the construct, shown on demand
    log: str  # diary entry the player recovers by fixing this machine
    learned: str  # name of the new skill
    lesson: str  # plain explanation of the one new thing
    example: str  # shows it on different data, so it does not give the answer away
    csharp: str  # the same idea in the language the player already knows
    bins: dict[str, str]  # bin name returned by code -> label on the box
    skills: dict[str, int]
    dir: Path
    call: tuple[str, ...] = ()  # city only: what the voice on the phone says
    samples: int = 0  # city only: how many cases a dry run shows, the rest wait in production
    gets: str = ""  # what the function receives, in one line
    gives: str = ""  # what it has to return
    hack: str = ""  # outages only: the hack whose deployed code meets new data

    @property
    def code(self) -> str:
        return (self.dir / "code.py").read_text()

    @property
    def solution(self) -> str:
        return (self.dir / "solution.py").read_text()

    @property
    def par(self) -> int:
        return code_lines(self.solution)


def load_levels(folder: Path = LEVELS) -> dict[str, Level]:
    levels = {}
    for path in sorted(folder.glob("*/level.toml")):
        data = tomllib.loads(path.read_text())
        levels[path.parent.name] = Level(id=path.parent.name, dir=path.parent, **data)
    return levels


def code_lines(code: str) -> int:
    return sum(1 for line in code.splitlines() if line.strip() and not line.strip().startswith("#"))


def failure(text: str, line: int | None = None) -> dict:
    return {"events": [], "passed": False, "good": 0, "message": "", "meter": {}, "printed": "",
            "error": {"line": line, "text": text}, "steps": []}


def run_level(level: Level, code: str) -> dict:
    cmd = [sys.executable, "-m", "quest.play_level", str(level.dir)]
    with tempfile.TemporaryDirectory() as tmp:
        try:
            out = sandbox.run_player(cmd, Path(tmp), stdin=code, timeout=TIMEOUT)
        except subprocess.TimeoutExpired:
            return failure("Maszyna się zawiesiła. Pewnie pętla, która nigdy się nie kończy.")
    try:
        return json.loads(out.stdout.splitlines()[-1])
    except (IndexError, json.JSONDecodeError):
        return failure(f"Maszyna nagle się wyłączyła. {out.stderr.strip()[-300:]}")


def check_also(folder: Path, passes: Callable[[str], bool]) -> str | None:
    """`also/` holds other correct ways to solve the task. All must pass, so the judge cannot insist on ours."""
    others = sorted((folder / "also").glob("*.py"))
    if not others:
        return "brakuje also/*.py: innego poprawnego rozwiązania, które też ma przejść"
    if rejected := [p.name for p in others if not passes(p.read_text())]:
        return f"poprawny kod nie przechodzi: also/{', also/'.join(rejected)}"
    return None


def check_level(level: Level) -> str | None:
    """Quality gate for one level. Returns the problem, or None when the level is playable."""
    if level.call:  # the city: code opens in a side panel with room for more, and cases are a list, not crates
        if len(level.goal) > 120 or len(level.lesson) > 300 or len(level.log) > 220 or code_lines(level.code) > 16:
            return "za długo: goal do 120 znaków, lesson do 300, log do 220, code.py do 16 linii"
    elif len(level.bins) > 3 or max(map(len, level.bins.values())) > 16:
        return "na ekranie mieszczą się 3 skrzynki z nazwami do 16 znaków"
    elif len(level.goal) > 90 or len(level.lesson) > 220 or len(level.log) > 220 or code_lines(level.code) > 9:
        return "za długo: goal do 90 znaków, lesson i log do 220, code.py do 9 linii"
    if not level.gets or not level.gives:
        return "brakuje gets albo gives: gracz ma wiedzieć, co funkcja dostaje i co zwraca"
    if unknown := set(level.skills) - set(tomllib.loads((ROOT / "gm/skill_map.toml").read_text())):
        return f"umiejętności spoza gm/skill_map.toml: {unknown}"
    start, solved = run_level(level, level.code), run_level(level, level.solution)
    if start["passed"]:
        return "code.py od razu przechodzi, nie ma czego naprawiać"
    if start["error"]:
        return f"code.py nie rusza, a gracz ma najpierw zobaczyć działającą taśmę: {start['error']['text']}"
    if not solved["passed"]:
        return f"solution.py nie przechodzi: {solved['error'] or [e for e in solved['events'] if not e['ok']]}"
    typed = set(re.findall(r'"[a-z]+"', level.solution))
    if not level.call and (secret := {b for b in level.bins if f'"{b}"' in typed and f'"{b}"' not in level.gives}):
        return f"gives nie podaje nazw skrzynek, które gracz ma wpisać: {secret}"
    if stray := {e["expected"] for e in solved["events"]} - set(level.bins):
        return f"world.py używa skrzynek spoza level.toml: {stray}"
    return check_also(level.dir, lambda code: run_level(level, code)["passed"])
