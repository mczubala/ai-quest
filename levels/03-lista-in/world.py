from quest.factory import Doc, sort_each

BINS = {"archive", "trash"}
INVOICE = Doc("invoice", "faktura", "invoice", "archive")
CONTRACT = Doc("contract", "umowa", "contract", "archive")
RECEIPT = Doc("receipt", "paragon", "receipt", "archive")
SPAM = Doc("spam", "spam", "spam", "trash")


def run(machine):
    return sort_each(machine["sort"], [INVOICE, CONTRACT, SPAM, RECEIPT, CONTRACT, SPAM, RECEIPT], BINS)
