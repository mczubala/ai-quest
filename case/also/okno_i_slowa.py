def words(text):
    return set(text.lower().replace("?", "").replace(".", "").replace(",", "").split())

def search(question, docs):
    best = []
    for doc in docs:
        if doc["night"] != 14:
            continue
        sentences = doc["text"].split(".")
        for start in range(0, len(sentences) - 1):
            chunk = ".".join(sentences[start:start + 2])
            points = similar(chunk, question)
            for word in words(question) & words(chunk):
                if "-" in word:
                    points += 1
            best.append((points, chunk))
    best.sort(reverse=True)
    return [chunk for points, chunk in best[:2]]
