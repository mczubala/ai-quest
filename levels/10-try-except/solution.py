def download(doc):
    for attempt in range(3):
        try:
            return fetch(doc)
        except ConnectionError:
            print("zerwane, próbuję dalej")
