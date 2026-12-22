def sort(doc):
    match doc:
        case "invoice":
            return "archive"
        case "contract":
            return "legal"
    return "trash"
