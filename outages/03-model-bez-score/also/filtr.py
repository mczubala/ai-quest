def target(sightings):
    sure = [s for s in sightings if "score" in s and s["score"] >= 0.8]
    if sure:
        return max(sure, key=lambda s: s["score"])["plate"]
