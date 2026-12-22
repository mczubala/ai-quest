def average(rows):
    return sum(row["kwh"] for row in rows) / len(rows)
