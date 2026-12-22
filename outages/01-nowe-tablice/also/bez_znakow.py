ALLOWED = ["ORA1", "K1994"]

def gate_open(plate):
    parts = plate.upper().replace("-", " ").split()
    return len(parts) == 2 and "".join(parts) in ALLOWED
