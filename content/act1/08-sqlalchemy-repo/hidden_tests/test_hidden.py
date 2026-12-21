from collections.abc import Iterator
from decimal import Decimal

import pytest
from sqlalchemy import create_engine, event, func, select
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from listings import Base, Listing, ListingRepository, Review


@pytest.fixture
def engine() -> Iterator[Engine]:
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    yield engine
    engine.dispose()


@pytest.fixture
def session(engine: Engine) -> Iterator[Session]:
    with Session(engine) as s:
        yield s


@pytest.fixture
def repo(session: Session) -> ListingRepository:
    return ListingRepository(session)


def test_deactivate_missing_raises_key_error(repo):
    with pytest.raises(KeyError):
        repo.deactivate(404)


def test_unknown_seller_gives_empty_list(repo):
    repo.add("X", Decimal("1"), "s1")
    assert repo.active_by_seller("nobody") == []


def test_top_rated_min_reviews_and_title_tiebreak(repo, session):
    for title, stars in [("Zebra", [4, 4]), ("Alfa", [5, 3]), ("Solo", [5])]:
        listing = repo.add(title, Decimal("1"), "s1")
        listing.reviews.extend(Review(stars=s) for s in stars)
    repo.add("Bez ocen", Decimal("1"), "s1")
    session.flush()
    assert repo.top_rated(min_reviews=2) == [("Alfa", 4.0), ("Zebra", 4.0)]


def test_top_rated_is_a_single_query(repo, session, engine):
    for i in range(5):
        listing = repo.add(f"L{i}", Decimal("1"), "s1")
        listing.reviews.extend([Review(stars=5), Review(stars=i % 5 + 1)])
    session.flush()
    session.expire_all()
    statements: list[str] = []
    event.listen(engine, "before_cursor_execute", lambda *args: statements.append(args[2]))
    repo.top_rated(min_reviews=1)
    assert len(statements) == 1, f"DBA widzi {len(statements)} zapytań zamiast jednego (N+1?)"


def test_repository_does_not_commit(repo, session, engine):
    repo.add("Szkic", Decimal("1"), "s1")
    session.rollback()
    with Session(engine) as other:
        count = other.scalar(select(func.count()).select_from(Listing))
        assert count == 0, "repozytorium nie powinno samo commitować"


def test_price_roundtrips_as_decimal(repo, session):
    listing = repo.add("Lampa", Decimal("19.99"), "s1")
    session.expire_all()
    assert session.get(Listing, listing.id).price == Decimal("19.99")
