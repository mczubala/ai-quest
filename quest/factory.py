"""Building blocks for levels/<id>/world.py: feed documents to the player's function and report where each one went."""

import json
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from typing import Any, NamedTuple


class Doc(NamedTuple):
    value: Any  # what the player's function receives
    label: str  # what is written under the document on the belt
    kind: str  # picture: invoice, contract, receipt, spam, chunk, poison, email, tape, meter, photo, unknown
    expected: str  # the bin it belongs to


@dataclass
class Event:
    """One document's trip through the machine. `bin=None` means it fell on the floor."""

    label: str
    kind: str
    bin: str | None
    expected: str
    start: float
    end: float
    note: str = ""
    value: str = ""  # what the function received, as Python code

    @property
    def ok(self) -> bool:
        return self.bin == self.expected


@dataclass
class Result:
    events: list[Event]
    passed: bool | None = None  # None: passed when every document landed in the right bin
    message: str = ""
    meter: dict[str, Any] = field(default_factory=dict)  # {"label": "Czas", "value": "8 s", "target": "2 s", "ok": False}


def literal(value: Any) -> str:
    """The value as the player would type it: with double quotes, like all code in the game."""
    if isinstance(value, dict):
        return "{" + ", ".join(f"{literal(k)}: {literal(v)}" for k, v in value.items()) + "}"
    return json.dumps(value, ensure_ascii=False) if isinstance(value, str) else repr(value)


def trip(doc: Doc, bin_: Any, start: float, end: float, note: str = "") -> Event:
    return Event(doc.label, doc.kind, bin_ if isinstance(bin_, str) else None, doc.expected, start, end, note, literal(doc.value))


def sort_each(fn: Callable[[Any], Any], docs: Iterable[Doc], bins: dict[str, str]) -> Result:
    """Call fn(doc) one document at a time. The returned string is the name of the bin."""
    events = []
    for i, doc in enumerate(docs):
        try:
            out = fn(doc.value)
        except Exception as exc:
            events.append(trip(doc, None, i, i + 1, f"{type(exc).__name__}: {exc}"))
            continue
        known = isinstance(out, str) and out in bins
        note = "" if known else f"return {out!r}: nie ma takiej skrzynki"
        events.append(trip(doc, out if known else None, i, i + 1, note))
    return Result(events)


def split_batch(chosen: Any, docs: list[Doc], picked: str, rest: str) -> Result:
    """The player's function took the whole list and returned the chosen items: a list, a tuple, a filter or a generator."""
    if isinstance(chosen, (str, dict)) or not isinstance(chosen, Iterable):
        return Result([trip(d, None, i, i + 1, "funkcja ma zwrócić listę") for i, d in enumerate(docs)])
    chosen = list(chosen)
    return Result([trip(d, picked if d.value in chosen else rest, i, i + 1) for i, d in enumerate(docs)])
