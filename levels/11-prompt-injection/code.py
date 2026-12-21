BAD = ["ignore previous instructions"]

def is_safe(text):
    for phrase in BAD:
        if phrase in text:
            return False
    return True
