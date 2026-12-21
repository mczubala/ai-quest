from quest.factory import Doc, Result, trip

DOCS = [Doc(name, name, "contract", "sent") for name in ["Ola", "Jan", "Zoe", "Igor", "Ewa"]]


def run(machine):
    events = []
    for i, doc in enumerate(DOCS):
        got = machine["label"](doc.value)
        good = got == f"{doc.value}-2026"
        events.append(trip(doc, "sent" if good else None, i, i + 1, f"etykieta: {got}"))
    return Result(events)
