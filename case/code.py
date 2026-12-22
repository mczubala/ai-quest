# Zwróć listę chunks: stringów dla modelu.

def search(question, docs):
    chunks = [d["text"] for d in docs]
    return chunks[:3]
