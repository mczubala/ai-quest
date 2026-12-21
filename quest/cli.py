"""`quest` command: the whole game loop lives here."""

import argparse
import random
import shutil
import subprocess
import sys
from datetime import date, datetime

from rich.console import Console
from rich.markdown import Markdown
from rich.panel import Panel
from rich.progress_bar import ProgressBar
from rich.table import Table

from . import state
from .missions import ROOT, Mission, load_all
from .runner import TestRun, run_tests
from .state import Completion, Save

console = Console()
PLAYER = ROOT / "player"
CHANGELOG = ROOT / "gm" / "CHANGELOG.md"

LOOT = ["Kubek z logo vLLM", "Naklejka 'works on my GPU'", "Klucz API (testowy, spokojnie)",
        "Zapomniany prompt z 2023", "Kawa z ekspresu w serwerowni", "Gumowa kaczka do debugowania",
        "Token o wartości 0.0001 USD", "Mapa embeddingów (2D, mocno przybliżona)"]


def workdir(m: Mission):
    return PLAYER / m.id


def available(save: Save, missions: dict[str, Mission]) -> list[Mission]:
    return [m for m in missions.values()
            if m.id not in save.completed and all(r in save.completed for r in m.requires)]


def bar(value: float, width: int = 30) -> ProgressBar:
    return ProgressBar(total=1.0, completed=value, width=width)


# ---------- commands ----------

def cmd_status(args) -> None:
    save, missions = Save.load(), load_all()
    lvl, title, into, need = state.level(save.xp)
    ready = state.readiness(save, missions)

    _show_patch_notes(save)

    head = Table.grid(padding=(0, 2))
    head.add_row("[bold]Poziom[/]", f"{lvl} · {title}", bar(into / need if need else 1), f"{save.xp} XP")
    head.add_row("[bold]Gotowość na oferty AI[/]", f"{ready:.0%}", bar(ready), "")
    week = state.days_this_week(save)
    head.add_row("[bold]Ten tydzień[/]", f"{week}/{state.WEEKLY_GOAL} dni", bar(min(week / state.WEEKLY_GOAL, 1)), "")
    console.print(Panel(head, title="🧪 Dziennik laboratorium AI", border_style="cyan"))

    if save.active:
        m = missions[save.active]
        console.print(f"[yellow]▶ Aktywne zlecenie:[/] [bold]{m.title}[/] → edytuj [cyan]player/{m.id}/{m.module}.py[/]"
                      f"  ([dim]quest watch[/] / [dim]quest submit[/])")

    contracts = available(save, missions)[:3]
    if contracts:
        t = Table(title="📬 Zlecenia na biurku", show_lines=False, border_style="dim")
        t.add_column("id", style="cyan")
        t.add_column("zlecenie")
        t.add_column("typ")
        t.add_column("trudność")
        t.add_column("XP", justify="right")
        for m in contracts:
            t.add_row(m.id, f"[bold]{m.title}[/]\n[dim]{m.teaser}[/]", m.kind, "★" * m.difficulty, str(m.xp))
        console.print(t)
        if not save.active:
            console.print(f"Weź zlecenie: [bold]quest take {contracts[0].id}[/]")
    elif not save.active:
        console.print("[green]Biurko puste. Mistrz gry dorzuci nowe zlecenia (quest wish \"...\" żeby coś zamówić).[/]")


def cmd_take(args) -> None:
    save, missions = Save.load(), load_all()
    m = missions.get(args.id)
    if m is None:
        sys.exit(f"Nie ma zlecenia {args.id}. Zobacz: quest")
    if m.id not in [a.id for a in available(save, missions)] and m.id not in save.completed:
        sys.exit("To zlecenie jest jeszcze zablokowane.")
    target = workdir(m)
    if not target.exists():
        shutil.copytree(m.starter, target)
    save.active = m.id
    save.store()
    state.log("take", mission=m.id)
    console.print(Panel(Markdown(m.readme.read_text()), title=f"📄 {m.title}", border_style="yellow"))
    console.print(f"\nTwój plik: [cyan]player/{m.id}/{m.module}.py[/]\n"
                  f"Odpal [bold]quest watch[/] w drugim terminalu i pisz. Testy lecą przy każdym zapisie.")


def _active(save: Save, missions: dict[str, Mission]) -> Mission:
    if not save.active:
        sys.exit("Brak aktywnego zlecenia. Zobacz: quest")
    return missions[save.active]


def _show_run(run: TestRun, label: str) -> None:
    if run.crash:
        console.print(Panel(run.crash[-1500:], title="💥 Kod się nie uruchamia", border_style="red"))
        return
    color = "green" if run.green else "red"
    row = Table.grid(padding=(0, 2))
    row.add_row(f"[{color}]{label}: {run.passed}/{run.total}[/]", bar(run.passed / max(run.total, 1), 40))
    console.print(row)
    for f in run.failures[:5]:
        console.print(f"  [red]✗[/] {f.test}  [dim]{f.message[:160]}[/]")


def cmd_test(args) -> None:
    save, missions = Save.load(), load_all()
    m = _active(save, missions)
    run = run_tests(workdir(m), [m.tests])
    state.log("test_run", mission=m.id, passed=run.passed, total=run.total)
    _show_run(run, "Testy")
    if run.green:
        console.print("[bold green]Wszystko zielone. Teraz quest submit (są jeszcze testy ukryte).[/]")


def cmd_watch(args) -> None:
    from watchfiles import watch

    save, missions = Save.load(), load_all()
    m = _active(save, missions)
    console.print(f"👀 Obserwuję [cyan]player/{m.id}/[/]. Ctrl+C kończy.")
    cmd_test(args)
    best = 0
    for _ in watch(workdir(m)):
        console.rule(datetime.now().strftime("%H:%M:%S"))
        run = run_tests(workdir(m), [m.tests])
        state.log("test_run", mission=m.id, passed=run.passed, total=run.total)
        _show_run(run, "Testy")
        if run.passed > best and not run.green:
            console.print(f"[green]+{run.passed - best} ✓  idzie![/]")
        best = max(best, run.passed)
        if run.green:
            console.print("[bold green]🎉 Wszystko zielone. Teraz quest submit.[/]")


def cmd_submit(args) -> None:
    save, missions = Save.load(), load_all()
    m = _active(save, missions)
    save.attempts[m.id] = save.attempts.get(m.id, 0) + 1
    run = run_tests(workdir(m), [m.tests, m.hidden_tests])
    state.log("submit", mission=m.id, passed=run.passed, total=run.total, attempt=save.attempts[m.id])
    _show_run(run, "Testy jawne + ukryte")
    if not run.green:
        save.store()
        console.print("[red]Klient odrzucił dostawę.[/] Popraw i spróbuj jeszcze raz (testy ukryte sprawdzają przypadki brzegowe).")
        return

    ready_before = state.readiness(save, missions)
    lvl_before = state.level(save.xp)[0]
    hints = save.hints.get(m.id, 0)
    first_try = save.attempts[m.id] == 1
    gained = m.xp + (m.xp // 2 if first_try else 0) - hints * (m.xp // 5)
    gained = max(gained, m.xp // 4)
    save.xp += gained
    save.completed[m.id] = Completion(date.today().isoformat(), save.attempts[m.id], hints, first_try)
    save.active = None
    save.store()
    state.log("complete", mission=m.id, xp=gained, first_try=first_try, hints=hints)

    lines = [f"[bold green]+{gained} XP[/]" + ("  [yellow](bonus za pierwsze podejście!)[/]" if first_try else "")]
    if random.random() < 0.35:
        lines.append(f"🎁 Łup: [magenta]{random.choice(LOOT)}[/]")
    lvl_after, title, *_ = state.level(save.xp)
    if lvl_after > lvl_before:
        lines.append(f"[bold yellow]⬆ AWANS! Poziom {lvl_after}: {title}[/]")
    ready_after = state.readiness(save, missions)
    lines.append(f"Gotowość na oferty AI: {ready_before:.0%} → [bold]{ready_after:.0%}[/]")
    unlocked = [x.title for x in available(save, missions) if m.id in x.requires]
    if unlocked:
        lines.append("🔓 Odblokowane: " + ", ".join(unlocked))
    lines.append(f"\nRozwiązanie wzorcowe do porównania: [cyan]content/{m.act}/{m.id}/solution/[/]")
    console.print(Panel("\n".join(lines), title=f"✅ {m.title}", border_style="green"))
    console.print("Jak było? [bold]quest rate fire|meh|boring \"opcjonalny komentarz\"[/]   "
                  "Senior review twojego kodu: [bold]quest review[/]")


def _ask_claude(prompt: str) -> str:
    if not shutil.which("claude"):
        sys.exit("Brak CLI `claude` w PATH.")
    with console.status("Claude myśli..."):
        out = subprocess.run(["claude", "-p", prompt], capture_output=True, text=True, timeout=300)
    return out.stdout.strip() or out.stderr.strip()


def cmd_hint(args) -> None:
    save, missions = Save.load(), load_all()
    m = _active(save, missions)
    n = save.hints.get(m.id, 0) + 1
    save.hints[m.id] = n
    save.store()
    state.log("hint", mission=m.id, level=n)
    code = (workdir(m) / f"{m.module}.py").read_text()
    run = run_tests(workdir(m), [m.tests])
    failing = "\n".join(f"- {f.test}: {f.message}" for f in run.failures) or run.crash[-800:]
    depth = {1: "Daj tylko kierunek: jedno zdanie, najwyżej 20 słów, bez kodu. Nazwij najwyżej jedną konstrukcję "
                "Pythona i nie opisuj struktury rozwiązania. Gracz ma sam wpaść na resztę.",
             2: "Wskaż konkretną funkcję/konstrukcję Pythona, której trzeba użyć, z analogią do C#. Bez gotowego rozwiązania."}
    prompt = (f"Jesteś mentorem w grze uczącej Pythona doświadczonego programistę .NET. Odpowiadasz po polsku, zwięźle.\n"
              f"{depth.get(n, 'Pokaż szkic rozwiązania najtrudniejszego fragmentu (max 10 linii).')}\n\n"
              f"ZADANIE:\n{m.readme.read_text()}\n\nKOD GRACZA:\n{code}\n\nNIEPRZECHODZĄCE TESTY:\n{failing}")
    console.print(Panel(Markdown(_ask_claude(prompt)), title=f"💡 Podpowiedź {n} (kosztuje {m.xp // 5} XP)",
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
              "Po polsku, konkretnie, max 15 punktów. Najpierw daj ocenę 'pythoniczności' 1-10. "
              "Potem wypunktuj nawyki z C# widoczne w kodzie i pokaż idiomatyczną wersję każdego (krótkie snippety). "
              "Na koniec jedna rzecz, którą warto doczytać.\n\n"
              f"ZADANIE:\n{m.readme.read_text()}\n\nKOD GRACZA:\n{code}\n\nROZWIĄZANIE WZORCOWE (dla kontekstu):\n{reference}")
    review = _ask_claude(prompt)
    state.log("review", mission=m.id)
    console.print(Panel(Markdown(review), title=f"🔍 Senior review: {m.title}", border_style="magenta"))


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
    console.print("Dopisane do gm/BACKLOG.md.")


def cmd_skills(args) -> None:
    save, missions = Save.load(), load_all()
    points = state.skill_points(save, missions)
    t = Table(title="🌳 Umiejętności (waga = jak często chcą tego oferty)")
    for col in ("umiejętność", "waga", "postęp", ""):
        t.add_column(col)
    for s in sorted(state.load_skills(), key=lambda s: -s.weight):
        p = min(points.get(s.key, 0) / s.target, 1.0)
        t.add_row(s.name, "●" * s.weight, bar(p, 20), f"{points.get(s.key, 0)}/{s.target}")
    console.print(t)


def cmd_selfcheck(args) -> None:
    """Quality gate: starter must fail, reference solution must pass visible + hidden tests."""
    ok = True
    for m in load_all().values():
        starter = run_tests(m.starter, [m.tests])
        solution = run_tests(m.solution, [m.tests, m.hidden_tests])
        good = not starter.green and solution.green
        ok &= good
        mark = "[green]OK[/]" if good else "[red]FAIL[/]"
        console.print(f"{mark} {m.id}: starter {starter.passed}/{starter.total}, "
                      f"rozwiązanie {solution.passed}/{solution.total}")
        if not solution.green:
            for f in solution.failures:
                console.print(f"    [red]✗[/] {f.test}: {f.message[:200]}")
            if solution.crash:
                console.print(solution.crash[-1500:])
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
    sub.add_parser("status").set_defaults(fn=cmd_status)
    take = sub.add_parser("take")
    take.add_argument("id")
    take.set_defaults(fn=cmd_take)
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
    gm = sub.add_parser("gm", help="mistrz gry: run | report | install | uninstall")
    gm.add_argument("action", choices=["run", "report", "install", "uninstall"])
    gm.add_argument("--hour", type=int, default=3)
    gm.set_defaults(fn=cmd_gm)
    args = p.parse_args()
    try:
        (getattr(args, "fn", None) or cmd_status)(args)
    except KeyboardInterrupt:
        console.print("\nDo zobaczenia w labie. 👋")
