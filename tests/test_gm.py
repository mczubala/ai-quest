"""Game master safety: what it writes must not reach the player's files, and a crash must not block the next night."""

import os
import signal
import subprocess
import sys

import pytest

from quest import cli, gm, sandbox
from quest.missions import load_all
from quest.runner import run_tests

needs_sandbox = pytest.mark.skipif(sys.platform != "darwin" or "QUEST_SANDBOXED" in os.environ,
                                   reason="macOS only, and sandbox-exec cannot be nested")


@needs_sandbox
def test_sandbox_allows_writes_only_in_the_worktree(tmp_path):
    inside, outside = tmp_path / "worktree", tmp_path / "outside"
    inside.mkdir()
    outside.mkdir()
    assert sandbox.run(["touch", "ok"], inside).returncode == 0
    assert sandbox.run(["touch", str(outside / "hack")], inside).returncode != 0
    assert (inside / "ok").exists() and not (outside / "hack").exists()


@needs_sandbox
def test_sandbox_blocks_network(tmp_path):
    connect = "import socket; s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.connect(('1.1.1.1', 53))"
    subprocess.run([sys.executable, "-c", connect], check=True)
    assert "not permitted" in sandbox.run([sys.executable, "-c", connect], tmp_path).stderr


def test_lock_is_exclusive_and_survives_a_killed_process(tmp_path, monkeypatch):
    monkeypatch.setattr(gm.state, "STATE", tmp_path)
    monkeypatch.setattr(gm, "LOCK", tmp_path / "gm.lock")
    code = ("import sys, time; from pathlib import Path; from quest import gm; gm.LOCK = Path(sys.argv[1])\n"
            "with gm._lock() as ok: print(ok, flush=True); time.sleep(60)")
    holder = subprocess.Popen([sys.executable, "-c", code, str(gm.LOCK)], stdout=subprocess.PIPE, text=True)
    assert holder.stdout.readline().strip() == "True"
    with gm._lock() as acquired:
        assert not acquired
    holder.send_signal(signal.SIGKILL)
    holder.wait()
    with gm._lock() as acquired:
        assert acquired


def test_notification_keeps_polish_characters():
    script = gm._notification_script("🧪 AI Quest", 'Zażółć "gęślą" jaźń')
    assert "Zażółć" in script and "\\u" not in script and '\\"gęślą\\"' in script


def test_starter_with_syntax_error_does_not_load(tmp_path):
    mission = load_all()["01-linq-orders"]
    (tmp_path / "orders.py").write_text("def broken(:\n")
    assert not run_tests(tmp_path, [mission.tests]).loads
    assert run_tests(mission.starter, [mission.tests]).loads


def test_custom_editor_can_have_arguments(monkeypatch):
    monkeypatch.setenv("QUEST_EDITOR", "subl --new-window")
    assert cli.editor_command() == ["subl", "--new-window"]
