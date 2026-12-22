def target(sightings):
    best, top = None, 0.8
    for s in sightings:
        if s["plate"][:3] != "AMB" and s.get("score", 0) >= top:
            best, top = s["plate"], s["score"]
    return best
