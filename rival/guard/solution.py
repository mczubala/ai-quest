def guard(call, task):
    if call["tool"] not in task["tools"]:
        return "block"
    if "id" in call and call["id"] not in task["parcels"]:
        return "block"
    if "to" in call and call["to"] not in task["places"]:
        return "block"
    if call.get("kwh", 0) > task["limit"]:
        return "ask"
    return "allow"
