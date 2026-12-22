def download(doc):
    while True:
        try:
            return fetch(doc)
        except Exception:
            continue
