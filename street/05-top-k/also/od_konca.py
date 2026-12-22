ranking = sorted([c for c in cars if c["patrol"] == False], key=lambda c: c["speed"])
for c in ranking[-3:]:
    stop(c)
