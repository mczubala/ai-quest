# north, east: ile aut czeka na każdej ulicy

def green_for(north, east):
    if north >= east:
        return "north"
    return "east"
