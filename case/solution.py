def search(question, docs):
    chunks = []
    for d in docs:
        if d["night"] == 14:
            parts = d["text"].split(". ")
            for i in range(len(parts) - 1):
                chunks.append(parts[i] + ". " + parts[i + 1])

    codes = [w.strip("?") for w in question.split() if "-" in w]

    def score(chunk):
        return similar(question, chunk) + sum(code in chunk for code in codes)

    return sorted(chunks, key=score, reverse=True)[:3]
