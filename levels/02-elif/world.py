from quest.factory import Doc, sort_each

BINS = {"archive", "legal", "trash"}
INVOICE = Doc("invoice", "faktura", "invoice", "archive")
CONTRACT = Doc("contract", "umowa", "contract", "legal")
SPAM = Doc("spam", "spam", "spam", "trash")


def run(machine):
    return sort_each(machine["sort"], [INVOICE, CONTRACT, SPAM, CONTRACT, INVOICE, SPAM], BINS)
