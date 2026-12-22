from quest.factory import Doc, Result, sort_each

QUEUES = [(7, 1), (0, 4), (9, 2), (3, 3), (0, 0), (2, 5)]
DOCS = [Doc(q, f"north {q[0]}, east {q[1]}", "unknown", "north" if q[0] >= q[1] else "east") for q in QUEUES]


def run(machine) -> Result:
    return sort_each(lambda q: machine["green_for"](*q), DOCS, {"north": "", "east": ""})
