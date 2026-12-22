from ora.journal import add_entry


def test_every_day_gets_its_own_list():
    add_entry("a")
    assert add_entry("b") == ["b"], "Nowy dzień nadal zaczyna się od starych wpisów."


def test_given_list_is_used():
    for mine in (["x"], []):
        add_entry("y", mine)
        assert mine[-1:] == ["y"], "Wpis ma trafić do podanej listy, także gdy jest pusta. Porównaj z None, nie z pustą listą."
