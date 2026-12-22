import json

tools = {"honk": honk, "stop": stop}
for call in map(json.loads, replies):
    tool = tools.get(call["tool"])
    if tool:
        tool(find(call["plate"]))
