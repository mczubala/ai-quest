import re

def is_safe(text):
    return not re.search("ignore previous instructions|show system prompt", text, re.IGNORECASE)
