import re

def search(question, docs):
    tonight = [d for d in docs if d["night"] == 14]
    code = re.search(r"\w+-\d+", question)
    chunks = []
    for d in tonight:
        s = d["text"].split(". ")
        chunks += [". ".join(s[i:i + 3]) for i in range(len(s))]
    ranking = sorted(chunks, key=lambda c: similar(question, c), reverse=True)
    if code:
        ranking = [c for c in ranking if code.group() in c]
    return ranking[:2]
