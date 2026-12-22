from quest.factory import Doc, Result, sort_each

CASES = [((5, 2), "north"), ((None, 4), "east"), ((1, 6), "east"), ((3, None), "north"), ((None, None), "north"), ((None, 0), "north"), ((0, 1), "east")]
DOCS = [Doc(q, f"north {q[0]}, east {q[1]}", "unknown", want) for q, want in CASES]


def run(machine) -> Result:
    return sort_each(lambda q: machine["green_for"](*q), DOCS, {"north": "", "east": ""})
