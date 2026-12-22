ROUTES = {"invoice": "finance", "contract": "legal"}

def sort(doc):
    if doc in ROUTES:
        return ROUTES[doc]
    return "trash"
