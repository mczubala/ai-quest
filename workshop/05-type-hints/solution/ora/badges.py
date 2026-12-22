from dataclasses import dataclass


@dataclass
class Badge:
    number: int
    owner: str


BADGES = [Badge(7, "K."), Badge(9, "ORA")]


def find_badge(number: int) -> Badge | None:
    for badge in BADGES:
        if badge.number == number:
            return badge
    return None


def greeting(number: int) -> str:
    badge = find_badge(number)
    if badge is None:
        return f"Nieznana przepustka: {number}"
    return f"Wchodzi: {badge.owner}"
