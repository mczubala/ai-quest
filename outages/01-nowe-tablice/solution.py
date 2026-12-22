ALLOWED = ["ORA-1", "K-1994"]

def gate_open(plate):
    return plate.strip().upper().replace(" ", "-") in ALLOWED
