"""Correct code passes, also when it is written differently from ours or the street has nothing to offer."""

import json
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

from quest import server, street

TASKS = street.load_tasks()


def judged(task_id: str, code: str, **changes) -> dict:
    return street.judge(TASKS[task_id], code, street.other_street(4) | changes)



def test_tie_may_be_settled_either_way():
    cars = [{"id": f"car:{i}", "plate": f"A-{i}", "color": "red", "speed": 30, "distance": i, "patrol": i == 0} for i in range(6)]
    fastest = 'mine = sorted([c for c in cars if not c["patrol"]], key=lambda c: c["speed"])\nstop(mine[-{}:])'
    assert judged("05-top-k", fastest.format(3), cars=cars)["passed"]
    assert not judged("05-top-k", fastest.format(2), cars=cars)["passed"]
    assert not judged("05-top-k", "stop(cars[:3])", cars=cars)["passed"], "a patrol is not as good as a civilian car"


def test_outdated_server_says_so_instead_of_rejecting_the_code(monkeypatch):
    web = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
    threading.Thread(target=web.serve_forever, daemon=True).start()
    monkeypatch.setattr(server.Handler, "started_with", 0)
    call = urllib.request.Request(f"http://127.0.0.1:{web.server_address[1]}/api/city-test", b"{}", {"X-Quest-Token": server.Handler.token})
    try:
        urllib.request.urlopen(call)
        raise AssertionError("an outdated server must not judge code")
    except urllib.error.HTTPError as answer:
        assert "uv run quest" in json.load(answer)["error"]
    finally:
        web.shutdown()
        web.server_close()


def test_hall_shows_the_exact_values_the_code_has_to_compare_and_return():
    """The belt says "umowa" and the code gets "contract": without both the player can only guess."""
    from quest import game
    from quest.levels import load_levels

    level = load_levels()["02-elif"]
    assert '"contract"' in level.gets and '"legal"' in level.gives
    shown = {e["value"]: e["label"] for e in game.preview("01-return")["events"]}
    assert shown == {'"invoice"': "faktura"}
