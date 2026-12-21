from quest.factory import Doc, sort_each

BINS = {"finance", "legal", "trash"}
INVOICE = Doc("invoice", "faktura", "invoice", "finance")
CONTRACT = Doc("contract", "umowa", "contract", "legal")
PIZZA = Doc("pizza", "pizza?!", "pizza", "trash")
CAT = Doc("cat photo", "zdjęcie kota", "photo", "trash")


def run(machine):
    return sort_each(machine["sort"], [INVOICE, CONTRACT, PIZZA, INVOICE, CAT, CONTRACT, PIZZA], BINS)
