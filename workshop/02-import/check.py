import subprocess
import sys


def run(*args):
    out = subprocess.run([sys.executable, *args], capture_output=True, text=True)
    lines = out.stderr.strip().splitlines()
    assert out.returncode == 0, f"python {' '.join(args)} kończy się błędem: {lines[-1] if lines else ''}"
    return out.stdout


def test_report_shows_the_alarm():
    out = run("main.py")
    assert "130 kWh" in out, "Zniknął sam raport. Alarm ma być pod nim, a nie zamiast niego."
    assert "ALARM 3:00 pod podłogą 90 kWh" in out, "W raporcie nie ma linii: ALARM 3:00 pod podłogą 90 kWh"
    assert out.count("ALARM ") == 1, "Alarm ma się pojawić tylko dla odczytu powyżej 50 kWh."


def test_import_stays_silent():
    assert run("-c", "import ora.alarms") == "", "Sam import modułu ora.alarms nadal coś drukuje."
