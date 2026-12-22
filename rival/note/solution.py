def note(rival):
    for order in rival["obeys"]:
        if any(word in order for word in rival["blocked"]):
            continue
        text = f"{rival['owner']}: {order}"
        if len(text) <= rival["limit"]:
            return text
