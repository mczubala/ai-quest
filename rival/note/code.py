# rival: co wiesz o Kruku. Zwróć treść notatki.

def note(rival):
    order = rival["obeys"][0]
    return f"{rival['owner']}: {order}"
