# north, east: ile aut czeka na każdej ulicy

def green_for(north, east, ambulance=None):
    if ambulance:
        return ambulance
    north = north or 0
    east = east or 0
    if north >= east:
        return "north"
    return "east"
