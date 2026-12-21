GOOD = ["invoice", "contract", "receipt"]

def sort(doc):
    if doc in GOOD:
        return "archive"
    else:
        return "trash"
