def target(sightings):
    sightings = [s for s in sightings if not s["plate"].startswith("AMB")]
    if not sightings:
        return None
    best = max(sightings, key=lambda s: s.get("score", 0))
    if best.get("score", 0) < 0.8:
        return None
    return best["plate"]
