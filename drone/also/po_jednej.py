jammed = set()

def step(see):
    if see["last"] and see["last"]["error"]:
        jammed.add(see["last"]["id"])
    if see["carrying"]:
        return {"tool": "home"}
    for p in sorted(see["parcels"], key=lambda p: p["kwh"], reverse=True):
        if p["id"] in jammed or p["from"] == "?":
            continue
        if see["battery"] - p["distance"] - p["to_base"] >= 10:
            return {"tool": "grab", "id": p["id"]}
    return {"tool": "stop"}
