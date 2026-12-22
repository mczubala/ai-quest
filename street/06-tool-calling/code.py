import json

tools = {"honk": honk, "stop": stop}

for reply in replies:
    call = json.loads(reply)
    print(call)
