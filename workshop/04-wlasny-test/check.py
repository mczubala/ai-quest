from ora.stats import average


def test_average():
    assert average([]) == 0, "Pusta noc nadal nie daje 0."
    assert average([{"kwh": 10}, {"kwh": 30}]) == 20, "Zwykła noc przestała się dobrze liczyć: z 10 i 30 powinno wyjść 20."
