def download(doc):
    for attempt in range(1):
        try:
            return fetch(doc)
        except ConnectionError:
            print("zerwane, próbuję dalej")
