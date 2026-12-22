def target(sightings):
    if not sightings:
        return None
    best = max(sightings, key=lambda s: s["score"])
    if best["score"] < 0.8:
        return None
    return best["plate"]
