def retrieve(chunks):
    chunks.sort(key=lambda c: c["score"])
    return chunks[-3:]
