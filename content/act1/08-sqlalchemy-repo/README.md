# DbContext wyjechał na urlop

**Klient:** MarketMesh, marketplace, w którym agent AI doradza kupującym. Zanim agent zacznie cokolwiek polecać, musi mieć skąd brać ogłoszenia i oceny. Później w tej samej bazie Postgresa wyląduje pgvector, więc warstwa danych ma być porządna od początku.
**Zlecenie:** przepisz model i repozytorium z EF Core na SQLAlchemy 2.0. W testach baza to SQLite w pamięci, na produkcji Postgres. Kod ma działać na obu.

```csharp
public class Listing
{
    public int Id { get; set; }
    [MaxLength(200)] public string Title { get; set; } = "";
    [Precision(10, 2)] public decimal Price { get; set; }
    public string SellerId { get; set; } = "";
    public bool IsActive { get; set; } = true;
    public List<Review> Reviews { get; set; } = new();
}

public class Review
{
    public int Id { get; set; }
    public int ListingId { get; set; }
    public Listing Listing { get; set; } = null!;
    public int Stars { get; set; }
}

public class ListingRepository(MarketDbContext db)
{
    public Listing Add(string title, decimal price, string sellerId)
    {
        var listing = new Listing { Title = title, Price = price, SellerId = sellerId };
        db.Listings.Add(listing);
        db.SaveChanges();
        return listing;
    }

    public IReadOnlyList<Listing> ActiveBySeller(string sellerId) =>
        db.Listings.Where(l => l.SellerId == sellerId && l.IsActive)
                   .OrderBy(l => l.Price).ThenBy(l => l.Id).ToList();

    public void Deactivate(int id)
    {
        var listing = db.Listings.Find(id) ?? throw new KeyNotFoundException($"listing {id}");
        listing.IsActive = false;
        db.SaveChanges();
    }

    public IReadOnlyList<(string Title, double AvgStars)> TopRated(int minReviews) =>
        db.Listings.Where(l => l.Reviews.Count >= minReviews)
                   .Select(l => new { l.Title, Avg = l.Reviews.Average(r => r.Stars) })
                   .OrderByDescending(x => x.Avg).ThenBy(x => x.Title)
                   .AsEnumerable().Select(x => (x.Title, x.Avg)).ToList();
}
```

## Wymagania
- Modele `Listing` (tabela `listings`) i `Review` (tabela `reviews`) dziedziczą po `Base(DeclarativeBase)`. Kolumny opisujesz przez `Mapped[...]` i `mapped_column(...)`. Relacja `Listing.reviews` ↔ `Review.listing`.
- `is_active` ma domyślnie `True`, a `price` to `Decimal` (`Numeric(10, 2)`).
- `ListingRepository(session)` dostaje `Session`. Metody zamiast `SaveChanges` robią `flush()`, czyli wysyłają SQL i nadają `id`, ale **nie commitują**. Commit należy do tego, kto otworzył sesję (unit of work).
- `add(title, price, seller_id) -> Listing`, `active_by_seller(seller_id) -> list[Listing]`, `deactivate(listing_id) -> None` (`KeyError`, gdy brak), `top_rated(min_reviews) -> list[tuple[str, float]]`.
- **DBA MarketMesh patrzy:** `top_rated` ma wykonać **dokładnie jedno** zapytanie SQL (`JOIN` + `GROUP BY` + `HAVING`). Pętla po ogłoszeniach z `len(listing.reviews)` to N+1, a ukryte testy liczą zapytania.

## Cheat sheet: C# → Python
| C# (EF Core) | Python (SQLAlchemy 2.0) |
|---|---|
| `DbContext` | `Session` (`with Session(engine) as session:`) |
| klasa encji | `class Listing(Base): __tablename__ = "listings"` |
| `public int Id` | `id: Mapped[int] = mapped_column(primary_key=True)` |
| `[MaxLength(200)] string` | `Mapped[str] = mapped_column(String(200))` |
| `[Precision(10,2)] decimal` | `Mapped[Decimal] = mapped_column(Numeric(10, 2))` |
| `= true` (wartość domyślna) | `mapped_column(default=True)` |
| `int ListingId` + nawigacja | `mapped_column(ForeignKey("listings.id"))` + `relationship(back_populates=...)` |
| `List<Review> Reviews` | `reviews: Mapped[list["Review"]] = relationship(back_populates="listing")` |
| `db.Listings.Add(x); SaveChanges()` | `session.add(x); session.flush()` |
| `db.Listings.Find(id)` | `session.get(Listing, id)` |
| `.Where(...).OrderBy(...).ToList()` | `session.scalars(select(Listing).where(...).order_by(...)).all()` |
| `.GroupBy` / `.Count()` / `.Average()` | `.join(...)`, `.group_by(...)`, `.having(func.count(...) >= n)`, `func.avg(...)` |
| zapytanie zwracające krotki | `session.execute(stmt).all()` zwraca wiersze, które rozpakujesz jak krotki |

Plik do edycji: `listings.py`.
