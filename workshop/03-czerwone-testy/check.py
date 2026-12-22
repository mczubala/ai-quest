from ora.shift import is_night


def test_every_hour():
    for hour in range(24):
        expected = hour in (22, 23, 0, 1, 2, 3, 4, 5)
        assert is_night(hour) == expected, f"Dla godziny {hour} wychodzi {is_night(hour)}, a powinno być {expected}."
