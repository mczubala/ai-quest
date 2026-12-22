import json


def load_night(path):
    with open(path) as file:
        return json.load(file)
