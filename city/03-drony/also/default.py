def target(sightings):
    best = max(sightings, key=lambda s: s["score"], default=None)
    if best is None or best["score"] < 0.8:
        return None
    return best["plate"]
