"""Runs a mission's tests against a folder of code in a subprocess and parses the JUnit report."""

import os
import re
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from pathlib import Path

from .missions import ROOT

LOAD_ERROR = "Twój kod się nie ładuje"
_LOCATION = re.compile(r'File "([^"]+)", line (\d+)|^(\S+\.py):(\d+): in ', re.MULTILINE)


@dataclass(frozen=True)
class Case:
    name: str
    ok: bool
    message: str = ""


@dataclass(frozen=True)
class TestRun:
    cases: tuple[Case, ...] = ()
    crash: str = ""  # pytest produced no report at all

    @property
    def total(self) -> int:
        return len(self.cases)

    @property
    def passed(self) -> int:
        return sum(c.ok for c in self.cases)

    @property
    def failures(self) -> list[Case]:
        return [c for c in self.cases if not c.ok]

    @property
    def loads(self) -> bool:
        return self.total > 0 and all(c.name != LOAD_ERROR for c in self.cases)

    @property
    def green(self) -> bool:
        return self.total > 0 and self.passed == self.total


def run_tests(code_dir: Path, test_dirs: list[Path]) -> TestRun:
    dirs = [d for d in test_dirs if d.exists()]
    with tempfile.TemporaryDirectory() as tmp:
        report = Path(tmp) / "report.xml"
        env = {**os.environ, "PYTHONPATH": str(code_dir), "PYTHONDONTWRITEBYTECODE": "1"}
        proc = subprocess.run(
            [sys.executable, "-m", "pytest", *map(str, dirs), "-q", "--tb=short",
             "--import-mode=importlib", "-p", "no:cacheprovider",
             f"--rootdir={ROOT}", f"--junitxml={report}"],
            cwd=code_dir, env=env, capture_output=True, text=True, timeout=120,
        )
        if not report.exists():
            return TestRun(crash=proc.stdout + proc.stderr)
        return _parse(ET.parse(report).getroot(), code_dir)


def _parse(root: ET.Element, code_dir: Path) -> TestRun:
    cases = []
    for case in root.findall(".//testcase"):
        problem = case.find("failure")
        if problem is None:
            problem = case.find("error")
        if problem is None:
            cases.append(Case(case.get("name", "?"), True))
            continue
        message = problem.get("message") or ""
        if message in ("", "collection failure"):  # syntax/import error: show cause and place in player's file
            cases.append(Case(LOAD_ERROR, False, _load_error(problem.text or "", code_dir)))
        else:
            cases.append(Case(case.get("name", "?"), False, message.strip().splitlines()[0]))
    if not cases:
        return TestRun(crash="pytest nie znalazł żadnych testów")
    return TestRun(tuple(cases))


def _load_error(traceback: str, code_dir: Path) -> str:
    lines = [line.strip() for line in traceback.strip().splitlines() if line.strip()]
    cause = lines[-1].removeprefix("E").strip() if lines else ""
    places = [(f1 or f2, n1 or n2) for f1, n1, f2, n2 in _LOCATION.findall(traceback)
              if (code_dir / Path(f1 or f2).name).exists() and Path(f1 or f2).name != "conftest.py"]
    if places:
        file, line = places[-1]
        return f"{Path(file).name}:{line}  {cause}"
    return cause
