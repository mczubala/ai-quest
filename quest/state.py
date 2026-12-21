"""Save file, telemetry log and the derived numbers shown on the status screen."""

import json
import tomllib
from dataclasses import asdict, dataclass, field
from datetime import date, datetime, timedelta
from pathlib import Path

from .missions import ROOT, Mission

STATE = ROOT / "state"
SAVE = STATE / "save.json"
TELEMETRY = STATE / "telemetry.jsonl"
FEEDBACK = STATE / "feedback.jsonl"
SKILL_MAP = ROOT / "gm" / "skill_map.toml"
BACKLOG = ROOT / "gm" / "BACKLOG.md"

LEVELS = [0, 100, 250, 450, 700, 1000, 1400, 1900, 2500, 3200, 4000]
TITLES = ["Intern", "Junior Pythonista", "Pythonista", "Prompt Mechanic", "RAG Craftsman",
          "Eval Engineer", "Agent Builder", "AI Engineer", "Senior AI Engineer", "Lead AI Engineer",
          "AI Architect"]
WEEKLY_GOAL = 5


@dataclass
class Completion:
    at: str
    attempts: int
    hints: int
    first_try: bool


@dataclass
class Save:
    xp: int = 0
    active: str | None = None
    completed: dict[str, Completion] = field(default_factory=dict)
    attempts: dict[str, int] = field(default_factory=dict)
    hints: dict[str, int] = field(default_factory=dict)
    play_days: list[str] = field(default_factory=list)
    last_seen_changelog: str = ""
    seen_missions: list[str] = field(default_factory=list)

    @classmethod
    def load(cls) -> "Save":
        if not SAVE.exists():
            return cls()
        raw = json.loads(SAVE.read_text())
        raw["completed"] = {k: Completion(**v) for k, v in raw.get("completed", {}).items()}
        return cls(**raw)

    def mark_played(self) -> None:
        """A day counts toward the weekly goal only when the player actually ran code, not when they peeked."""
        today = date.today().isoformat()
        if today not in self.play_days:
            self.play_days.append(today)

    def store(self) -> None:
        STATE.mkdir(exist_ok=True)
        SAVE.write_text(json.dumps(asdict(self), indent=2, ensure_ascii=False))


def log(event: str, **data) -> None:
    STATE.mkdir(exist_ok=True)
    entry = {"at": datetime.now().isoformat(timespec="seconds"), "event": event, **data}
    with TELEMETRY.open("a") as f:
        f.write(json.dumps(entry, ensure_ascii=False) + "\n")


def append_feedback(entry: dict) -> None:
    STATE.mkdir(exist_ok=True)
    with FEEDBACK.open("a") as f:
        f.write(json.dumps(entry, ensure_ascii=False) + "\n")


def level(xp: int) -> tuple[int, str, int, int]:
    """Returns (level, title, xp into level, xp needed for next level)."""
    lvl = max(i for i, threshold in enumerate(LEVELS) if xp >= threshold)
    if lvl + 1 >= len(LEVELS):
        return lvl, TITLES[lvl], 0, 0
    return lvl, TITLES[lvl], xp - LEVELS[lvl], LEVELS[lvl + 1] - LEVELS[lvl]


def days_this_week(save: Save) -> int:
    monday = date.today() - timedelta(days=date.today().weekday())
    return sum(1 for d in save.play_days if date.fromisoformat(d) >= monday)


@dataclass(frozen=True)
class Skill:
    key: str
    name: str
    weight: int  # how often job offers ask for it
    target: int  # points to call it mastered


def load_skills() -> list[Skill]:
    data = tomllib.loads(SKILL_MAP.read_text())
    return [Skill(key=k, **v) for k, v in data.items()]


def skill_points(save: Save, missions: dict[str, Mission]) -> dict[str, int]:
    points: dict[str, int] = {}
    for mission_id in save.completed:
        for skill, pts in missions[mission_id].skills.items():
            points[skill] = points.get(skill, 0) + pts
    return points


def readiness(save: Save, missions: dict[str, Mission]) -> float:
    """Share of the job-offer requirements (weighted) the player has trained, 0..1."""
    skills = load_skills()
    points = skill_points(save, missions)
    total = sum(s.weight for s in skills)
    done = sum(s.weight * min(points.get(s.key, 0) / s.target, 1.0) for s in skills)
    return done / total
