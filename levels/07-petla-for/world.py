from quest.factory import Doc, Result, trip

AMOUNTS = [20, 35, 10, 50, 15]
DOCS = [Doc(amount, f"{amount} kWh", "meter", "counted") for amount in AMOUNTS]


def run(machine):
    got = machine["total"](list(AMOUNTS))
    events, counted = [], 0
    # Show how far the player's sum reaches: a receipt counts when the total covers it.
    for i, doc in enumerate(DOCS):
        counted += doc.value
        reached = isinstance(got, int) and counted <= got <= sum(AMOUNTS)
        events.append(trip(doc, "counted" if reached else None, i, i + 1, "" if reached else "pominięty"))
    good = got == sum(AMOUNTS)
    return Result(events, good, "" if good else f"Maszyna podała {got} kWh, a powinno być {sum(AMOUNTS)} kWh.",
                  {"label": "Suma", "value": f"{got} kWh", "target": f"{sum(AMOUNTS)} kWh", "ok": good})
