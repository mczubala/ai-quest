def pick(docs):
    return filter(lambda d: d["amount"] > 1000, docs)
