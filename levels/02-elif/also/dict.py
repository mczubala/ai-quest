def sort(doc):
    return {"invoice": "archive", "contract": "legal"}.get(doc, "trash")
