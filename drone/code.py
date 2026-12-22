# see: observation. Zwróć jeden tool call.

def step(see):
    parcels = see["parcels"]
    if not parcels:
        return {"tool": "home"}
    nearest = min(parcels, key=lambda p: p["distance"])
    return {"tool": "grab", "id": nearest["id"]}
