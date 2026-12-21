from decimal import Decimal

from listings import Listing, Review


def test_add_assigns_id_and_defaults(repo):
    listing = repo.add("Rower szosowy", Decimal("2499.99"), "seller-1")
    assert listing.id is not None
    assert listing.is_active is True


def test_active_by_seller_filters_and_sorts_by_price(repo):
    repo.add("Drogi", Decimal("300"), "s1")
    repo.add("Tani", Decimal("10"), "s1")
    repo.add("Cudzy", Decimal("1"), "s2")
    gone = repo.add("Sprzedany", Decimal("5"), "s1")
    gone.is_active = False
    assert [l.title for l in repo.active_by_seller("s1")] == ["Tani", "Drogi"]


def test_deactivate(repo, session):
    listing = repo.add("Kajak", Decimal("800"), "s1")
    repo.deactivate(listing.id)
    assert session.get(Listing, listing.id).is_active is False


def test_top_rated_orders_by_average(repo, session):
    meh = repo.add("Meh", Decimal("1"), "s1")
    wow = repo.add("Wow", Decimal("1"), "s1")
    meh.reviews.extend([Review(stars=3), Review(stars=2)])
    wow.reviews.extend([Review(stars=5), Review(stars=4)])
    session.flush()
    assert repo.top_rated(min_reviews=1) == [("Wow", 4.5), ("Meh", 2.5)]
