"""Mission catalog: every mission is a folder under content/<act>/<id>/ with a mission.toml."""

import tomllib
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTENT = ROOT / "content"


@dataclass(frozen=True)
class Mission:
    id: str
    title: str
    act: str
    kind: str  # port | bugfix | build | optimize | redteam | incident | boss
    xp: int
    difficulty: int  # 1..5
    module: str  # file the player edits: player/<id>/<module>.py
    skills: dict[str, int]  # skill -> points awarded on completion
    requires: tuple[str, ...]
    teaser: str
    dir: Path

    @property
    def readme(self) -> Path:
        return self.dir / "README.md"

    @property
    def starter(self) -> Path:
        return self.dir / "starter"

    @property
    def tests(self) -> Path:
        return self.dir / "tests"

    @property
    def hidden_tests(self) -> Path:
        return self.dir / "hidden_tests"

    @property
    def solution(self) -> Path:
        return self.dir / "solution"


def _load(path: Path) -> Mission:
    data = tomllib.loads(path.read_text())
    return Mission(
        id=data["id"],
        title=data["title"],
        act=data["act"],
        kind=data["kind"],
        xp=data["xp"],
        difficulty=data["difficulty"],
        module=data["module"],
        skills=data.get("skills", {}),
        requires=tuple(data.get("requires", [])),
        teaser=data.get("teaser", ""),
        dir=path.parent,
    )


def load_all() -> dict[str, Mission]:
    missions = [_load(p) for p in sorted(CONTENT.glob("*/*/mission.toml"))]
    return {m.id: m for m in missions}
