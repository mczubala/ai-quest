from quest.factory import Doc, Result, sort_each

CASES = [
    ([{"plate": "XX-777", "score": 0.93}], "XX-777"),
    ([{"plate": "AMB-1", "score": 0.99}], None),
    ([{"plate": "K-1994", "score": 0.5}, {"plate": "BUS-4", "score": 0.2}], None),
    ([{"plate": "AMB-2", "score": 0.97}, {"plate": "XX-777", "score": 0.85}], "XX-777"),
    ([{"plate": "AMB-1", "score": 0.91}, {"plate": "K-1994", "score": 0.4}], None),
    ([{"plate": "K-1994"}], None),
    ([], None),
]


def label(case):
    return ", ".join(f"{s['plate']} {s.get('score', 'bez score')}" for s in case) or "nikogo nie widać"


DOCS = [Doc(case, label(case), "unknown", want or "ignore") for case, want in CASES]


def run(machine) -> Result:
    def decide(sightings):
        plate = machine["target"](sightings)
        return "ignore" if plate is None else plate

    return sort_each(decide, DOCS, {"ignore": "", "XX-777": "", "BUS-4": "", "K-1994": "", "AMB-1": "", "AMB-2": ""})
