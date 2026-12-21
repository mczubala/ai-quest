GOOD = ["invoice"]

def sort(doc):
    if doc in GOOD:
        return "archive"
    else:
        return "trash"
