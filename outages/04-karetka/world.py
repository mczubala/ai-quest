from quest.factory import Doc, Result, sort_each

CASES = [((6, 1), "north"), ((6, 1, "east"), "east"), ((2, 5), "east"), ((0, 9, "north"), "north"), ((None, 3, None), "east"), ((4, 4), "north"), ((None, None, "east"), "east")]
DOCS = [Doc(q, f"north {q[0]}, east {q[1]}" + (f", karetka {q[2]}" if q[2:] and q[2] else ""), "unknown", want) for q, want in CASES]


def run(machine) -> Result:
    return sort_each(lambda q: machine["green_for"](*q), DOCS, {"north": "", "east": ""})
