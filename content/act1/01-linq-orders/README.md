# Raport zamówień bez LINQ

**Klient:** sklep internetowy, który migruje backend z .NET na Pythona.
**Zlecenie:** przepisz moduł raportów. Oto oryginał:

```csharp
public record Order(string Id, string Customer, decimal Amount, string Status);

public static class Reports
{
    public static Dictionary<string, decimal> TotalByCustomer(IEnumerable<Order> orders) =>
        orders.Where(o => o.Status != "cancelled")
              .GroupBy(o => o.Customer)
              .ToDictionary(g => g.Key, g => g.Sum(o => o.Amount));

    public static List<string> TopCustomers(IEnumerable<Order> orders, int n) =>
        TotalByCustomer(orders)
              .OrderByDescending(kv => kv.Value).ThenBy(kv => kv.Key)
              .Take(n).Select(kv => kv.Key).ToList();

    public static Dictionary<string, int> CountByStatus(IEnumerable<Order> orders) =>
        orders.GroupBy(o => o.Status).ToDictionary(g => g.Key, g => g.Count());
}
```

## Cheat sheet: C# → Python
| C# | Python |
|---|---|
| `record Order(...)` | `@dataclass(frozen=True)` albo `NamedTuple` |
| `decimal` | `from decimal import Decimal` |
| `.Where(...).Select(...)` | comprehension: `[f(x) for x in xs if cond(x)]` |
| `.GroupBy(...).ToDictionary(...)` | `collections.defaultdict` albo `Counter` |
| `.OrderByDescending(a).ThenBy(b)` | `sorted(xs, key=lambda x: (-a(x), b(x)))` |
| `.Take(n)` | slice: `xs[:n]` |
| `IEnumerable<T>` | `Iterable[T]` z `collections.abc` |

**Uwaga:** `orders` może być generatorem, więc da się po nim przejść tylko raz.

Plik do edycji: `orders.py`. Zadanie zaliczasz, gdy przejdą testy jawne i ukryte.
