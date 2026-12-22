def add_entry(text, journal=None):
    if journal is None:
        journal = []
    journal.append(text)
    return journal
