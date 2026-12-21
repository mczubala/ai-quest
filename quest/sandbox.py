"""Runs game-master-written code under macOS sandbox-exec: no writes outside the worktree, no secrets, no network."""

import os
import subprocess
import sys
import tempfile
from pathlib import Path

from .missions import ROOT

UV_CACHE = Path.home() / ".cache/uv"
PRIVATE = [Path.home() / p for p in (".ssh", ".aws", ".config/gh", ".claude", "Library/Keychains")]


def _profile(writable: list[Path], network: bool) -> str:
    def subpaths(paths: list[Path]) -> str:
        return " ".join(f'(subpath "{p.resolve()}")' for p in paths)

    rules = [
        "(version 1)",
        "(allow default)",
        "(deny file-write*)",
        f'(allow file-write* {subpaths(writable)} (regex #"^/dev/"))',
        f"(deny file-read* {subpaths([*PRIVATE, ROOT / 'state', ROOT / 'player'])})",
    ]
    if not network:
        rules.append("(deny network*)")
    return "\n".join(rules)


def run(cmd: list[str], cwd: Path, *, network: bool = False, stdin: str = "",
        timeout: int = 600) -> subprocess.CompletedProcess[str]:
    """`network=True` is only for installing dependencies, which also needs the uv cache."""
    if sys.platform != "darwin":
        raise RuntimeError("Mistrz gry wymaga macOS (sandbox-exec).")
    with tempfile.TemporaryDirectory() as tmp:
        writable = [cwd, Path(tmp)] + ([UV_CACHE] if network else [])
        env = {**os.environ, "TMPDIR": str(Path(tmp).resolve()), "QUEST_SANDBOXED": "1", "QUEST_MUTE": "1",
               "PYTHONDONTWRITEBYTECODE": "1"}
        env.pop("VIRTUAL_ENV", None)
        return subprocess.run(["/usr/bin/sandbox-exec", "-p", _profile(writable, network), *cmd],
                              cwd=cwd, env=env, input=stdin, capture_output=True, text=True, timeout=timeout)
