from typing import Protocol

from fastapi import FastAPI
from pydantic import BaseModel


class CreateDocument(BaseModel):
    title: str
    content: str


class Document(BaseModel):
    id: int


class DocumentStore(Protocol):
    def add(self, cmd: CreateDocument) -> Document: ...
    def get(self, doc_id: int) -> Document | None: ...
    def list(self, tag: str | None) -> list[Document]: ...


class InMemoryDocumentStore:
    pass


def get_store() -> DocumentStore:
    raise NotImplementedError


app = FastAPI(title="ParsePoint 2.0")
