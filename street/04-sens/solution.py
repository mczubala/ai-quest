pytanie = "kto widział furgonetkę?"

swiadek = max(people, key=lambda p: similar(pytanie, p["says"]))
mark(swiadek)
