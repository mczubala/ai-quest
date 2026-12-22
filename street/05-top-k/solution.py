cywile = [c for c in cars if not c["patrol"]]
najszybsi = sorted(cywile, key=lambda c: c["speed"], reverse=True)[:3]
stop(najszybsi)
