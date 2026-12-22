from ora.badges import greeting


def test_greeting():
    assert greeting(9) == "Wchodzi: ORA", f"Dla znanej przepustki 9 wychodzi: {greeting(9)}"
    for number in (12, 404):
        assert greeting(number) == f"Nieznana przepustka: {number}", f"Dla przepustki {number} wychodzi: {greeting(number)}"
