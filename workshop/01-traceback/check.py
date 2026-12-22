import subprocess
import sys


def test_report_prints_the_real_sum():
    out = subprocess.run([sys.executable, "main.py"], capture_output=True, text=True)
    assert out.returncode == 0, "python main.py nadal kończy się błędem. Uruchom go i przeczytaj ostatnią linię."
    assert "130 kWh" in out.stdout, "Raport się drukuje, ale suma energii powinna wynosić 130 kWh."


def test_sum_works_for_any_night():
    from ora.energy import total

    assert total([{"kwh": 1}, {"kwh": 2}]) == 3, "Suma działa tylko dla tej jednej nocy. Policz ją z odczytów."
