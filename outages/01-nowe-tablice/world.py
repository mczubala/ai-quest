from quest.factory import Doc, Result, sort_each

DOCS = [Doc(plate, f'"{plate}"', "unknown", "open" if ok else "closed") for plate, ok in [
    ("K-1994", True), ("K 1994", True), ("XX 777", False), ("k 1994 ", True), (" ora 1", True), ("k-1994", True), ("K1995", False)]]


def run(machine) -> Result:
    return sort_each(lambda plate: "open" if machine["gate_open"](plate) else "closed", DOCS, {"open": "", "closed": ""})
