from quest.factory import Doc, split_batch

AMOUNTS = [250, 4800, 1000, 90, 12500, 1001, 640, 3100]
DOCS = [Doc({"id": i, "amount": amount}, f"{amount} zł", "invoice", "boss" if amount > 1000 else "standard")
        for i, amount in enumerate(AMOUNTS, 1)]


def run(machine):
    return split_batch(machine["pick"]([d.value for d in DOCS]), DOCS, "boss", "standard")
