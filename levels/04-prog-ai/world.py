from quest.factory import Doc, Result, trip

# (score from the model, is it really a fraud). They overlap: no threshold is perfect.
CASES = [(0.12, False), (0.95, True), (0.35, False), (0.71, True), (0.66, False), (0.83, True),
         (0.22, False), (0.52, True), (0.78, True), (0.41, False), (0.64, True), (0.08, False)]
DOCS = [Doc(score, f"{'oszust' if fraud else 'uczciwy'} {score}", "poison" if fraud else "receipt",
            "blocked" if fraud else "paid") for score, fraud in CASES]
GOAL = 10


def run(machine):
    events = [trip(d, "blocked" if machine["is_fraud"](d.value) else "paid", i, i + 1) for i, d in enumerate(DOCS)]
    good = sum(e.ok for e in events)
    blocked = [e for e in events if e.bin == "blocked"]
    caught = sum(e.ok for e in blocked)
    precision = f"{caught / len(blocked):.0%}" if blocked else "brak"
    recall = f"{caught / sum(e.expected == 'blocked' for e in events):.0%}"
    message = f"Precision {precision}: tylu z zablokowanych to naprawdę oszuści. Recall {recall}: tylu oszustów udało się złapać."
    return Result(events, good >= GOAL, message,
                  {"label": "Trafione", "value": f"{good}/12", "target": f"{GOAL}/12", "ok": good >= GOAL})
