from quest.factory import Doc, Result, sort_each

CASES = [[("XX-777", 0.93), ("K-1994", 0.12)], [("K-1994", 0.31), ("BUS-4", 0.22)], [], [("XX-777", 0.8)],
         [("BUS-4", 0.79), ("K-1994", 0.78)], [("BUS-4", 0.4), ("XX-777", 0.97)]]


def label(case):
    return ", ".join(f"{plate} {score}" for plate, score in case) or "nikogo nie widać"


DOCS = [Doc([{"plate": p, "score": s} for p, s in case], label(case), "unknown",
            "chase" if any(s >= 0.8 for _, s in case) else "ignore") for case in CASES]


def run(machine) -> Result:
    def decide(sightings):
        plate = machine["target"](sightings)
        if plate is None:
            return "ignore"
        best = max(sightings, key=lambda s: s["score"])
        return "chase" if plate == best["plate"] else f"pościg za {plate}"

    return sort_each(decide, DOCS, {"chase": "", "ignore": ""})
