def score(chunk):
    return chunk["score"]

def retrieve(chunks):
    ranking = sorted(chunks, key=score)
    return ranking[:3]
