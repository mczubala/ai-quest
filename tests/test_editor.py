"""The code editor's suggestions and quote handling, run in node on the real script."""

import json
import shutil
import subprocess

import pytest

from quest.levels import ROOT

pytestmark = pytest.mark.skipif(not shutil.which("node"), reason="needs node")
RIVAL = 'rival = {"owner": "KRUK-OPS", "obeys": ["siadaj"], "blocked": ["hasło"], "limit": 80}'


def js(expression: str):
    script = (ROOT / "quest/web/editor.js").read_text() + f"\nconsole.log(JSON.stringify({expression}))"
    return json.loads(subprocess.run(["node", "-e", script], capture_output=True, text=True, check=True).stdout)


def suggest(before: str, data: str = RIVAL) -> list[str]:
    return js(f"completions({json.dumps(before)}, {json.dumps(before)}, {json.dumps(data)}).list")


def test_keys_come_from_the_data_the_player_sees():
    assert suggest('def note(rival):\n    x = rival["') == ["owner", "obeys", "blocked", "limit"]
    assert suggest('def note(rival):\n    x = rival.get("bl') == ["blocked"]


def test_names_come_from_the_players_own_code():
    assert "words" in suggest("words = []\nfor w in wo")


def test_nothing_is_suggested_inside_text_and_comments():
    assert suggest('x = "ow') == []
    assert suggest("# ow") == []


def test_open_quote_ignores_apostrophes_in_text():
    assert js("""openQuote('x = "don\\'t"')""") == ""
    assert js("""openQuote('x = "don')""") == '"'
