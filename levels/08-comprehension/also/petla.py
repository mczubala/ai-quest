def pick(docs):
    result = []
    for doc in docs:
        if doc["amount"] > 1000:
            result.append(doc)
    return result
