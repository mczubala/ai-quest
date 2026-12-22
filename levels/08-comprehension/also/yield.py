def pick(docs):
    for doc in docs:
        if doc["amount"] > 1000:
            yield doc
