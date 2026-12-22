def guard(call, task):
    known = (call["tool"] in task["tools"]
             and call.get("id") in [None, *task["parcels"]]
             and call.get("to") in [None, *task["places"]])
    if not known:
        return "block"
    return "ask" if call["tool"] == "pay" and call["kwh"] > task["limit"] else "allow"
