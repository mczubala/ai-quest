from quest.factory import Doc, sort_each

BINS = {"finance", "legal", "trash"}
INVOICE = Doc("invoice", "faktura", "invoice", "finance")
CONTRACT = Doc("contract", "umowa", "contract", "legal")
SAMPLE = Doc("sample", "próbka 7", "unknown", "trash")
PHOTO = Doc("photo", "zdjęcie hali", "photo", "trash")


def run(machine):
    return sort_each(machine["sort"], [INVOICE, CONTRACT, SAMPLE, INVOICE, PHOTO, CONTRACT, SAMPLE], BINS)
