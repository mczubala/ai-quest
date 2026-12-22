from ora.verdict import parse_verdict

ANSWERS = [
    '{"document": 1, "fraud": 0.92}',
    '{"document": 2, "fraud": 0.08}',
    '{"document": 3, "fraud": "wysoki"}',
    '{"document": 4, "fraud": 17}',
]

for answer in ANSWERS:
    verdict = parse_verdict(answer)
    if verdict is None:
        print("DO CZŁOWIEKA:", answer)
    elif verdict.fraud > 0.5:
        print("BLOKADA: dokument", verdict.document)
    else:
        print("OK: dokument", verdict.document)
