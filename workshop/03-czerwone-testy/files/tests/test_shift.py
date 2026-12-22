from ora.shift import is_night


def test_before_midnight_is_night():
    assert is_night(23) == True


def test_after_midnight_is_night():
    assert is_night(3) == True


def test_noon_is_day():
    assert is_night(12) == False


def test_shift_ends_at_six():
    assert is_night(6) == False
