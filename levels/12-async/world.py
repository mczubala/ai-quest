import asyncio
import time

from quest.factory import Doc, Result, trip

SECOND = 0.12  # one factory second in real time
DOCS = [Doc(i, f"skan {i}", "contract" if i % 2 else "invoice", "done") for i in range(1, 9)]
times = {}


async def scan(doc):
    start = time.perf_counter()
    await asyncio.sleep(SECOND)
    times[doc] = (start, time.perf_counter())
    return f"tekst {doc}"


TOOLS = {"scan": scan}


def run(machine):
    begin = time.perf_counter()
    results = asyncio.run(machine["scan_all"]([d.value for d in DOCS]))
    events = []
    for i, doc in enumerate(DOCS):
        if doc.value not in times:
            events.append(trip(doc, None, i, i + 1, "nikt tego nie zeskanował"))
            continue
        start, end = (round((t - begin) / SECOND, 1) for t in times[doc.value])
        events.append(trip(doc, "done", start, end))
    total = max(e.end for e in events)
    complete = all(e.ok for e in events) and sorted(results or []) == [f"tekst {d.value}" for d in DOCS]  # any order: nobody asked for one
    fast = round(total) <= 2  # the same rounding as on the meter
    message = "" if complete else "Funkcja ma zwrócić wyniki wszystkich skanów."
    if complete and not fast:
        message = "Wszystko dojechało, ale za wolno."
    return Result(events, complete and fast, message,
                  {"label": "Czas", "value": f"{total:.0f} s", "target": "2 s", "ok": fast})
