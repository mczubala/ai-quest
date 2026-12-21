from quest.factory import Doc, sort_each

BINS = {"archive", "trash"}
INVOICE = Doc("invoice", "faktura", "invoice", "archive")


def run(machine):
    return sort_each(machine["sort"], [INVOICE] * 4, BINS)
