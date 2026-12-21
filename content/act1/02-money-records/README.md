# Pieniądze, które się nie zmieniają

**Klient:** fintech, który liczy faktury dla agentów AI (płacą za tokeny).
**Zlecenie:** przenieś value objecty do Pythona.

```csharp
public record Money(decimal Amount, string Currency)
{
    public Money
    {
        if (Currency.Length != 3) throw new ArgumentException("Currency must be ISO code");
        Currency = Currency.ToUpperInvariant();
    }

    public static Money operator +(Money a, Money b) =>
        a.Currency == b.Currency ? a with { Amount = a.Amount + b.Amount }
                                 : throw new InvalidOperationException("Currency mismatch");

    public Money Times(decimal factor) => this with { Amount = Math.Round(Amount * factor, 2) };
}

public record InvoiceLine(string Description, Money UnitPrice, int Quantity)
{
    public Money Total => UnitPrice.Times(Quantity);
}

public class Invoice
{
    private readonly List<InvoiceLine> _lines = new();
    public string Currency { get; }
    public Invoice(string currency) => Currency = currency.ToUpperInvariant();
    public IReadOnlyList<InvoiceLine> Lines => _lines;
    public void Add(InvoiceLine line) { /* wyjątek gdy waluta inna niż faktury */ _lines.Add(line); }
    public Money Total => _lines.Aggregate(new Money(0, Currency), (acc, l) => acc + l.Total);
}
```

## Cheat sheet: C# → Python
| C# | Python |
|---|---|
| konstruktor primary w recordzie z walidacją | `__post_init__` w `@dataclass(frozen=True)` |
| przypisanie w konstruktorze frozen recordu | `object.__setattr__(self, "currency", ...)` w `__post_init__` |
| `a with { Amount = x }` | `dataclasses.replace(a, amount=x)` |
| `operator +` | `def __add__(self, other)` |
| `public Money Total => ...` | `@property` |
| `IReadOnlyList<T>` | `Sequence[T]` (zwróć krotkę albo kopię) |
| `Aggregate(seed, f)` | `functools.reduce(f, xs, seed)` albo `sum(xs, start)` |
| `Math.Round(x, 2)` (banker's rounding!) | `x.quantize(Decimal("0.01"), rounding=ROUND_HALF_EVEN)` |
| `ArgumentException` | `ValueError` |
| `InvalidOperationException` | `ValueError` albo własny wyjątek |

Plik do edycji: `money.py`.
