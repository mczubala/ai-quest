def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}


def test_create_returns_201_with_location(client):
    r = client.post("/documents", json={"title": "Faktura", "content": "NIP 123", "tags": ["faktura"]})
    assert r.status_code == 201
    assert r.headers["location"] == "/documents/1"
    assert r.json() == {"id": 1, "title": "Faktura", "content": "NIP 123", "tags": ["faktura"]}


def test_get_existing_and_missing(client):
    client.post("/documents", json={"title": "A", "content": ""})
    assert client.get("/documents/1").json()["title"] == "A"
    assert client.get("/documents/99").status_code == 404


def test_empty_title_is_422(client):
    assert client.post("/documents", json={"title": "", "content": "x"}).status_code == 422


def test_list_filters_by_tag(client):
    client.post("/documents", json={"title": "A", "content": "", "tags": ["umowa"]})
    client.post("/documents", json={"title": "B", "content": "", "tags": ["faktura"]})
    assert [d["title"] for d in client.get("/documents", params={"tag": "faktura"}).json()] == ["B"]
    assert len(client.get("/documents").json()) == 2
