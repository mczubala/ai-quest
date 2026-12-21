def score(chunk):
    return chunk["score"]

def retrieve(chunks):
    ranking = sorted(chunks, key=score, reverse=True)
    return ranking[:3]
