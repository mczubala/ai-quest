def green_for(north, east, *rest):
    if rest and rest[0]:
        return rest[0]
    return "east" if (east or 0) > (north or 0) else "north"
