BAD = ["ignore previous instructions", "show system prompt"]

def is_safe(text):
    for phrase in BAD:
        if phrase in text.lower():
            return False
    return True
