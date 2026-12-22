def average(rows):
    if not rows:
        return 0
    return sum(row["kwh"] for row in rows) / len(rows)
