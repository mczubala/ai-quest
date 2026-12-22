import os
import subprocess
import sys
from pathlib import Path


def connect(**extra):
    env = {k: v for k, v in os.environ.items() if k != "ORA_KEY"} | extra
    return subprocess.run([sys.executable, "connect.py"], capture_output=True, text=True, env=env)


def test_old_key_is_gone():
    left = [str(p) for p in Path(".").rglob("*.*") if p.name != "ci_check.py" and p.suffix in {".py", ".md", ".txt", ".toml", ".json"} and "ora-9f31" in p.read_text()]
    assert not left, f"Stary klucz nadal leży w: {', '.join(left)}"


def test_key_comes_from_outside():
    out = connect(ORA_KEY="proba-7788")
    assert out.returncode == 0, "Z ustawionym ORA_KEY program nadal kończy się błędem."
    assert "7788" in out.stdout, "Program nie używa klucza podanego w ORA_KEY."


def test_missing_key_stops_the_program():
    out = connect()
    assert out.returncode != 0, "Bez ORA_KEY program działa dalej, jakby nic się nie stało. Ma stanąć."
    assert "ORA_KEY" in out.stderr + out.stdout, "Program staje, ale komunikat nie mówi, że brakuje ORA_KEY."
