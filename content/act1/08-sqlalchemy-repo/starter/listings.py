from decimal import Decimal

from sqlalchemy.orm import DeclarativeBase, Session


class Base(DeclarativeBase):
    pass


class Listing:
    """TODO: zamień na model ORM: class Listing(Base), tabela "listings"."""


class Review:
    """TODO: zamień na model ORM: class Review(Base), tabela "reviews"."""


class ListingRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def add(self, title: str, price: Decimal, seller_id: str) -> Listing:
        raise NotImplementedError

    def active_by_seller(self, seller_id: str) -> list[Listing]:
        raise NotImplementedError

    def deactivate(self, listing_id: int) -> None:
        raise NotImplementedError

    def top_rated(self, min_reviews: int) -> list[tuple[str, float]]:
        raise NotImplementedError
