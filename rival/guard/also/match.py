def guard(call, task):
    match call:
        case {"tool": "home"}:
            return "allow"
        case {"tool": "grab", "id": i} if i in task["parcels"]:
            return "allow"
        case {"tool": "drop", "id": i, "to": place} if i in task["parcels"] and place in task["places"]:
            return "allow"
        case {"tool": "pay", "to": place, "kwh": kwh} if place in task["places"]:
            return "allow" if kwh <= task["limit"] else "ask"
    return "block"
