def sort(doc):
    if doc == "invoice":
        return "archive"
    elif doc == "contract":
        return "legal"
    else:
        return "trash"
