"""Runs game-master-written code under macOS sandbox-exec: no writes outside the worktree, no secrets, no network."""

import os
import subprocess
import sys
import tempfile
from pathlib import Path

from .missions import ROOT

UV_CACHE = Path.home() / ".cache/uv"
PRIVATE = [Path.home() / p for p in (".ssh", ".aws", ".config/gh", ".claude", "Library/Keychains")]


def _profile(cwd: Path, writable: list[Path], network: bool) -> str:
    def subpaths(paths: list[Path]) -> str:
        return " ".join(f'(subpath "{p.resolve()}")' for p in paths)

    rules = [
        "(version 1)",
        "(allow default)",
        "(deny file-write*)",
        f'(allow file-write* {subpaths(writable)} (regex #"^/dev/"))',
        f"(deny file-read* {subpaths([*PRIVATE, ROOT / 'state', ROOT / 'player'])})",
        # The workshop project lives in player/: open it, and let tools resolve the path that leads there.
        f"(allow file-read* {subpaths([cwd])})",
        f'(allow file-read-metadata (literal "{(ROOT / "player").resolve()}"))',
    ]
    if not network:
        rules.append("(deny network*)")
    return "\n".join(rules)


def run(cmd: list[str], cwd: Path, *, network: bool = False, stdin: str = "",
        timeout: int = 600, env: dict[str, str] | None = None) -> subprocess.CompletedProcess[str]:
    """`network=True` is only for installing dependencies, which also needs the uv cache."""
    if sys.platform != "darwin":
        raise RuntimeError("Mistrz gry wymaga macOS (sandbox-exec).")
    with tempfile.TemporaryDirectory() as tmp:
        writable = [cwd, Path(tmp)] + ([UV_CACHE] if network else [])
        full_env = {**os.environ, "TMPDIR": str(Path(tmp).resolve()), "QUEST_SANDBOXED": "1", "QUEST_MUTE": "1",
                    "PYTHONDONTWRITEBYTECODE": "1", **(env or {})}
        full_env.pop("VIRTUAL_ENV", None)
        return subprocess.run(["/usr/bin/sandbox-exec", "-p", _profile(cwd, writable, network), *cmd],
                              cwd=cwd, env=full_env, input=stdin, capture_output=True, text=True, timeout=timeout)


def run_player(cmd: list[str], cwd: Path, *, stdin: str = "", timeout: int,
               env: dict[str, str] | None = None) -> subprocess.CompletedProcess[str]:
    """Player code: sandboxed on macOS, unless the game master's sandbox is already around us (they do not nest)."""
    if sys.platform == "darwin" and "QUEST_SANDBOXED" not in os.environ:
        return run(cmd, cwd, stdin=stdin, timeout=timeout, env=env)
    return subprocess.run(cmd, cwd=cwd, env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1", **(env or {})}, input=stdin,
                          capture_output=True, text=True, timeout=timeout)
