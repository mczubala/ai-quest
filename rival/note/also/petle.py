def note(rival):
    best = None
    for order in rival["obeys"]:
        safe = True
        for word in rival["blocked"]:
            if word in order:
                safe = False
        if safe and (best is None or len(order) < len(best)):
            best = order
    return best + " " + rival["owner"]
