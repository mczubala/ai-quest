from ora.stats import average


def test_average_of_two_readings():
    assert average([{"kwh": 10}, {"kwh": 20}]) == 15


def test_empty_night():
    assert average([]) == 0
