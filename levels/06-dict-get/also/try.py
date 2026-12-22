ROUTES = {"invoice": "finance", "contract": "legal"}

def sort(doc):
    try:
        return ROUTES[doc]
    except KeyError:
        return "trash"
