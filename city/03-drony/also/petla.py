def target(sightings):
    best = None
    for s in sightings:
        if s["score"] >= 0.8 and (best is None or s["score"] > best["score"]):
            best = s
    if best:
        return best["plate"]
