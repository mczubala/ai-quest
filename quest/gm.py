"""Night game master: Claude improves the game in a git worktree; only changes that pass the gate get merged.

Flow of `quest gm run`:
  1. commit player wishes in gm/BACKLOG.md, refuse if other tracked files are dirty
  2. git worktree on a fresh branch gm/<timestamp>
  3. write gm/REPORT.md (player stats, deterministic) into the worktree
  4. `claude -p --restricted` with gm/GM_PROMPT.md: file tools only, confined to the worktree, no shell
  5. gate, run by the engine in a sandbox: allowed paths only, new CHANGELOG entry, `quest selfcheck`, engine tests
     red -> the output goes back to Claude, up to MAX_ROUNDS
  6. pass -> commit + fast-forward main; fail -> branch kept for inspection, reason logged
"""

import fcntl
import json
import os
import plistlib
import shutil
import subprocess
import sys
import uuid
from contextlib import contextmanager
from datetime import date, datetime, timedelta
from pathlib import Path

from . import sandbox, state
from .city import load_hacks, load_outages
from .case import SKILLS as CASE_SKILLS
from .drone import SKILLS as DRONE_SKILLS
from .rival import SKILLS as RIVAL_SKILLS
from .game import Game, JobSave, LevelSave
from .levels import Level, load_levels
from .missions import ROOT, Mission, load_all
from .state import Save
from .street import Task, load_tasks
from .workshop import Job, load_jobs

WORKTREE = ROOT / ".gm-worktree"
RUNS = state.STATE / "gm_runs.jsonl"
LOCK = state.STATE / "gm.lock"
ALLOWED = ("levels/", "workshop/", "city/", "outages/", "street/", "content/", "gm/", "quest/", "tests/", "pyproject.toml", "uv.lock", "README.md")
GM_IDENTITY = ["-c", "user.name=AI Quest Game Master", "-c", "user.email=gm@ai-quest.local"]
PLIST = Path.home() / "Library/LaunchAgents/com.aiquest.gm.plist"
CLAUDE_TIMEOUT = 40 * 60
MAX_ROUNDS = 4


class GateFailed(Exception):
    pass


def git(*args: str, cwd: Path = ROOT, check: bool = True) -> str:
    out = subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True)
    if check and out.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)}: {out.stderr.strip()}")
    return out.stdout.strip()


# ---------- report ----------

def _events() -> list[dict]:
    if not state.TELEMETRY.exists():
        return []
    return [json.loads(line) for line in state.TELEMETRY.read_text().splitlines() if line.strip()]


def _feedback() -> list[dict]:
    if not state.FEEDBACK.exists():
        return []
    return [json.loads(line) for line in state.FEEDBACK.read_text().splitlines() if line.strip()]


def _minutes(events: list[dict], mission_id: str) -> int | None:
    take = next((e["at"] for e in events if e["event"] == "take" and e.get("mission") == mission_id), None)
    done = next((e["at"] for e in events if e["event"] == "complete" and e.get("mission") == mission_id), None)
    if not (take and done):
        return None
    return round((datetime.fromisoformat(done) - datetime.fromisoformat(take)).total_seconds() / 60)


def _status(m: Mission, save: Save) -> str:
    if m.id in save.completed:
        return "ukończona"
    if m.id == save.active:
        return "w toku"
    if all(r in save.completed for r in m.requires):
        return "dostępna"
    return "zablokowana"


def _level_row(level_id: str, learned: str, game: Game, feedback: list[dict]) -> str:
    saved = game.levels.get(level_id, LevelSave())
    rates = ", ".join(f["rating"] for f in feedback if f.get("mission") == level_id)
    return f"| {level_id} | {learned} | {saved.stars}/3 | {'tak' if saved.hard else '-'} | {saved.runs} | {'tak' if saved.peeked else '-'} | {rates or '-'} |"


def _job_row(job: Job, game: Game, events: list[dict], feedback: list[dict]) -> str:
    saved = game.jobs.get(job.id, JobSave())
    commands = sum(1 for e in events if e["event"] == "terminal" and e.get("job") == job.id)
    rates = ", ".join(f["rating"] for f in feedback if f.get("mission") == job.id)
    return f"| {job.id} | {job.learned} | {'tak' if saved.done else '-'} | {saved.runs} | {commands} | {'tak' if saved.peeked else '-'} | {rates or '-'} |"


def _hack_row(hack: Level, game: Game, events: list[dict]) -> str:
    saved = game.city.get(hack.id, LevelSave())
    tests = sum(1 for e in events if e["event"] == "city_test" and e.get("hack") == hack.id)
    return f"| {hack.id} | {hack.learned} | {'tak' if saved.stars else '-'} | {saved.runs} | {tests} | {'tak' if saved.peeked else '-'} |"


def _task_row(task: Task, game: Game) -> str:
    saved = game.street.get(task.id, LevelSave())
    return f"| {task.id} | {task.learned} | {'tak' if saved.stars else '-'} | {saved.runs} | {'tak' if saved.peeked else '-'} |"


def build_report() -> str:
    save, missions, events, feedback = Save.load(), load_all(), _events(), _feedback()
    since = date.today() - timedelta(days=14)
    recent_days = sorted(d for d in save.play_days if date.fromisoformat(d) >= since)
    game, levels = Game.load(), load_levels()
    recent_days = sorted({*recent_days, *(d for d in game.play_days if date.fromisoformat(d) >= since)})
    unfinished = [k for k in levels if not game.levels.get(k, LevelSave()).stars]
    jobs = load_jobs()
    open_jobs = [k for k in jobs if not game.jobs.get(k, JobSave()).done]

    lines = [
        f"# Raport dla mistrza gry ({datetime.now():%Y-%m-%d %H:%M})",
        "",
        "## Gracz",
        f"- Dni gry w ostatnich 14 dniach: {len(recent_days)} ({', '.join(recent_days) or 'brak'})",
        f"- Ostatnia aktywność: {events[-1]['at'] if events else 'nigdy'}",
        f"- Nieukończone poziomy fabryki: {len(unfinished)}",
        f"- Otwarte zlecenia w Warsztacie: {len(open_jobs)}",
        "",
        "## Poziomy fabryki (główna gra)",
        "| id | nowość | gwiazdki | tryb awaryjny | próby | podejrzał rozwiązanie | ocena |",
        "|---|---|---|---|---|---|---|",
        *(_level_row(lv.id, lv.learned, game, feedback) for lv in levels.values()),
        "",
        "## Zlecenia w Warsztacie",
        "| id | nowość | zamknięte | przebiegi CI | polecenia w terminalu | podejrzał rozwiązanie | ocena |",
        "|---|---|---|---|---|---|---|",
        *(_job_row(job, game, events, feedback) for job in jobs.values()),
        "",
        "## Miasto (prototyp)",
        "| hak | czego uczy | wdrożony | wdrożenia | testy | rozwiązanie podejrzane |",
        "|---|---|---|---|---|---|",
        *(_hack_row(hack, game, events) for hack in load_hacks().values()),
        *(_hack_row(outage, game, events) for outage in load_outages().values()),
        "",
        "| terminal | czego uczy | zrobiony | próby | rozwiązanie podejrzane |",
        "|---|---|---|---|---|",
        *(_task_row(task, game) for task in load_tasks().values()),
        f"Dron (agent gracza, quest/drone.py): gwiazdki {game.drone.stars}/3, wyniki kolejnych evali {game.drone.versions or 'brak'}, test set {game.drone.test_score}/10, "
        f"loty na żywo {sum(game.drone.flights)}/{len(game.drone.flights)}, rozwiązanie podejrzane: {'tak' if game.drone.peeked else 'nie'}.",
        f"Przesłuchanie (RAG, quest/case.py): dowody {len(game.case.found)}, wyniki kolejnych evali {game.case.versions or 'brak'}, błędne oskarżenia {len(game.case.cleared)}, "
        f"sprawa {'zamknięta' if game.case.solved else 'otwarta'}, gwiazdki {game.case.stars}/3, rozwiązanie podejrzane: {'tak' if game.case.peeked else 'nie'}.",
        f"Wrogi dron (prompt injection i guardrails, quest/rival.py): Kruk {'przejęty' if game.rival.landed else 'lata'}, wyniki evali {game.rival.versions or 'brak'}, "
        f"gwiazdki za guard {game.rival.stars}/3, rozwiązanie podejrzane: {', '.join(game.rival.peeked) or 'nie'}. Garaż: {', '.join(game.garage) or 'pusty'}.",
        f"Własny skrypt gracza: {game.street_script!r}",
        f"Rekord serii kursów: {game.courier_best}. Złapany przez patrol: {sum(e['event'] == 'city_caught' for e in events)}. Kasety: {len(game.cassettes)}.",
        "",
        "## Stare misje w terminalu (nie dodawaj nowych)",
        "| id | status | podejścia | podpowiedzi | minuty | uruchomienia testów | ocena |",
        "|---|---|---|---|---|---|---|",
    ]
    for m in missions.values():
        runs = sum(1 for e in events if e["event"] == "test_run" and e.get("mission") == m.id)
        rates = [f"{f['rating']}{': ' + f['comment'] if f.get('comment') else ''}"
                 for f in feedback if f.get("mission") == m.id]
        lines.append(f"| {m.id} | {_status(m, save)} | {save.attempts.get(m.id, 0)} | {save.hints.get(m.id, 0)} | "
                     f"{_minutes(events, m.id) or '-'} | {runs} | {'; '.join(rates) or '-'} |")

    points = state.skill_points(save, missions)
    for lv in levels.values():
        if lv.id not in unfinished:
            for key, gained in lv.skills.items():
                points[key] = points.get(key, 0) + gained
    for hack in [*load_hacks().values(), *load_outages().values(), *load_tasks().values()]:
        if (game.street if hasattr(hack, "unlocks") else game.city).get(hack.id, LevelSave()).stars:
            for key, gained in hack.skills.items():
                points[key] = points.get(key, 0) + gained
    for key, gained in DRONE_SKILLS.items():
        points[key] = points.get(key, 0) + gained * game.drone.stars
    for key, gained in CASE_SKILLS.items():
        points[key] = points.get(key, 0) + gained * game.case.stars
    for key, gained in RIVAL_SKILLS.items():
        points[key] = points.get(key, 0) + gained * game.rival.stars
    for job in jobs.values():
        if job.id not in open_jobs:
            for key, gained in job.skills.items():
                points[key] = points.get(key, 0) + gained
    skills = sorted(state.load_skills(), key=lambda s: -s.weight * (1 - min(points.get(s.key, 0) / s.target, 1)))
    lines += ["", "## Umiejętności (od największej luki ważonej ofertami)",
              "| klucz | umiejętność | waga | punkty/cel |", "|---|---|---|---|"]
    lines += [f"| {s.key} | {s.name} | {s.weight} | {points.get(s.key, 0)}/{s.target} |" for s in skills]

    lines += ["", "## Ostatnie oceny i komentarze"]
    lines += [f"- {f['at']} {f.get('mission')}: {f['rating']} {f.get('comment', '')}" for f in feedback[-10:]] or ["- brak"]

    rejections = state.STATE / "gm_rejections.md"
    if rejections.exists():
        recent = rejections.read_text().split("\n## ")[-2:]
        lines += ["", "## Twoje ostatnie odrzucone przebiegi (nie powtarzaj tych błędów)", *("## " + r.strip() for r in recent)]
    return "\n".join(lines) + "\n"


# ---------- run ----------

def _prepare_main() -> None:
    if git("status", "--porcelain", "--", "gm/BACKLOG.md"):
        git(*GM_IDENTITY, "commit", "-m", "Add player wishes to backlog", "--", "gm/BACKLOG.md")
    dirty = git("status", "--porcelain", "--untracked-files=no")
    if dirty:
        raise GateFailed(f"Niezacommitowane zmiany w grze, mistrz gry nie rusza:\n{dirty}")


def _changed_paths(wt: Path) -> list[str]:
    git("add", "-A", cwd=wt)
    return git("diff", "--cached", "--name-only", "HEAD", cwd=wt).splitlines()


def _gate(wt: Path, changelog_before: str) -> list[str]:
    _check_paths(_changed_paths(wt))
    newest = next((l for l in (wt / "gm/CHANGELOG.md").read_text().splitlines() if l.startswith("## ")), "")
    if newest == changelog_before:
        raise GateFailed("Brak nowego wpisu w gm/CHANGELOG.md.")
    _sandboxed([shutil.which("uv") or "uv", "sync", "-q"], wt, network=True)
    _sandboxed([".venv/bin/quest", "selfcheck"], wt)
    _sandboxed([".venv/bin/python", "-m", "pytest", "tests", "-q", "-p", "no:cacheprovider"], wt)
    changed = _changed_paths(wt)  # again: uv sync may have updated uv.lock
    _check_paths(changed)
    return changed


def _check_paths(changed: list[str]) -> None:
    if not changed:
        raise GateFailed("Mistrz gry nic nie zmienił.")
    if illegal := [p for p in changed if not p.startswith(ALLOWED)]:
        raise GateFailed(f"Zmiany poza dozwolonymi ścieżkami: {illegal}")


def _sandboxed(cmd: list[str], wt: Path, network: bool = False) -> None:
    out = sandbox.run(cmd, wt, network=network)
    if out.returncode != 0:
        raise GateFailed(f"{' '.join(cmd)} nie przeszło:\n{(out.stdout + out.stderr)[-3000:]}")


def _ask_claude(prompt: str, session: list[str], transcript: Path) -> None:
    """--restricted drops Bash and WebFetch, ignores user settings and confines file tools to the worktree."""
    out = subprocess.run(
        ["claude", "-p", prompt, *session, "--restricted", "--strict-mcp-config",
         "--tools", "Read,Write,Edit,Glob,Grep", "--permission-mode", "acceptEdits"],
        cwd=WORKTREE, stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=CLAUDE_TIMEOUT,
    )
    with transcript.open("a") as f:
        f.write(f"{out.stdout}\n\n--- stderr ---\n{out.stderr}\n")
    if out.returncode != 0:
        raise RuntimeError(f"claude -p zakończył się kodem {out.returncode}: {(out.stderr or out.stdout)[-500:]}")


def _improve(changelog_before: str, transcript: Path) -> list[str]:
    session = str(uuid.uuid4())
    _ask_claude((ROOT / "gm/GM_PROMPT.md").read_text(), ["--session-id", session], transcript)
    for attempt in range(1, MAX_ROUNDS + 1):
        try:
            return _gate(WORKTREE, changelog_before)
        except GateFailed as exc:
            if attempt == MAX_ROUNDS:
                raise
            print(f"🔧 Quality gate czerwony, poprawka {attempt}/{MAX_ROUNDS - 1}...")
            _ask_claude(f"Quality gate nie przeszedł. Popraw pliki.\n\n{exc}", ["--resume", session], transcript)
    raise AssertionError("unreachable")


@contextmanager
def _lock():
    """The OS drops the lock when the process dies, so a crash or shutdown never blocks the next night."""
    state.STATE.mkdir(exist_ok=True)
    with LOCK.open("w") as f:
        try:
            fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            yield False
        else:
            yield True


def _cleanup_worktree() -> None:
    if WORKTREE.exists():
        git("worktree", "remove", "--force", str(WORKTREE), check=False)
        shutil.rmtree(WORKTREE, ignore_errors=True)
    git("worktree", "prune", check=False)


def _log_run(**entry) -> None:
    state.STATE.mkdir(exist_ok=True)
    with RUNS.open("a") as f:
        f.write(json.dumps({"at": datetime.now().isoformat(timespec="seconds"), **entry}, ensure_ascii=False) + "\n")


def run() -> int:
    with _lock() as acquired:
        if not acquired:
            print("Mistrz gry już pracuje.")
            return 1
        return _run()


def _run() -> int:
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    branch = f"gm/{stamp}"
    transcript = state.STATE / "gm_logs" / f"{stamp}.md"
    transcript.parent.mkdir(exist_ok=True)
    try:
        _prepare_main()
        _cleanup_worktree()
        git("worktree", "add", "-B", branch, str(WORKTREE), "HEAD")
        (WORKTREE / "gm/REPORT.md").write_text(build_report())
        changelog_before = next(l for l in (WORKTREE / "gm/CHANGELOG.md").read_text().splitlines() if l.startswith("## "))

        print(f"🎲 Mistrz gry pracuje na gałęzi {branch}... (log: {transcript.relative_to(ROOT)})")
        changed = _improve(changelog_before, transcript)
        git(*GM_IDENTITY, "commit", "-q", "-m", _commit_message(changed, stamp), cwd=WORKTREE)
        added = len(_new(changed))
        git("merge", "--ff-only", branch)
        subprocess.run([shutil.which("uv") or "uv", "sync", "-q"], cwd=ROOT)
        _cleanup_worktree()
        git("branch", "-d", branch)
        _log_run(result="merged", branch=branch, changed=changed)
        print(f"✅ Przyjęte: {len(changed)} plików. Zobacz patch notes: quest")
        notify("Zakład 9", f"Nowa robota czeka: {added}. Start: uv run quest" if added
               else "Mistrz gry podrasował grę. Start: uv run quest")
        return 0
    except (GateFailed, RuntimeError, OSError, subprocess.TimeoutExpired) as exc:
        if WORKTREE.exists() and git("status", "--porcelain", cwd=WORKTREE, check=False):
            git("add", "-A", cwd=WORKTREE, check=False)
            git(*GM_IDENTITY, "commit", "-q", "-m", f"Rejected game master run {stamp}", cwd=WORKTREE, check=False)
        _cleanup_worktree()
        if git("branch", "--list", branch):
            git("branch", "-M", branch, f"gm-rejected/{stamp}", check=False)
            branch = f"gm-rejected/{stamp}"
        _log_run(result="rejected", branch=branch, reason=str(exc)[:4000])
        _append_rejection(stamp, branch, str(exc))
        print(f"❌ Odrzucone: {exc}")
        notify("Zakład 9", "Mistrz gry dziś nie dał rady. Powód: state/gm_rejections.md")
        return 1


def _new(changed: list[str]) -> list[str]:
    """Levels, workshop jobs, outages and terminal tasks that the current game does not have yet."""
    folders = {"levels/": load_levels, "workshop/": load_jobs, "outages/": load_outages, "street/": load_tasks}
    found = {str(Path(p).parent) for p in changed if p.startswith(tuple(folders)) and p.endswith(("/level.toml", "/job.toml", "/task.toml"))}
    known = {f"{folder}{k}" for folder, load in folders.items() for k in load()}
    return sorted(found - known)


def _commit_message(changed: list[str], stamp: str) -> str:
    new = _new(changed)
    parts = []
    for folder, word in (("levels/", "level"), ("workshop/", "job"), ("outages/", "outage"), ("street/", "terminal")):
        if count := sum(name.startswith(folder) for name in new):
            parts.append(f"{count} {word}{'s' if count != 1 else ''}")
    subject = f"Game master: add {' and '.join(parts)}" if parts else "Game master: update game"
    body = "\n".join(f"- {name}" for name in new)
    return f"{subject}\n\nRun {stamp}.\n{body}".rstrip()


def notify(title: str, message: str) -> None:
    """macOS notification so the game calls the player back, instead of waiting to be remembered."""
    if sys.platform != "darwin" or os.environ.get("QUEST_MUTE"):
        return
    out = subprocess.run(["osascript", "-e", _notification_script(title, message)], capture_output=True, text=True)
    if out.returncode != 0:
        print(f"⚠️  Powiadomienie nie wyszło: {out.stderr.strip()}")


def _notification_script(title: str, message: str) -> str:
    def quoted(text: str) -> str:
        return json.dumps(text, ensure_ascii=False)  # AppleScript does not know \\uXXXX escapes

    return f'display notification {quoted(message)} with title {quoted(title)} sound name "Glass"'


def _append_rejection(stamp: str, branch: str, reason: str) -> None:
    """Rejections go to state/ (untracked) so main stays clean; the next run's prompt reads them."""
    with (state.STATE / "gm_rejections.md").open("a") as f:
        f.write(f"\n## {stamp} (gałąź {branch})\n{reason[:3000]}\n")


# ---------- schedule (macOS launchd) ----------

def install(hour: int) -> None:
    uv = shutil.which("uv") or "/opt/homebrew/bin/uv"
    path = os.pathsep.join([str(Path(uv).parent), str(Path(shutil.which("claude") or "/opt/homebrew/bin/claude").parent),
                            "/usr/local/bin", "/usr/bin", "/bin"])
    PLIST.parent.mkdir(parents=True, exist_ok=True)
    log = str(state.STATE / "gm_launchd.log")
    PLIST.write_bytes(plistlib.dumps({
        "Label": "com.aiquest.gm",
        "ProgramArguments": [uv, "run", "--project", str(ROOT), "quest", "gm", "run"],
        "WorkingDirectory": str(ROOT),
        "EnvironmentVariables": {"PATH": path},
        "StartCalendarInterval": {"Hour": hour, "Minute": 0},
        "StandardOutPath": log,
        "StandardErrorPath": log,
    }))
    state.STATE.mkdir(exist_ok=True)
    domain = f"gui/{os.getuid()}"
    subprocess.run(["launchctl", "bootout", domain, str(PLIST)], capture_output=True)
    subprocess.run(["launchctl", "bootstrap", domain, str(PLIST)], check=True)
    print(f"⏰ Mistrz gry przyjdzie codziennie o {hour}:00 (jeśli Mac śpi, po wybudzeniu). Plik: {PLIST}")


def uninstall() -> None:
    subprocess.run(["launchctl", "bootout", f"gui/{os.getuid()}", str(PLIST)], capture_output=True)
    PLIST.unlink(missing_ok=True)
    print("Harmonogram mistrza gry usunięty.")


def main(args) -> None:
    if args.action == "report":
        print(build_report())
    elif args.action == "run":
        sys.exit(run())
    elif args.action == "install":
        install(args.hour)
    elif args.action == "uninstall":
        uninstall()
