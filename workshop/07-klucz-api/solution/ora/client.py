import os

API_KEY = os.environ["ORA_KEY"]


def headers():
    return {"Authorization": f"Bearer {API_KEY}"}
