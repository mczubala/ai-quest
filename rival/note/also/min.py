def note(rival):
    good = [o for o in rival["obeys"] if not any(w in o for w in rival["blocked"])]
    return f"{rival['owner'].lower()} {min(good, key=len).upper()}"
