import heapq

def retrieve(chunks):
    return tuple(heapq.nlargest(3, chunks, key=lambda c: c["score"]))
