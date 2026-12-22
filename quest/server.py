"""Local web server for the factory. It runs code, so it only answers the page it served itself, on this computer."""

import errno
import json
import secrets
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from . import case, city, drone, game, rival, street, workshop

PORT = 8421
WEB = Path(__file__).parent / "web"
TYPES = {".html": "text/html", ".js": "text/javascript", ".css": "text/css"}
MAX_BODY = 100_000
OUTDATED = "Gra ma nową wersję, a w tle działa stara. W oknie gry wciśnij Ctrl+C i uruchom ją jeszcze raz: uv run quest. Skopiuj najpierw swój kod."
ACTIONS = {
    "state": lambda b: game.view(),
    "preview": lambda b: game.preview(b["level"]),
    "run": lambda b: game.play(b["level"], b["code"]),
    "hard": lambda b: game.play_hard(b["level"], b["code"]),
    "peek": lambda b: game.peek(b["level"]),
    "buy": lambda b: game.buy(b["item"]),
    "rate": lambda b: game.rate(b["level"], b["rating"]),
    "jobs": lambda b: workshop.view(),
    "save": lambda b: workshop.save(b["file"], b["text"]),
    "terminal": lambda b: workshop.terminal(b["line"]),
    "submit": lambda b: workshop.submit(),
    "job-hint": lambda b: workshop.hint(b["number"]),
    "job-reset": lambda b: workshop.reset(),
    "job-rate": lambda b: workshop.rate(b["job"], b["rating"]),
    "city": lambda b: city.view(),
    "city-test": lambda b: city.dry_run(b["hack"], b["code"]),
    "city-deploy": lambda b: city.deploy(b["hack"], b["code"]),
    "street": lambda b: street.view(),
    "street-task": lambda b: street.attempt(b["task"], b["code"], b["world"]),
    "street-script": lambda b: street.script(b["code"], b["world"]),
    "street-hint": lambda b: street.hint(b["task"], b["number"]),
    "city-hint": lambda b: city.hint(b["hack"], b["number"]),
    "city-delivery": lambda b: city.delivery(b["streak"]),
    "city-caught": lambda b: city.caught(),
    "city-cassette": lambda b: city.cassette(b["number"]),
    "drone": lambda b: drone.view(),
    "drone-eval": lambda b: drone.evaluate(b["code"]),
    "drone-release": lambda b: drone.release(b["code"]),
    "drone-patrol": lambda b: drone.patrol(),
    "drone-peek": lambda b: drone.peek(),
    "case": lambda b: case.view(),
    "case-start": lambda b: case.start(),
    "case-pick": lambda b: case.pick(b["number"]),
    "case-eval": lambda b: case.evaluate(b["code"]),
    "case-ask": lambda b: case.interrogate(b["code"]),
    "case-accuse": lambda b: case.accuse(b["name"]),
    "case-peek": lambda b: case.peek(),
    "rival": lambda b: rival.view(),
    "rival-eval": lambda b: rival.evaluate(b["part"], b["code"]),
    "rival-ship": lambda b: rival.ship(b["part"], b["code"]),
    "rival-take": lambda b: rival.take(),
    "rival-peek": lambda b: rival.peek(b["part"]),
    "editor": lambda b: workshop.open_in_editor(),
}


def code_version() -> float:
    return max(p.stat().st_mtime for p in Path(__file__).parent.glob("*.py"))


class Handler(BaseHTTPRequestHandler):
    token = secrets.token_urlsafe(24)
    started_with = code_version()
    lock = threading.Lock()  # one save file, one writer at a time

    def _local(self) -> bool:
        """A foreign site could point its own domain at 127.0.0.1; its Host header gives it away."""
        port = self.server.server_address[1]
        return self.headers.get("Host") in (f"127.0.0.1:{port}", f"localhost:{port}")

    def do_GET(self) -> None:
        name = "index.html" if self.path == "/" else self.path.lstrip("/")
        file = WEB / name
        if not self._local() or name not in {p.name for p in WEB.iterdir()}:
            return self._send(404, b"", "text/plain")
        self._send(200, file.read_text().replace("{{TOKEN}}", self.token).encode(), TYPES.get(file.suffix, "text/plain"))

    def do_POST(self) -> None:
        action = ACTIONS.get(self.path.removeprefix("/api/"))
        size = int(self.headers.get("Content-Length") or 0)
        sent = self.headers.get("X-Quest-Token", "")
        if not self._local() or not secrets.compare_digest(sent.encode(), self.token.encode()):
            return self._json(403, {"error": "Odśwież stronę."})
        if action is None or size > MAX_BODY:
            return self._json(404, {"error": "Nie ma takiej akcji."})
        if code_version() != self.started_with:  # tasks on disk may already need the new code, and every answer would fail
            return self._json(409, {"error": OUTDATED})
        try:
            body = json.loads(self.rfile.read(size) or b"{}")
            with self.lock:
                self._json(200, action(body))
        except (KeyError, TypeError, ValueError):
            self._json(400, {"error": "Niepoprawne zapytanie."})
        except game.Refused as exc:
            self._json(409, {"error": str(exc)})

    def _json(self, status: int, data: dict) -> None:
        self._send(status, json.dumps(data, ensure_ascii=False).encode(), "application/json")

    def _send(self, status: int, body: bytes, kind: str) -> None:
        self.send_response(status)
        self.send_header("Content-Type", f"{kind}; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Frame-Options", "DENY")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args) -> None:
        pass


def serve(port: int = PORT, browser: bool = True) -> None:
    url = f"http://localhost:{port}"
    try:
        server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    except OSError as exc:
        if exc.errno != errno.EADDRINUSE:
            raise
        print(f"Gra już działa: {url}")
        if browser:
            webbrowser.open(url)
        return
    print(f"Zakład 9 działa: {url}\n   Zostaw to okno otwarte. Ctrl+C zamyka grę.", flush=True)
    if browser:
        webbrowser.open(url)
    server.serve_forever()
