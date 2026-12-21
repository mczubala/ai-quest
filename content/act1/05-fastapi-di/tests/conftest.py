import pytest
from fastapi.testclient import TestClient

from api import InMemoryDocumentStore, app, get_store


@pytest.fixture
def client():
    store = InMemoryDocumentStore()
    app.dependency_overrides[get_store] = lambda: store
    yield TestClient(app)
    app.dependency_overrides.clear()
