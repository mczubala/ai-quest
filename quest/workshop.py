"""The workshop: one real Python project (player/ora) that grows job by job, with a terminal and a CI run.

Every job is a folder workshop/<NN-slug>/:
    job.toml     ticket, lesson, commands to try, hints, rewards
    files/       copied over the project when the job starts
    solution/    copied over it to solve the job
    check.py     hidden pytest file, the last CI step
    broken/      optional: a faulty version of the files, which the player's own tests must catch
"""

import re
import shlex
import shutil
import subprocess
import sys
import tempfile
import tomllib
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from datetime import date
from pathlib import Path

from . import sandbox, state
from .game import Game, JobSave, Refused
from .missions import ROOT

JOBS = ROOT / "workshop"
PROJECT = ROOT / "player" / "ora"
BACKUP = ROOT / "player" / "ora-kopia"
PRIZE = 400
TIMEOUT = 20
MAX_OUTPUT = 20_000
EDITABLE = {".py", ".toml", ".json", ".md", ".txt"}
PLAIN_COMMANDS = {"ls", "cat", "grep", "head", "tail", "wc", "pwd", "touch", "mkdir", "rm", "mv", "cp"}
PYTHON_TOOLS = {"pytest": ["pytest", "-p", "no:cacheprovider", "-p", "no:asyncio", "-p", "no:anyio", "--color=no"],
                "mypy": ["mypy"]}


@dataclass(frozen=True)
class Job:
    id: str
    title: str
    ticket: str  # what is wrong and what "done" means
    learned: str
    lesson: str  # how this part of the work is done, not only syntax
    example: str  # on different code, so it does not give the answer away
    csharp: str
    commands: list[str]  # worth running in this job, one click each
    open: str  # file shown first
    hints: list[str]
    log: str  # diary entry recovered by closing the job
    skills: dict[str, int]
    dir: Path
    mypy: bool = False  # CI also runs the type checker

    def overlay(self, part: str) -> Path:
        return self.dir / part


@dataclass
class Step:
    name: str
    ok: bool | None  # None: skipped, an earlier step failed
    output: str = ""


def load_jobs() -> dict[str, Job]:
    return {p.parent.name: Job(id=p.parent.name, dir=p.parent, **tomllib.loads(p.read_text()))
            for p in sorted(JOBS.glob("*/job.toml"))}


# ---------- project on disk ----------

def _copy(src: Path, dst: Path) -> None:
    if src.exists():
        shutil.copytree(src, dst, dirs_exist_ok=True, ignore=shutil.ignore_patterns("__pycache__", ".*"))


def build(jobs: dict[str, Job], job_id: str, target: Path, solved: bool = False) -> None:
    """The project as it should look when `job_id` starts: every earlier job solved."""
    for job in jobs.values():
        _copy(job.overlay("files"), target)
        if job.id == job_id and not solved:
            return
        _copy(job.overlay("solution"), target)
        if job.id == job_id:
            return


def project_files(project: Path) -> dict[str, str]:
    files = {}
    for path in sorted(project.rglob("*")):
        rel = path.relative_to(project)
        if path.is_file() and path.suffix in EDITABLE and not any(p.startswith((".", "__pycache__")) for p in rel.parts):
            files[str(rel)] = path.read_text(errors="replace")
    return files


def _project_path(name: str) -> Path:
    path = (PROJECT / name).resolve()
    if not path.is_relative_to(PROJECT.resolve()) or path.suffix not in EDITABLE or "/." in f"/{name}":
        raise Refused("Tego pliku nie da się zapisać.")
    return path


# ---------- running things ----------

def _run(cmd: list[str], cwd: Path, env: dict[str, str] | None = None) -> tuple[str, int]:
    try:
        out = sandbox.run_player(cmd, cwd, timeout=TIMEOUT, env={"COLUMNS": "88", **(env or {})})
    except subprocess.TimeoutExpired:
        return f"Przerwane po {TIMEOUT} s. Program nie chciał się skończyć.", 124
    except OSError as exc:
        return str(exc), 127
    text = out.stdout + out.stderr
    for place in (str(cwd.resolve()), str(cwd)):  # the resolved one is longer: /private/var/...
        text = text.replace(f"{place}/", "").replace(place, ".")
    text = text.replace(sys.prefix, ".venv")
    if len(text) > MAX_OUTPUT:
        text = f"(początek ucięty)\n{text[-MAX_OUTPUT:]}"
    return text.rstrip(), out.returncode


def _command(line: str) -> tuple[list[str], dict[str, str]]:
    """Translates what the player typed into a real command. There is no shell behind it, so no pipes."""
    try:
        words = shlex.split(line)
    except ValueError as exc:
        raise Refused("Niezamknięty cudzysłów.") from exc
    env = {}
    while words and (m := re.fullmatch(r"([A-Za-z_]\w*)=(.*)", words[0])):
        env[m[1]] = m[2]
        words = words[1:]
    if words[:2] == ["uv", "run"]:
        words = words[2:]
    if not words:
        raise Refused("Po zmiennych musi stać program, np. NAZWA=wartość python main.py.")
    if words[0] == "uv":
        raise Refused("Pakiety są tu już zainstalowane. Z uv działa: uv run <polecenie>.")
    if any(w in {"|", ">", ">>", "<", "&&", "||", ";", "&"} for w in words):
        raise Refused("Ten terminal uruchamia jedno polecenie naraz, bez potoków i przekierowań.")
    name, args = words[0], words[1:]
    if name in ("python", "python3"):
        if not args:
            raise Refused("Podaj plik, np. python main.py. Jedną linię sprawdzisz tak: python -c \"print(2 + 2)\"")
        return [sys.executable, *args], env
    if name in PYTHON_TOOLS:
        return [sys.executable, "-m", *PYTHON_TOOLS[name], *args], env
    if name in PLAIN_COMMANDS:
        return [shutil.which(name) or name, *args], env
    raise Refused(f"command not found: {name}. Działają: python, pytest, mypy, uv run, {', '.join(sorted(PLAIN_COMMANDS))}.")


def ci(job: Job, project: Path) -> list[Step]:
    """Like CI on a server: a clean copy of the project, one step after another, stop at the first failure."""
    with tempfile.TemporaryDirectory() as tmp:
        clean = Path(tmp) / "ora"
        _copy(project, clean)
        plan = []
        if any((clean / "tests").glob("test_*.py")):
            plan.append(("Twoje testy (pytest)", lambda: _tool(clean, "pytest", "tests", "-q")))
        if job.overlay("broken").exists():
            plan.append(("Twoje testy łapią starą usterkę", lambda: _catches(job, clean, Path(tmp) / "broken")))
        if job.mypy:
            plan.append(("Typy (mypy)", lambda: _tool(clean, "mypy", "ora")))
        plan.append(("Odbiór zlecenia", lambda: _acceptance(job, clean)))
        steps, broken = [], False
        for name, check in plan:
            if broken:
                steps.append(Step(name, None))
                continue
            ok, output = check()
            broken = not ok
            steps.append(Step(name, ok, "" if ok else output))
        return steps


def _tool(project: Path, name: str, *args: str) -> tuple[bool, str]:
    output, code = _run([sys.executable, "-m", *PYTHON_TOOLS[name], *args], project)
    return code == 0, output


def _catches(job: Job, project: Path, scratch: Path) -> tuple[bool, str]:
    _copy(project, scratch)
    _copy(job.overlay("broken"), scratch)
    _, code = _run([sys.executable, "-m", *PYTHON_TOOLS["pytest"], "tests", "-q"], scratch)
    if code == 1:  # pytest: 1 means tests ran and some failed
        return True, ""
    return False, "Podstawiłem starą, zepsutą wersję, a Twoje testy dalej są zielone. Brakuje testu, który tę usterkę odtwarza."


def _acceptance(job: Job, project: Path) -> tuple[bool, str]:
    report, check = project / "ci-report.xml", project / "ci_check.py"  # inside the copy: the sandbox hides the game's folders
    shutil.copy(job.overlay("check.py"), check)
    output, _ = _run([sys.executable, "-m", *PYTHON_TOOLS["pytest"], check.name, "-q", f"--junitxml={report}"], project)
    if not report.exists():
        return False, output
    cases = ET.parse(report).getroot().findall(".//testcase")
    problems = [p for case in cases for p in (case.find("failure"), case.find("error")) if p is not None]
    if not problems:
        return bool(cases), output
    message = (problems[0].get("message") or "").strip().splitlines()
    text = message[0].removeprefix("AssertionError: ").removeprefix("Failed: ") if message else ""
    return False, output if text in ("", "collection failure") else text


# ---------- what the page can do ----------

def _current(game: Game, jobs: dict[str, Job]) -> Job:
    return next((j for j in jobs.values() if not game.jobs.get(j.id, JobSave()).done), list(jobs.values())[-1])


def _enter(game: Game, jobs: dict[str, Job]) -> Job:
    """Brings the project on disk to the current job. Safe to repeat."""
    job = _current(game, jobs)
    if not PROJECT.exists():
        build(jobs, job.id, PROJECT, solved=game.jobs.get(job.id, JobSave()).done)
    elif game.project_job != job.id:
        _copy(job.overlay("files"), PROJECT)
    if game.project_job != job.id:
        game.project_job = job.id
        game.store()
    return job


def _mark_played(game: Game) -> None:
    if (today := date.today().isoformat()) not in game.play_days:
        game.play_days.append(today)


def view() -> dict:
    game, jobs = Game.load(), load_jobs()
    current = _enter(game, jobs)
    listed = []
    for job in jobs.values():
        saved = game.jobs.get(job.id, JobSave())
        entry = {"id": job.id, "title": job.title, "learned": job.learned, "done": saved.done, "open": saved.done or job is current}
        if entry["open"]:
            entry |= {"ticket": job.ticket, "lesson": job.lesson, "example": job.example, "csharp": job.csharp,
                      "commands": job.commands, "file": job.open, "hints": len(job.hints), "log": job.log if saved.done else ""}
        listed.append(entry)
    return {"jobs": listed, "current": current.id, "files": project_files(PROJECT), "coins": int(game.coins), "folder": "player/ora"}


def save(name: str, text: str) -> dict:
    path = _project_path(name)
    if not path.parent.is_dir():
        raise Refused("Nie ma takiego folderu.")
    path.write_text(text)
    return {}


def terminal(line: str) -> dict:
    game = Game.load()
    _enter(game, load_jobs())
    if not line.strip():
        return {"output": "", "code": 0, "files": project_files(PROJECT)}
    try:
        cmd, env = _command(line)
    except Refused as exc:
        return {"output": str(exc), "code": 127, "files": project_files(PROJECT)}
    output, code = _run(cmd, PROJECT, env)
    _mark_played(game)
    game.store()
    state.log("terminal", job=game.project_job, program=Path(cmd[0]).name if cmd[0] != sys.executable else line.split()[0], code=code)
    return {"output": output, "code": code, "files": project_files(PROJECT)}


def submit() -> dict:
    game, jobs = Game.load(), load_jobs()
    job = _enter(game, jobs)
    steps = ci(job, PROJECT)
    passed = all(s.ok for s in steps)
    saved = game.jobs.setdefault(job.id, JobSave())
    saved.runs += 1
    prize = 0
    if passed and not saved.done:
        saved.done = True
        prize = PRIZE // 2 if saved.peeked else PRIZE
        game.collect()
        game.coins += prize
    _mark_played(game)
    game.store()
    state.log("job_ci", job=job.id, passed=passed, run=saved.runs, failed=next((s.name for s in steps if s.ok is False), ""))
    return {"passed": passed, "coins": prize, "steps": [vars(s) for s in steps], "log": job.log if saved.done else ""}


def hint(number: int) -> dict:
    """Hints first; the one after the last is the solution, which halves the prize."""
    game, jobs = Game.load(), load_jobs()
    job = _current(game, jobs)
    if 0 <= number < len(job.hints):
        return {"hint": job.hints[number]}
    game.jobs.setdefault(job.id, JobSave()).peeked = True
    game.store()
    state.log("job_peek", job=job.id)
    return {"solution": project_files(job.overlay("solution"))}


def reset() -> dict:
    """Rebuilds the project for the current job. The previous version stays in player/ora-kopia."""
    game, jobs = Game.load(), load_jobs()
    job = _enter(game, jobs)
    shutil.rmtree(BACKUP, ignore_errors=True)
    PROJECT.rename(BACKUP)
    build(jobs, job.id, PROJECT, solved=game.jobs.get(job.id, JobSave()).done)
    return {"files": project_files(PROJECT)}


def rate(job_id: str, rating: str) -> dict:
    if job_id not in load_jobs() or rating not in ("fire", "meh", "boring"):
        raise Refused("Nieznana ocena.")
    state.append_feedback({"at": date.today().isoformat(), "mission": job_id, "rating": rating, "comment": ""})
    return {}


def open_in_editor() -> dict:
    from .cli import editor_command

    editor = editor_command()
    if editor[0] == "open":
        editor = ["open"]
    try:
        subprocess.Popen([*editor, str(PROJECT)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except OSError as exc:
        raise Refused("Nie udało się otworzyć edytora. Otwórz ręcznie folder player/ora.") from exc
    return {}


# ---------- quality gate ----------

def check_job(jobs: dict[str, Job], job: Job) -> str | None:
    """Returns the problem, or None when the job is broken at the start and its solution closes it."""
    if len(job.ticket) > 420 or len(job.lesson) > 420 or len(job.log) > 220:
        return "za długo: ticket i lesson do 420 znaków, log do 220"
    if unknown := set(job.skills) - set(tomllib.loads((ROOT / "gm/skill_map.toml").read_text())):
        return f"umiejętności spoza gm/skill_map.toml: {unknown}"
    with tempfile.TemporaryDirectory() as tmp:
        start, solved = Path(tmp) / "start", Path(tmp) / "solved"
        build(jobs, job.id, start)
        build(jobs, job.id, solved, solved=True)
        if job.open not in project_files(start):
            return f"nie ma pliku {job.open}"
        for line in job.commands:
            try:
                _command(line)
            except Refused as exc:
                return f"polecenie {line}: {exc}"
        if all(s.ok for s in ci(job, start)):
            return "projekt przechodzi CI od razu, nie ma czego naprawiać"
        if bad := next((s for s in ci(job, solved) if s.ok is False), None):
            return f"solution/ nie przechodzi kroku {bad.name}: {bad.output[-600:]}"
    return None
