def find_alarms(rows, limit):
    return [row for row in rows if row["kwh"] > limit]


test_rows = [{"hour": 1, "machine": "test", "kwh": 999}]
print("TEST ALARMU:", find_alarms(test_rows, 50))
