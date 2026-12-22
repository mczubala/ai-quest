"""The factory: running player code, earning stars and coins, and refusing requests from other sites."""

import http.client
import json
import threading
import time
from datetime import date, timedelta
from http.server import ThreadingHTTPServer

import pytest

from quest import game
from quest.game import Game, Refused
from quest.levels import load_levels, run_level
from quest.server import Handler

FIRST, SECOND = "01-return", "02-elif"
LEVELS = load_levels()


@pytest.fixture(autouse=True)
def fresh_save(tmp_path, monkeypatch):
    monkeypatch.setattr(game, "SAVE", tmp_path / "game.json")
    monkeypatch.setattr(game.state, "STATE", tmp_path)
    monkeypatch.setattr(game.state, "TELEMETRY", tmp_path / "telemetry.jsonl")


def test_error_points_at_the_players_line():
    report = run_level(LEVELS[FIRST], "def sort(doc:\n    pass")
    assert not report["passed"] and report["error"]["line"] == 1


def test_endless_loop_is_stopped(monkeypatch):
    monkeypatch.setattr("quest.levels.TIMEOUT", 1)
    assert "zawiesiła" in run_level(LEVELS[FIRST], "while True: pass")["error"]["text"]


def test_fixing_a_machine_pays_once_and_opens_the_next():
    with pytest.raises(Refused):
        game.play(SECOND, "")
    first = game.play(FIRST, LEVELS[FIRST].solution)
    assert first["stars"] == [True, True, True] and first["coins"] == 300 and first["first_win"]
    assert game.play(FIRST, LEVELS[FIRST].solution)["coins"] == 0
    assert not game.play(SECOND, LEVELS[SECOND].code)["passed"]


def test_peeking_costs_a_star():
    game.peek(FIRST)
    assert game.play(FIRST, LEVELS[FIRST].solution)["coins"] == 200


def test_machines_earn_while_away_up_to_the_cap():
    game.play(FIRST, LEVELS[FIRST].solution)
    saved = Game.load()
    saved.paid_until = time.time() - 100 * 3600
    saved.store()
    assert game.view()["earned"] == 3 * game.COINS_PER_STAR_HOUR * game.OFFLINE_CAP_HOURS
    assert game.view()["earned"] == 0


def test_recording_shows_which_line_decided_and_what_it_saw():
    steps = run_level(LEVELS["06-dict-get"], LEVELS["06-dict-get"].code)["steps"]
    crash = next(s for s in steps if "error" in s)
    assert crash["line"] == 4 and crash["call"] == 2 and crash["vars"] == {"doc": "'sample'"}


def test_recording_does_not_report_await_as_an_error_or_a_result():
    level = LEVELS["12-async"]
    steps = run_level(level, level.solution)["steps"]
    assert not any("error" in s for s in steps)
    assert sum("returned" in s for s in steps) == 1


def test_recording_is_capped():
    code = "def sort(doc):\n    for i in range(100_000):\n        pass\n    return 'archive'"
    report = run_level(LEVELS[FIRST], code)
    assert report["passed"] and len(report["steps"]) == 400


def test_emergency_mode_pays_once_and_never_leaves_debt():
    with pytest.raises(Refused):
        game.play_hard(FIRST, "")
    game.play(FIRST, LEVELS[FIRST].solution)
    assert game.play_hard(FIRST, LEVELS[FIRST].code)["coins"] == -25
    assert game.play_hard(FIRST, LEVELS[FIRST].solution)["coins"] == 300
    assert game.play_hard(FIRST, LEVELS[FIRST].solution)["coins"] == 0
    saved = Game.load()
    saved.coins = 10
    saved.store()
    assert game.play_hard(FIRST, LEVELS[FIRST].code)["coins"] == -10
    assert Game.load().levels[FIRST].code == LEVELS[FIRST].solution


def test_old_fix_breaks_down_until_emergency_mode():
    game.play(FIRST, LEVELS[FIRST].solution)
    assert game.view()["incident"] is None
    saved = Game.load()
    saved.levels[FIRST].fixed_on = (date.today() - timedelta(days=game.INCIDENT_DAYS)).isoformat()
    saved.store()
    seen = game.view()
    assert seen["incident"] == FIRST and seen["per_hour"] == 0
    assert next(lv for lv in seen["levels"] if lv["id"] == FIRST)["incident"]
    assert not game.play_hard(FIRST, LEVELS[FIRST].code)["passed"]
    assert game.view()["incident"] == FIRST
    game.play_hard(FIRST, LEVELS[FIRST].solution)
    seen = game.view()
    assert seen["incident"] is None and seen["per_hour"] == 4 * game.COINS_PER_STAR_HOUR


def test_saves_from_before_incidents_start_the_clock_today():
    game.play(FIRST, LEVELS[FIRST].solution)
    saved = Game.load()
    saved.levels[FIRST].fixed_on = ""
    saved.store()
    assert game.view()["incident"] is None
    assert Game.load().levels[FIRST].fixed_on == date.today().isoformat()


def test_shop_needs_coins():
    with pytest.raises(Refused):
        game.buy("lamps")
    game.play(FIRST, LEVELS[FIRST].solution)
    game.buy("lamps")
    assert Game.load().shop == ["lamps"]


@pytest.mark.parametrize("headers, status", [
    ({}, 403),
    ({"X-Quest-Token": "guess"}, 403),
    ({"X-Quest-Token": Handler.token, "Host": "evil.example"}, 403),
    ({"X-Quest-Token": Handler.token}, 200),
])
def test_only_the_games_own_page_can_run_code(headers, status):
    try:
        server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    except PermissionError:
        pytest.skip("no sockets in the game master's sandbox")
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        conn = http.client.HTTPConnection("127.0.0.1", server.server_address[1])
        conn.request("POST", "/api/run", json.dumps({"level": FIRST, "code": LEVELS[FIRST].solution}), headers)
        assert conn.getresponse().status == status
    finally:
        server.shutdown()
        server.server_close()
