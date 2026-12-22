from ora.alarms import find_alarms
from ora.report import build_report
from ora.store import load_night

rows = load_night("data/night.json")
print(build_report(rows))
for row in find_alarms(rows, 50):
    print(f"ALARM {row['hour']}:00 {row['machine']} {row['kwh']} kWh")
