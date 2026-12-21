ROUTES = {"invoice": "finance", "contract": "legal"}

def sort(doc):
    return ROUTES.get(doc, "trash")
