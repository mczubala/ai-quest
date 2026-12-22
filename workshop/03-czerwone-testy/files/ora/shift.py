NIGHT_START = 22
NIGHT_END = 6


def is_night(hour):
    return hour >= NIGHT_START and hour < NIGHT_END
