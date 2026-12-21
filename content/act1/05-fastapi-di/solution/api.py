from typing import Annotated, Protocol

from fastapi import Depends, FastAPI, HTTPException, Response
from pydantic import BaseModel, Field


class CreateDocument(BaseModel):
    title: Annotated[str, Field(min_length=1)]
    content: str
    tags: list[str] = []


class Document(CreateDocument):
    id: int


class DocumentStore(Protocol):
    def add(self, cmd: CreateDocument) -> Document: ...
    def get(self, doc_id: int) -> Document | None: ...
    def list(self, tag: str | None) -> list[Document]: ...


class InMemoryDocumentStore:
    def __init__(self) -> None:
        self._docs: dict[int, Document] = {}

    def add(self, cmd: CreateDocument) -> Document:
        doc = Document(id=len(self._docs) + 1, **cmd.model_dump())
        self._docs[doc.id] = doc
        return doc

    def get(self, doc_id: int) -> Document | None:
        return self._docs.get(doc_id)

    def list(self, tag: str | None) -> list[Document]:
        return [d for d in self._docs.values() if tag is None or tag in d.tags]


_store = InMemoryDocumentStore()


def get_store() -> DocumentStore:
    return _store


Store = Annotated[DocumentStore, Depends(get_store)]
app = FastAPI(title="ParsePoint 2.0")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/documents", status_code=201)
def create_document(body: CreateDocument, store: Store, response: Response) -> Document:
    doc = store.add(body)
    response.headers["Location"] = f"/documents/{doc.id}"
    return doc


@app.get("/documents/{doc_id}")
def get_document(doc_id: int, store: Store) -> Document:
    doc = store.get(doc_id)
    if doc is None:
        raise HTTPException(status_code=404, detail="Document not found")
    return doc


@app.get("/documents")
def list_documents(store: Store, tag: str | None = None) -> list[Document]:
    return store.list(tag)
