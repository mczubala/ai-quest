from ora.client import headers

token = headers()["Authorization"]
print("Łączę z ORĄ. Klucz kończy się na:", token[-4:])
