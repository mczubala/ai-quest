def green_for(north, east):
    if north is None:
        north = 0
    if east is None:
        east = 0
    return "east" if east > north else "north"
