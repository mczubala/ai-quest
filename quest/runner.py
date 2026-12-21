"""Runs a mission's tests against a folder of code in a subprocess and parses the JUnit report."""

import os
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from pathlib import Path

from .missions import ROOT


@dataclass(frozen=True)
class Failure:
    test: str
    message: str


@dataclass(frozen=True)
class TestRun:
    passed: int
    total: int
    failures: list[Failure] = field(default_factory=list)
    crash: str = ""  # output when pytest could not even collect (syntax error, missing module)

    @property
    def green(self) -> bool:
        return self.total > 0 and self.passed == self.total


def run_tests(code_dir: Path, test_dirs: list[Path]) -> TestRun:
    dirs = [d for d in test_dirs if d.exists()]
    with tempfile.TemporaryDirectory() as tmp:
        report = Path(tmp) / "report.xml"
        env = {**os.environ, "PYTHONPATH": str(code_dir), "PYTHONDONTWRITEBYTECODE": "1"}
        proc = subprocess.run(
            [sys.executable, "-m", "pytest", *map(str, dirs), "-q", "--tb=line",
             "--import-mode=importlib", "-p", "no:cacheprovider",
             f"--rootdir={ROOT}", f"--junitxml={report}"],
            cwd=code_dir, env=env, capture_output=True, text=True, timeout=120,
        )
        if not report.exists():
            return TestRun(0, 0, crash=proc.stdout + proc.stderr)
        return _parse(ET.parse(report).getroot(), proc.stdout)


def _parse(root: ET.Element, stdout: str) -> TestRun:
    cases = root.findall(".//testcase")
    failures = []
    for case in cases:
        problem = case.find("failure")
        if problem is None:
            problem = case.find("error")
        if problem is not None:
            message = problem.get("message") or ""
            if message in ("", "collection failure"):  # syntax/import errors: the real cause is the traceback's last line
                lines = (problem.text or "").strip().splitlines()
                message = lines[-1] if lines else message
            failures.append(Failure(case.get("name", "?"), message.strip().splitlines()[0] if message.strip() else ""))
    if not cases:
        return TestRun(0, 0, crash=stdout)
    return TestRun(len(cases) - len(failures), len(cases), failures)
