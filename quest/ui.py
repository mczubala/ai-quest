"""Everything the player sees: bars, the desk, the live test screen, the reward moment and sounds."""

import os
import subprocess
import sys
import time
from pathlib import Path

from rich.align import Align
from rich.console import Console, Group
from rich.live import Live
from rich.panel import Panel
from rich.table import Table
from rich.text import Text

from .missions import Mission
from .runner import LOAD_ERROR, TestRun

console = Console()

KIND_STYLE = {
    "port": ("PORT", "cyan"),
    "bugfix": ("BUGFIX", "red"),
    "build": ("BUILD", "green"),
    "optimize": ("OPTIMIZE", "magenta"),
    "incident": ("🚨 INCYDENT", "bold red"),
    "redteam": ("RED TEAM", "bold magenta"),
    "boss": ("👑 BOSS", "bold yellow"),
}
DIFFICULTY_COLOR = {1: "green", 2: "green", 3: "yellow", 4: "red", 5: "bold red"}
SOUNDS = {"pass": "Glass", "fail": "Basso", "complete": "Hero", "levelup": "Hero", "progress": "Tink"}


def bar(value: float, width: int = 30, color: str = "green") -> Text:
    """Always visible, even at 0: filled part in color, the rest as a dim track."""
    value = max(0.0, min(value, 1.0))
    filled = round(value * width)
    return Text("█" * filled, style=color) + Text("░" * (width - filled), style="grey35")


def play(sound: str) -> None:
    if os.environ.get("QUEST_MUTE") or sys.platform != "darwin":
        return
    path = Path(f"/System/Library/Sounds/{SOUNDS[sound]}.aiff")
    if path.exists():
        subprocess.Popen(["afplay", path], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def minutes(m: Mission) -> int:
    return {1: 15, 2: 20, 3: 30, 4: 40, 5: 60}.get(m.difficulty, 30)


def kind_badge(kind: str) -> Text:
    label, style = KIND_STYLE.get(kind, (kind.upper(), "white"))
    return Text(label, style=style)


def stars(difficulty: int) -> Text:
    return Text("★" * difficulty, style=DIFFICULTY_COLOR.get(difficulty, "white")) + Text("☆" * (5 - difficulty), style="grey35")


def desk(contracts: list[Mission], new_ids: set[str]) -> Table:
    t = Table(title="📬 Zlecenia na biurku", border_style="grey50", title_style="bold")
    t.add_column("id", style="cyan", no_wrap=True)
    t.add_column("zlecenie")
    t.add_column("typ", no_wrap=True)
    t.add_column("trudność", no_wrap=True)
    t.add_column("czas", no_wrap=True, style="grey62")
    t.add_column("XP", justify="right", style="bold yellow")
    for m in contracts:
        title = Text(m.title, style="bold")
        if m.id in new_ids:
            title = Text("NOWE ", style="bold black on yellow") + Text(" ") + title
        t.add_row(m.id, Group(title, Text(m.teaser, style="grey62")), kind_badge(m.kind), stars(m.difficulty), f"~{minutes(m)} min", str(m.xp))
    return t


def test_view(run: TestRun, label: str, best: int | None = None, show_passed: bool = True) -> Group:
    if run.crash:
        return Group(Panel(run.crash[-1500:], title="💥 pytest się nie uruchomił", border_style="red"))
    color = "green" if run.green else ("yellow" if run.passed else "red")
    head = Table.grid(padding=(0, 2))
    record = f"  best: {best}/{run.total}" if best is not None else ""
    head.add_row(Text(f"{label}: {run.passed}/{run.total}", style=f"bold {color}"), bar(run.passed / max(run.total, 1), 40, color),
                 Text(record, style="grey62"))
    rows = []
    for case in run.cases:
        if case.ok:
            if show_passed:
                rows.append(Text("  ✓ ", style="green") + Text(case.name, style="grey62"))
        else:
            name_style = "bold red" if case.name == LOAD_ERROR else "red"
            rows.append(Text("  ✗ ", style="red") + Text(case.name, style=name_style)
                        + Text(f"  {case.message[:150]}", style="grey62"))
    return Group(head, *rows)


def show_run(run: TestRun, label: str, show_passed: bool = True) -> None:
    console.print(test_view(run, label, show_passed=show_passed))


def watch_screen(m: Mission, run: TestRun, best: int, runs: int, stamp: str) -> Panel:
    body = [test_view(run, "Tests", best), Text("")]
    if run.green:
        body.append(Text("🎉 Wszystko zielone. Teraz quest submit (czekają jeszcze hidden tests).", style="bold green"))
    else:
        body.append(Text("Zapisz plik, a testy odpalą się same.", style="grey62"))
    return Panel(Group(*body), title=f"👀 {m.title}  ·  player/{m.id}/{m.module}.py",
                 subtitle=f"run #{runs} · {stamp} · Ctrl+C kończy", border_style="green" if run.green else "cyan")


def live(renderable) -> Live:
    return Live(renderable, console=console, refresh_per_second=8, screen=False)


def celebrate(m: Mission, gained: int, first_try: bool, xp_before: int, level_fn, extra: list[str]) -> None:
    """XP counts up while the level bar fills; a banner when the level changes."""
    play("complete")
    lvl_before = level_fn(xp_before)[0]

    def frame(xp: int) -> Panel:
        lvl, title, into, need = level_fn(xp)
        counter = Text(f"+{xp - xp_before} XP", style="bold green")
        if first_try:
            counter += Text("   bonus za pierwsze podejście!", style="yellow")
        grid = Table.grid(padding=(0, 2))
        grid.add_row(Text(f"Level {lvl} · {title}", style="bold"), bar(into / need if need else 1, 30, "yellow"),
                     Text(f"{into}/{need} XP" if need else "MAX", style="grey62"))
        return Panel(Group(counter, grid), title=f"✅ {m.title}", border_style="green")

    steps = 24
    with live(frame(xp_before)) as screen:
        for i in range(1, steps + 1):
            time.sleep(0.03)
            screen.update(frame(xp_before + round(gained * i / steps)))
    console.print()

    lvl_after, title, *_ = level_fn(xp_before + gained)
    if lvl_after > lvl_before:
        play("levelup")
        console.print(Panel(Align.center(Text(f"⬆  LEVEL UP  ⬆\n\nLevel {lvl_after}\n{title.upper()}", style="bold yellow",
                                              justify="center")), border_style="bold yellow", padding=(1, 4)))
    for line in extra:
        console.print(line)
