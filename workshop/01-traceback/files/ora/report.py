from ora.energy import total


def build_report(rows):
    lines = ["RAPORT NOCNY"]
    lines.append(f"Odczyty: {len(rows)}")
    lines.append(f"Energia: {total(rows)} kWh")
    return "\n".join(lines)
