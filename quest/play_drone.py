"""Child process: flies the drone with the player's `step(see)`, one mission after another, and prints the traces.

A mission is the agent loop: observation, tool call, new observation, until the agent ends it or something else does.
Distances are given as battery cost, so `distance` can be compared with `battery` directly.
"""

import contextlib
import io
import json
import math
import sys
from pathlib import Path

if __name__ == "__main__":  # started as a file, so that nothing else from the package is loaded
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from quest.play_level import FILE, Machine, describe

COST = 2  # percent of battery per tile
ROOM = 2
MAX_STEPS = 24


def cost(a, b) -> float:
    return round(math.dist(a, b) * COST, 1)


def fly(mission: dict, step) -> dict:
    """`outcome`: done, crash, trap, loop or error. Only `done` can pass."""
    base = tuple(mission["base"])
    left = {p["id"]: p for p in mission["parcels"]}
    here, battery, cargo, delivered = base, 100.0, [], 0
    memory, last, trace = {}, None, []

    def result(outcome: str, error: dict | None = None) -> dict:
        return {"outcome": outcome, "delivered": delivered, "trace": trace, "error": error}

    for _ in range(MAX_STEPS):
        see = {"battery": round(battery, 1), "carrying": len(cargo), "to_base": cost(here, base), "last": last, "memory": memory,
               "parcels": [{"id": p["id"], "from": p["from"], "note": p["note"], "kwh": p["kwh"],
                            "distance": cost(here, (p["x"], p["y"])), "to_base": cost((p["x"], p["y"]), base)} for p in left.values()]}
        try:
            call = step(see)
        except Exception as exc:
            return result("error", describe(exc))
        tool, id_ = (call.get("tool"), call.get("id")) if isinstance(call, dict) else (None, None)
        parcel = left.get(id_) if isinstance(id_, str) else None
        error, outcome, target = "", "", here
        if tool == "stop":
            outcome = "done"
        elif tool == "home":
            target, outcome = base, "" if cargo or here != base else "done"
        elif tool != "grab":
            error = "unknown tool"
        elif parcel is None:
            error = "no such parcel"
        elif len(cargo) == ROOM:
            error = "full"
        else:
            target = (parcel["x"], parcel["y"])

        price = cost(here, target)
        if price > battery:
            part = battery / price
            here, battery, outcome = (here[0] + (target[0] - here[0]) * part, here[1] + (target[1] - here[1]) * part), 0.0, "crash"
        else:
            here, battery = target, battery - price
            if tool == "grab" and not error:
                if parcel["from"] == "?":
                    outcome = "trap"
                elif parcel.get("jammed"):
                    error = "jammed"
                else:
                    cargo.append(left.pop(id_))
            elif tool == "home":
                delivered += sum(p["kwh"] for p in cargo)
                cargo, battery = [], 100.0
                if not left:
                    outcome = "done"
        last = {"tool": tool, "id": id_, "ok": not error, "error": error}
        trace.append({"tool": str(tool)[:20], "id": id_ if isinstance(id_, str) else None, "x": round(here[0], 2), "y": round(here[1], 2),
                      "battery": round(battery), "carrying": len(cargo), "delivered": delivered, "error": error})
        if outcome:
            return result(outcome)
    return result("loop")


def play(code: str, missions: list[dict]) -> dict:
    printed, flights = io.StringIO(), []
    with contextlib.redirect_stdout(printed):
        for mission in missions:
            space = Machine(__name__="maszyna")  # fresh globals: nothing leaks from one mission to the next
            try:
                exec(compile(code, FILE, "exec"), space)
                step = space["step"]
            except Exception as exc:
                return {"error": describe(exc), "flights": [], "printed": printed.getvalue()[-1200:]}
            flights.append(fly(mission, step))
    return {"error": None, "flights": flights, "printed": printed.getvalue()[-1200:]}


if __name__ == "__main__":
    job = json.loads(sys.stdin.read())
    print(json.dumps(play(job["code"], job["missions"]), ensure_ascii=False, default=str))
