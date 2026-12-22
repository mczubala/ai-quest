"""`quest` command: the whole game loop lives here. Rendering lives in ui.py."""

import argparse
import os
import random
import shlex
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime
from pathlib import Path

from rich.markdown import Markdown
from rich.markup import escape
from rich.panel import Panel
from rich.table import Table
from rich.text import Text

from . import state, ui
from .city import check_hack, check_outage, load_hacks, load_outages
from .case import check_case
from .drone import check_drone
from .rival import check_rival
from .street import check_task, load_tasks
from .levels import check_level, load_levels
from .missions import ROOT, Mission, load_all
from .runner import run_tests
from .state import Completion, Save
from .workshop import check_job, load_jobs
from .ui import bar, console

PLAYER = ROOT / "player"
CHANGELOG = ROOT / "gm" / "CHANGELOG.md"

LOOT = ["Kubek z logo vLLM", "Naklejka 'works on my GPU'", "API key (testowy, spokojnie)",
        "Zapomniany prompt z 2023", "Kawa z ekspresu w serwerowni", "Rubber duck do debugowania",
        "Token o wartości 0.0001 USD", "Mapa embeddingów (2D, mocno przybliżona)"]


def workdir(m: Mission):
    return PLAYER / m.id


def available(save: Save, missions: dict[str, Mission]) -> list[Mission]:
    return [m for m in missions.values()
            if m.id not in save.completed and all(r in save.completed for r in m.requires)]


# ---------- commands ----------

def cmd_status(args) -> None:
    save, missions = Save.load(), load_all()
    lvl, title, into, need = state.level(save.xp)
    ready = state.readiness(save, missions)

    _show_patch_notes(save)

    head = Table.grid(padding=(0, 2))
    head.add_row(Text("Level", style="bold"), Text(f"{lvl} · {title}"), bar(into / need if need else 1, 30, "yellow"),
                 Text(f"{into}/{need} XP do następnego" if need else "MAX", style="grey62"))
    head.add_row(Text("Gotowość na oferty AI", style="bold"), Text(f"{ready:.0%}"), bar(ready, 30, "cyan"),
                 Text("quest skills", style="grey62"))
    week = state.days_this_week(save)
    head.add_row(Text("Ten tydzień", style="bold"), Text(f"{week}/{state.WEEKLY_GOAL} dni"),
                 bar(min(week / state.WEEKLY_GOAL, 1), 30, "green"), Text(f"razem {save.xp} XP", style="grey62"))
    console.print(Panel(head, title="🧪 Dziennik laboratorium AI", border_style="cyan"))

    if save.active:
        m = missions[save.active]
        console.print(f"[yellow]▶ Aktywne zlecenie:[/] [bold]{m.title}[/] → edytuj [cyan]player/{m.id}/{m.module}.py[/]"
                      f"  ([grey62]quest watch[/] / [grey62]quest submit[/])")

    contracts = available(save, missions)[:3]
    first_visit = not save.seen_missions
    new_ids = set() if first_visit else {m.id for m in contracts} - set(save.seen_missions)
    if contracts:
        console.print(ui.desk(contracts, new_ids))
        if not save.active:
            console.print(f"Zaczynamy: [bold]quest mission[/]  [grey62](albo quest take <id>)[/]")
    elif not save.active:
        console.print("[green]Biurko puste. Mistrz gry dorzuci nowe zlecenia (quest wish \"...\" żeby coś zamówić).[/]")
    if first_visit or new_ids:
        save.seen_missions = sorted(set(save.seen_missions) | {m.id for m in contracts})
        save.store()


def cmd_take(args) -> None:
    save, missions = Save.load(), load_all()
    m = missions.get(args.id)
    if m is None:
        sys.exit(f"Nie ma zlecenia {args.id}. Zobacz: quest")
    if m.id not in [a.id for a in available(save, missions)] and m.id not in save.completed:
        sys.exit("To zlecenie jest jeszcze zablokowane.")
    _take(m, save)
    console.print(f"\nTwój plik: [cyan]player/{m.id}/{m.module}.py[/]\n"
                  f"Odpal [bold]quest watch[/] w drugim terminalu i pisz. Tests lecą przy każdym zapisie.\n"
                  f"Albo następnym razem po prostu: [bold]quest mission[/]")


def _take(m: Mission, save: Save) -> None:
    target = workdir(m)
    if not target.exists():
        shutil.copytree(m.starter, target)
    if save.active != m.id:
        save.active = m.id
        save.store()
        state.log("take", mission=m.id)
    console.print(Panel(Markdown(m.readme.read_text()), title=f"📄 {m.title}", border_style="yellow"))


def next_mission(save: Save, missions: dict[str, Mission]) -> Mission | None:
    candidates = sorted(available(save, missions), key=lambda x: x.difficulty)
    return candidates[0] if candidates else None


def editor_command() -> list[str]:
    """QUEST_EDITOR wins; then VS Code or Cursor, also when their shell command is not installed; then TextEdit."""
    if custom := os.environ.get("QUEST_EDITOR"):
        return shlex.split(custom)
    for name, app in (("code", "Visual Studio Code"), ("cursor", "Cursor")):
        bundled = Path(f"/Applications/{app}.app/Contents/Resources/app/bin/{name}")
        if found := shutil.which(name) or (str(bundled) if bundled.exists() else None):
            return [found]
    return ["open", "-t"]


def _open_in_editor(m: Mission) -> None:
    file, editor = workdir(m) / f"{m.module}.py", editor_command()
    targets = [file] if editor[0] == "open" else [workdir(m), m.readme, file]
    try:
        subprocess.Popen([*editor, *map(str, targets)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except OSError:
        console.print(f"[yellow]Nie udało się otworzyć edytora ({editor[0]}). Otwórz ręcznie: player/{m.id}/{m.module}.py[/]")


def cmd_factory(args) -> None:
    from .server import serve

    serve(browser=not getattr(args, "no_browser", False))


def cmd_play(args) -> None:
    """One command from 'nie chce mi się' to writing code: take the next mission, open the editor, watch tests."""
    save, missions = Save.load(), load_all()
    m = missions[save.active] if save.active else next_mission(save, missions)
    if m is None:
        sys.exit("Biurko puste. Mistrz gry dorzuci nowe zlecenia w nocy (albo: quest gm run).")
    _take(m, save)
    _open_in_editor(m)
    console.print(f"✏️  Otwieram [cyan]player/{m.id}/{m.module}.py[/] (~{ui.minutes(m)} min). Testy startują...")
    cmd_watch(args)


def _mark_played() -> None:
    save = Save.load()
    save.mark_played()
    save.store()


def _active(save: Save, missions: dict[str, Mission]) -> Mission:
    if not save.active:
        sys.exit("Brak aktywnego zlecenia. Zobacz: quest")
    return missions[save.active]


def cmd_test(args) -> None:
    save, missions = Save.load(), load_all()
    m = _active(save, missions)
    run = run_tests(workdir(m), [m.tests])
    state.log("test_run", mission=m.id, passed=run.passed, total=run.total)
    _mark_played()
    ui.show_run(run, "Tests")
    if run.green:
        console.print("[bold green]All green. Teraz quest submit (czekają jeszcze hidden tests).[/]")


def cmd_watch(args) -> None:
    from watchfiles import watch

    save, missions = Save.load(), load_all()
    m = _active(save, missions)
    best = runs = 0

    def check():
        nonlocal best, runs
        run = run_tests(workdir(m), [m.tests])
        runs += 1
        state.log("test_run", mission=m.id, passed=run.passed, total=run.total)
        if runs == 1:
            _mark_played()
        if run.green:
            ui.play("pass")
        elif run.passed > best:
            ui.play("progress")
        elif run.failures and run.failures[0].name == ui.LOAD_ERROR:
            ui.play("fail")
        best = max(best, run.passed)
        return ui.watch_screen(m, run, best, runs, datetime.now().strftime("%H:%M:%S"))

    with ui.live(check()) as screen:
        for _ in watch(workdir(m)):
            screen.update(check())


def cmd_submit(args) -> None:
    save, missions = Save.load(), load_all()
    m = _active(save, missions)
    save.attempts[m.id] = save.attempts.get(m.id, 0) + 1
    save.mark_played()
    run = run_tests(workdir(m), [m.tests, m.hidden_tests])
    state.log("submit", mission=m.id, passed=run.passed, total=run.total, attempt=save.attempts[m.id])
    ui.show_run(run, "Tests + hidden tests", show_passed=False)
    if not run.green:
        save.store()
        ui.play("fail")
        console.print("[red]Klient odrzucił dostawę.[/] Popraw i zrób submit jeszcze raz (hidden tests sprawdzają edge case'y).")
        return

    ready_before = state.readiness(save, missions)
    xp_before = save.xp
    hints = save.hints.get(m.id, 0)
    first_try = save.attempts[m.id] == 1
    gained = max(m.xp + (m.xp // 2 if first_try else 0) - hints * (m.xp // 5), m.xp // 4)
    save.xp += gained
    save.completed[m.id] = Completion(date.today().isoformat(), save.attempts[m.id], hints, first_try)
    save.active = None
    save.store()
    state.log("complete", mission=m.id, xp=gained, first_try=first_try, hints=hints)

    extra = []
    if random.random() < 0.35:
        extra.append(f"🎁 Łup: [magenta]{random.choice(LOOT)}[/]")
    skills = {s.key: s.name.split(" (")[0] for s in state.load_skills()}
    gains = ", ".join(f"+{pts} {skills.get(k, k)}" for k, pts in m.skills.items())
    extra.append(f"📈 Gotowość na oferty AI: {ready_before:.0%} → [bold cyan]{state.readiness(save, missions):.0%}[/]  [grey62]({gains})[/]")
    unlocked = [x.title for x in available(save, missions) if m.id in x.requires]
    if unlocked:
        extra.append("🔓 Odblokowane: " + ", ".join(f"[bold]{u}[/]" for u in unlocked))
    extra.append(f"📚 Reference solution do porównania: [cyan]content/{m.act}/{m.id}/solution/[/]")
    nxt = next_mission(save, missions)
    if nxt:
        extra.append(f"\n➡  Następne: [bold]quest mission[/]  {nxt.title} [grey62](~{ui.minutes(nxt)} min, {nxt.xp} XP)[/]")
    extra.append("Jak było? [bold]quest rate fire|meh|boring \"komentarz\"[/]   Code review: [bold]quest review[/]")
    ui.celebrate(m, gained, first_try, xp_before, state.level, extra)


def _ask_claude(prompt: str) -> str:
    if not shutil.which("claude"):
        sys.exit("Brak CLI `claude` w PATH.")
    with console.status("Claude myśli..."):
        out = subprocess.run(["claude", "-p", prompt], capture_output=True, text=True, timeout=300)
    return out.stdout.strip() or out.stderr.strip()


STYLE = ("Pisz po polsku, ale terminy programistyczne zostawiaj po angielsku "
         "(np. test, edge case, type hint, dependency injection, async, refactor).")


def cmd_hint(args) -> None:
    save, missions = Save.load(), load_all()
    m = _active(save, missions)
    n = save.hints.get(m.id, 0) + 1
    save.hints[m.id] = n
    save.store()
    state.log("hint", mission=m.id, level=n)
    code = (workdir(m) / f"{m.module}.py").read_text()
    run = run_tests(workdir(m), [m.tests])
    failing = "\n".join(f"- {f.name}: {f.message}" for f in run.failures) or run.crash[-800:]
    depth = {1: "Daj tylko kierunek: jedno zdanie, najwyżej 20 słów, bez kodu. Nazwij najwyżej jedną konstrukcję "
                "Pythona i nie opisuj struktury rozwiązania. Gracz ma sam wpaść na resztę.",
             2: "Wskaż konkretną funkcję/konstrukcję Pythona, której trzeba użyć, z analogią do C#. Bez gotowego rozwiązania."}
    prompt = (f"Jesteś mentorem w grze uczącej Pythona doświadczonego programistę .NET. {STYLE} Zwięźle.\n"
              f"{depth.get(n, 'Pokaż szkic rozwiązania najtrudniejszego fragmentu (max 10 linii).')}\n\n"
              f"ZADANIE:\n{m.readme.read_text()}\n\nKOD GRACZA:\n{code}\n\nFAILING TESTS:\n{failing}")
    console.print(Panel(Markdown(_ask_claude(prompt)), title=f"💡 Hint {n} (kosztuje {m.xp // 5} XP)",
                        border_style="blue"))


def cmd_review(args) -> None:
    save, missions = Save.load(), load_all()
    mission_id = args.id or (list(save.completed)[-1] if save.completed else None)
    if not mission_id:
        sys.exit("Najpierw ukończ jakieś zlecenie.")
    m = missions[mission_id]
    code = (workdir(m) / f"{m.module}.py").read_text()
    reference = (m.solution / f"{m.module}.py").read_text()
    prompt = ("Jesteś senior Python engineerem robiącym code review programiście, który przechodzi z C#/.NET do Pythona. "
              f"{STYLE} Konkretnie, max 15 punktów. Najpierw daj ocenę 'pythonic score' 1-10. "
              "Potem wypunktuj nawyki z C# widoczne w kodzie i pokaż idiomatyczną wersję każdego (krótkie snippety). "
              "Na koniec jedna rzecz, którą warto doczytać.\n\n"
              f"ZADANIE:\n{m.readme.read_text()}\n\nKOD GRACZA:\n{code}\n\nREFERENCE SOLUTION (dla kontekstu):\n{reference}")
    review = _ask_claude(prompt)
    state.log("review", mission=m.id)
    console.print(Panel(Markdown(review), title=f"🔍 Code review: {m.title}", border_style="magenta"))


def cmd_rate(args) -> None:
    save = Save.load()
    last = list(save.completed)[-1] if save.completed else save.active
    state.append_feedback({"at": datetime.now().isoformat(timespec="seconds"), "mission": last,
                           "rating": args.rating, "comment": " ".join(args.comment)})
    console.print("Zapisane. Mistrz gry weźmie to pod uwagę przy kolejnych zleceniach. 🙏")


def cmd_wish(args) -> None:
    text = " ".join(args.text)
    with state.BACKLOG.open("a") as f:
        f.write(f"- [ ] ({date.today().isoformat()}, gracz) {text}\n")
    state.log("wish", text=text)
    console.print("Dopisane do backlogu (gm/BACKLOG.md).")


def cmd_skills(args) -> None:
    save, missions = Save.load(), load_all()
    points = state.skill_points(save, missions)
    t = Table(title="🌳 Skill tree (waga = jak często chcą tego oferty)", border_style="grey50")
    for col in ("skill", "waga", "postęp", ""):
        t.add_column(col)
    for s in sorted(state.load_skills(), key=lambda s: -s.weight):
        p = min(points.get(s.key, 0) / s.target, 1.0)
        t.add_row(s.name, Text("●" * s.weight, style="yellow"), bar(p, 20, "green" if p >= 1 else "cyan"),
                  Text(f"{points.get(s.key, 0)}/{s.target}", style="grey62"))
    console.print(t)


def cmd_selfcheck(args) -> None:
    """Quality gate: starter must load but fail, reference solution must pass visible + hidden tests."""
    def check(m: Mission):
        return m, run_tests(m.starter, [m.tests]), run_tests(m.solution, [m.tests, m.hidden_tests])

    ok = True
    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(check, load_all().values()))
    for m, starter, solution in results:
        good = starter.loads and not starter.green and solution.green
        ok &= good
        mark = "[green]OK[/]" if good else "[red]FAIL[/]"
        console.print(f"{mark} {m.id}: starter {starter.passed}/{starter.total}, "
                      f"solution {solution.passed}/{solution.total}")
        if not starter.loads:
            console.print(f"    [red]✗[/] starter code się nie ładuje: {starter.failures[0].message if starter.failures else starter.crash[-500:]}")
        if not solution.green:
            for f in solution.failures:
                console.print(f"    [red]✗[/] {f.name}: {f.message[:200]}")
            if solution.crash:
                console.print(solution.crash[-1500:])
    with ThreadPoolExecutor(max_workers=4) as pool:
        problems = list(pool.map(lambda lv: (lv, check_level(lv)), load_levels().values()))
    for lv, problem in problems:
        ok &= problem is None
        console.print(f"[red]FAIL[/] levels/{lv.id}: {escape(problem)}" if problem else f"[green]OK[/] levels/{lv.id}")
    with ThreadPoolExecutor(max_workers=4) as pool:
        problems = list(pool.map(lambda hack: (hack, check_hack(hack)), load_hacks().values()))
    with ThreadPoolExecutor(max_workers=4) as pool:
        outages = list(pool.map(lambda outage: (outage, check_outage(outage)), load_outages().values()))
    for outage, problem in outages:
        ok &= problem is None
        console.print(f"[red]FAIL[/] outages/{outage.id}: {escape(problem)}" if problem else f"[green]OK[/] outages/{outage.id}")
    for task in load_tasks().values():
        problem = check_task(task)
        ok &= problem is None
        console.print(f"[red]FAIL[/] street/{task.id}: {escape(problem)}" if problem else f"[green]OK[/] street/{task.id}")
    problem = check_drone()
    ok &= problem is None
    console.print(f"[red]FAIL[/] drone: {escape(problem)}" if problem else "[green]OK[/] drone")
    problem = check_case()
    ok &= problem is None
    console.print(f"[red]FAIL[/] case: {escape(problem)}" if problem else "[green]OK[/] case")
    problem = check_rival()
    ok &= problem is None
    console.print(f"[red]FAIL[/] rival: {escape(problem)}" if problem else "[green]OK[/] rival")
    for hack, problem in problems:
        ok &= problem is None
        console.print(f"[red]FAIL[/] city/{hack.id}: {escape(problem)}" if problem else f"[green]OK[/] city/{hack.id}")
    jobs = load_jobs()
    with ThreadPoolExecutor(max_workers=4) as pool:
        problems = list(pool.map(lambda job: (job, check_job(jobs, job)), jobs.values()))
    for job, problem in problems:
        ok &= problem is None
        console.print(f"[red]FAIL[/] workshop/{job.id}: {escape(problem)}" if problem else f"[green]OK[/] workshop/{job.id}")
    sys.exit(0 if ok else 1)


def cmd_gm(args) -> None:
    from . import gm

    gm.main(args)


def _show_patch_notes(save: Save) -> None:
    if not CHANGELOG.exists():
        return
    text = CHANGELOG.read_text()
    newest = next((line for line in text.splitlines() if line.startswith("## ")), "")
    if newest and newest != save.last_seen_changelog:
        section = text.split(newest, 1)[1].split("\n## ", 1)[0]
        console.print(Panel(Markdown(newest + section), title="📰 Patch notes", border_style="magenta"))
        save.last_seen_changelog = newest
        save.store()


def main() -> None:
    p = argparse.ArgumentParser(prog="quest", description="Dziennik laboratorium AI")
    sub = p.add_subparsers(dest="cmd")
    factory = sub.add_parser("play", help="graficzna fabryka w przeglądarce (to samo co samo `quest`)")
    factory.add_argument("--no-browser", action="store_true")
    factory.set_defaults(fn=cmd_factory)
    sub.add_parser("status").set_defaults(fn=cmd_status)
    take = sub.add_parser("take")
    take.add_argument("id")
    take.set_defaults(fn=cmd_take)
    sub.add_parser("mission").set_defaults(fn=cmd_play)
    sub.add_parser("test").set_defaults(fn=cmd_test)
    sub.add_parser("watch").set_defaults(fn=cmd_watch)
    sub.add_parser("submit").set_defaults(fn=cmd_submit)
    sub.add_parser("hint").set_defaults(fn=cmd_hint)
    review = sub.add_parser("review")
    review.add_argument("id", nargs="?")
    review.set_defaults(fn=cmd_review)
    rate = sub.add_parser("rate")
    rate.add_argument("rating", choices=["fire", "meh", "boring"])
    rate.add_argument("comment", nargs="*")
    rate.set_defaults(fn=cmd_rate)
    wish = sub.add_parser("wish")
    wish.add_argument("text", nargs="+")
    wish.set_defaults(fn=cmd_wish)
    sub.add_parser("skills").set_defaults(fn=cmd_skills)
    sub.add_parser("selfcheck").set_defaults(fn=cmd_selfcheck)
    gm = sub.add_parser("gm", help="game master: run | report | install | uninstall")
    gm.add_argument("action", choices=["run", "report", "install", "uninstall"])
    gm.add_argument("--hour", type=int, default=3)
    gm.set_defaults(fn=cmd_gm)
    args = p.parse_args()
    try:
        (getattr(args, "fn", None) or cmd_factory)(args)
    except KeyboardInterrupt:
        console.print("\nDo zobaczenia w labie. 👋")
