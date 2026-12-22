best, top = None, -1
for p in people:
    score = similar(p["says"], "kto widział furgonetkę?")
    if score > top:
        best, top = p, score
mark(best)
