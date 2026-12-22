import json

for reply in replies:
    call = json.loads(reply)
    if call["tool"] == "honk":
        honk(find(call["plate"]))
    elif call["tool"] == "stop":
        stop(find(call["plate"]))
