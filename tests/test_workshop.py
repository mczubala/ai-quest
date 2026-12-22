"""The workshop: a project on disk, a terminal without a shell, and CI that decides whether a job is closed."""

import os
import sys

import pytest

from quest import game, workshop
from quest.game import Game, Refused

JOBS = workshop.load_jobs()
FIRST, SECOND, *_ = JOBS


@pytest.fixture(autouse=True)
def fresh_save(tmp_path, monkeypatch):
    monkeypatch.setattr(game, "SAVE", tmp_path / "game.json")
    monkeypatch.setattr(game.state, "STATE", tmp_path)
    monkeypatch.setattr(game.state, "TELEMETRY", tmp_path / "telemetry.jsonl")
    monkeypatch.setattr(workshop, "PROJECT", tmp_path / "player" / "ora")
    monkeypatch.setattr(workshop, "BACKUP", tmp_path / "player" / "ora-kopia")


def solve(job_id):
    for name, text in workshop.project_files(JOBS[job_id].overlay("solution")).items():
        workshop.save(name, text)


def test_traceback_names_files_the_way_the_player_sees_them():
    workshop.view()
    result = workshop.terminal("python main.py")
    assert result["code"] == 1
    assert 'File "ora/energy.py", line 4' in result["output"] and result["output"].endswith("KeyError: 'energy'")


def test_closing_a_job_pays_once_and_brings_the_next_ones_files():
    assert not workshop.submit()["passed"]
    solve(FIRST)
    assert workshop.submit()["coins"] == workshop.PRIZE
    seen = workshop.view()
    assert seen["current"] == SECOND and "ora/alarms.py" in seen["files"]
    assert 'row["kwh"]' in seen["files"]["ora/energy.py"], "the player's own fix stays in the project"
    assert not workshop.submit()["passed"]


def test_looking_at_the_solution_halves_the_prize():
    workshop.view()
    assert "hint" in workshop.hint(0)
    assert "ora/energy.py" in workshop.hint(len(JOBS[FIRST].hints))["solution"]
    solve(FIRST)
    assert workshop.submit()["coins"] == workshop.PRIZE // 2


def test_ci_demands_a_test_that_catches_the_old_bug(tmp_path):
    job = JOBS["04-wlasny-test"]
    workshop.build(JOBS, job.id, tmp_path / "p")
    workshop._copy(job.overlay("solution") / "ora", tmp_path / "p" / "ora")  # fixed, but nothing tests it
    steps = workshop.ci(job, tmp_path / "p")
    assert [s.ok for s in steps] == [True, False, None]


def test_reset_restores_the_job_and_keeps_a_copy():
    workshop.view()
    workshop.save("main.py", "moje = 1\n")
    assert "build_report" in workshop.reset()["files"]["main.py"]
    assert (workshop.BACKUP / "main.py").read_text() == "moje = 1\n"


@pytest.mark.parametrize("name", ["../../escape.py", "/tmp/escape.py", ".venv/x.py", "ora/../../x.py", "run.sh", "nowhere/x.py"])
def test_saving_stays_inside_the_project(name):
    workshop.view()
    with pytest.raises(Refused):
        workshop.save(name, "x")


@pytest.mark.parametrize("line", ["curl example.com", "ls | wc", "bash -c ls", "python", "uv add httpx", "X=1", "cat 'a"])
def test_terminal_refuses_what_it_does_not_support(line):
    assert workshop.terminal(line)["code"] == 127


def test_terminal_passes_environment_variables():
    code = "import os; print(os.environ['ORA_KEY'])"
    assert workshop.terminal(f'ORA_KEY=abc uv run python -c "{code}"')["output"] == "abc"


@pytest.mark.skipif(sys.platform != "darwin" or "QUEST_SANDBOXED" in os.environ, reason="macOS only, does not nest")
def test_programs_cannot_write_outside_the_project(tmp_path):
    workshop.view()
    assert workshop.terminal(f"touch {tmp_path}/hack.txt")["code"] != 0
    assert workshop.terminal("touch ora/new.py")["code"] == 0
    assert not (tmp_path / "hack.txt").exists()


def test_saves_from_before_the_workshop_still_load():
    game.SAVE.write_text('{"coins": 5, "levels": {}, "shop": [], "play_days": [], "paid_until": 0}')
    assert Game.load().jobs == {} and workshop.view()["current"] == FIRST
