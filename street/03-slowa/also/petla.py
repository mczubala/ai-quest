def o_bramie(p):
    return "BRAM" in p["says"].upper()

mark(list(filter(o_bramie, people)))
