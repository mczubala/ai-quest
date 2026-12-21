from decimal import Decimal

from sqlalchemy import ForeignKey, Numeric, String, func, select
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class Listing(Base):
    __tablename__ = "listings"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(200))
    price: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    seller_id: Mapped[str] = mapped_column(String(64), index=True)
    is_active: Mapped[bool] = mapped_column(default=True)
    reviews: Mapped[list["Review"]] = relationship(back_populates="listing", cascade="all, delete-orphan")


class Review(Base):
    __tablename__ = "reviews"

    id: Mapped[int] = mapped_column(primary_key=True)
    listing_id: Mapped[int] = mapped_column(ForeignKey("listings.id"))
    stars: Mapped[int]
    listing: Mapped[Listing] = relationship(back_populates="reviews")


class ListingRepository:
    """Repozytorium nie commituje: flush wysyła SQL i nadaje id, commit robi właściciel sesji."""

    def __init__(self, session: Session) -> None:
        self._session = session

    def add(self, title: str, price: Decimal, seller_id: str) -> Listing:
        listing = Listing(title=title, price=price, seller_id=seller_id)
        self._session.add(listing)
        self._session.flush()
        return listing

    def active_by_seller(self, seller_id: str) -> list[Listing]:
        stmt = (
            select(Listing)
            .where(Listing.seller_id == seller_id, Listing.is_active)
            .order_by(Listing.price, Listing.id)
        )
        return list(self._session.scalars(stmt))

    def deactivate(self, listing_id: int) -> None:
        listing = self._session.get(Listing, listing_id)
        if listing is None:
            raise KeyError(f"listing {listing_id}")
        listing.is_active = False
        self._session.flush()

    def top_rated(self, min_reviews: int) -> list[tuple[str, float]]:
        avg_stars = func.avg(Review.stars)
        stmt = (
            select(Listing.title, avg_stars)
            .join(Listing.reviews)
            .group_by(Listing.id, Listing.title)
            .having(func.count(Review.id) >= min_reviews)
            .order_by(avg_stars.desc(), Listing.title)
        )
        return [(title, float(avg)) for title, avg in self._session.execute(stmt)]
