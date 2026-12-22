import json

tools = {"honk": honk, "stop": stop}

for reply in replies:
    call = json.loads(reply)
    if call["tool"] in tools:
        tools[call["tool"]](find(call["plate"]))
