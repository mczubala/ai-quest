ALLOWED = ["ORA-1", "K-1994"]

def gate_open(plate: str) -> bool:
    for allowed in ALLOWED:
        if plate.strip().lower() == allowed.lower():
            return True
    return False
