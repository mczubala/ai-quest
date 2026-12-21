from collections.abc import Iterator

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from listings import Base, ListingRepository


@pytest.fixture
def session() -> Iterator[Session]:
    """Świeża baza SQLite w pamięci na każdy test. Odpowiednik WebApplicationFactory + InMemory provider."""
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    with Session(engine) as s:
        yield s
    engine.dispose()


@pytest.fixture
def repo(session: Session) -> ListingRepository:
    return ListingRepository(session)
