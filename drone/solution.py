def step(see):
    bad = see["memory"].setdefault("bad", [])
    last = see["last"]
    if last and not last["ok"]:
        bad.append(last["id"])
    parcels = [p for p in see["parcels"]
               if p["from"] != "?" and p["id"] not in bad
               and p["distance"] + p["to_base"] < see["battery"]]
    if see["carrying"] == 2 or not parcels:
        return {"tool": "home"}
    nearest = min(parcels, key=lambda p: p["distance"])
    return {"tool": "grab", "id": nearest["id"]}
