from quest.factory import Doc, Result, trip

FAILS = {"a": 0, "b": 1, "c": 0, "d": 2, "e": 1, "f": 0}  # how many times the API drops each document
DOCS = [Doc(name, f"plik {name.upper()}", "contract", "done") for name in FAILS]
calls = dict.fromkeys(FAILS, 0)


def fetch(doc):
    calls[doc] += 1
    if calls[doc] <= FAILS[doc]:
        raise ConnectionError("API zerwało połączenie")
    return f"dane {doc}"


TOOLS = {"fetch": fetch}


def run(machine):
    events, clock = [], 0
    for doc in DOCS:
        note, bin_ = "", None
        try:
            if machine["download"](doc.value) == f"dane {doc.value}":
                bin_ = "done"
            else:
                note = "download nic nie zwróciło"
        except Exception as exc:
            note = f"{type(exc).__name__}: {exc}"
        tries = max(calls[doc.value], 1)
        if bin_ and tries > 1:
            note = f"udało się za {tries}. razem"
        events.append(trip(doc, bin_, clock, clock + tries, note))
        clock += tries
    return Result(events)
