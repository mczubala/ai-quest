from ora.report import build_report
from ora.store import load_night

rows = load_night("data/night.json")
print(build_report(rows))
