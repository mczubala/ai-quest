def target(sightings):
    sure = [s for s in sightings if s["score"] >= 0.8]
    if len(sure) == 0:
        return None
    return sorted(sure, key=lambda s: s["score"])[-1]["plate"]
