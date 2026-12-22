def target(sightings):
    best = max(sightings, key=lambda s: s["score"])
    return best["plate"]
