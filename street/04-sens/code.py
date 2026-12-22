pytanie = "kto widział furgonetkę?"

swiadek = max(people, key=lambda p: p["distance"])
mark(swiadek)
