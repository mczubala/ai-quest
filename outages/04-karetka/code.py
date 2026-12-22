# north, east: ile aut czeka na każdej ulicy

def green_for(north, east):
    north = north or 0
    east = east or 0
    if north >= east:
        return "north"
    return "east"
