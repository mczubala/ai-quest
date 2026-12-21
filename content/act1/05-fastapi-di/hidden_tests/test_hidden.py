from fastapi.testclient import TestClient

from api import Document, app, get_store


def test_tags_default_to_empty_list(client):
    assert client.post("/documents", json={"title": "A", "content": ""}).json()["tags"] == []


def test_non_int_id_is_422(client):
    assert client.get("/documents/abc").status_code == 422


def test_ids_increment(client):
    ids = [client.post("/documents", json={"title": t, "content": ""}).json()["id"] for t in "ABC"]
    assert ids == [1, 2, 3]


def test_endpoints_use_injected_store():
    class FakeStore:
        def add(self, cmd):
            return Document(id=42, title=cmd.title, content=cmd.content, tags=[])

        def get(self, doc_id):
            return Document(id=doc_id, title="fake", content="", tags=[])

        def list(self, tag):
            return []

    app.dependency_overrides[get_store] = lambda: FakeStore()
    try:
        c = TestClient(app)
        assert c.post("/documents", json={"title": "X", "content": ""}).json()["id"] == 42
        assert c.get("/documents/7").json()["title"] == "fake"
    finally:
        app.dependency_overrides.clear()


def test_default_store_is_singleton():
    assert get_store() is get_store()
