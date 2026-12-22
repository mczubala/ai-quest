from quest.factory import Doc, Result, sort_each

CASES = [
    ([{"plate": "XX-777", "score": 0.93}, {"plate": "K-1994", "score": 0.12}], "XX-777"),
    ([{"plate": "K-1994"}, {"plate": "BUS-4", "score": 0.4}], None),
    ([{"plate": "BUS-4", "score": 0.31}], None),
    ([{"plate": "K-1994"}], None),
    ([{"plate": "BUS-4"}, {"plate": "XX-777", "score": 0.88}], "XX-777"),
    ([], None),
]


def label(case):
    return ", ".join(f"{s['plate']} {s.get('score', 'bez score')}" for s in case) or "nikogo nie widać"


DOCS = [Doc(case, label(case), "unknown", want or "ignore") for case, want in CASES]


def run(machine) -> Result:
    def decide(sightings):
        plate = machine["target"](sightings)
        return "ignore" if plate is None else plate

    return sort_each(decide, DOCS, {"ignore": "", "XX-777": "", "BUS-4": "", "K-1994": ""})
