# Task.WhenAll z limitem

**Klient:** MarketMesh. Agent przed odpowiedzią pobiera kilkaset dokumentów z zewnętrznego API. API ma limit równoległych połączeń, a niektóre dokumenty wiszą w nieskończoność.
**Zlecenie:** przepisz batch fetcher.

```csharp
public record BatchResult(Dictionary<string, string> Ok, Dictionary<string, string> Failed);

public async Task<BatchResult> FetchAll(
    IReadOnlyList<string> ids,
    Func<string, CancellationToken, Task<string>> fetch,
    int maxConcurrency,
    TimeSpan timeout)
{
    var gate = new SemaphoreSlim(maxConcurrency);
    var tasks = ids.Select(async id =>
    {
        await gate.WaitAsync();
        try
        {
            using var cts = new CancellationTokenSource(timeout);
            return (id, content: await fetch(id, cts.Token), error: (string?)null);
        }
        catch (Exception ex) { return (id, content: (string?)null, error: ex.GetType().Name); }
        finally { gate.Release(); }
    });
    var results = await Task.WhenAll(tasks);
    return new BatchResult(
        results.Where(r => r.error is null).ToDictionary(r => r.id, r => r.content!),
        results.Where(r => r.error is not null).ToDictionary(r => r.id, r => r.error!));
}
```

## Wymagania
- Najwyżej `max_concurrency` wywołań `fetch` naraz.
- Każde wywołanie ma własny `timeout` w sekundach. Po jego przekroczeniu w `failed` ląduje `"TimeoutError"`.
- Wyjątek z jednego dokumentu nie przerywa pozostałych. W `failed[id]` zapisz nazwę klasy wyjątku.
- W `ok` kolejność kluczy jest taka sama jak kolejność `ids` (dicty w Pythonie zachowują kolejność wstawiania).

## Cheat sheet: C# → Python
| C# | Python |
|---|---|
| `Task<T>` | coroutine / `Awaitable[T]` |
| `Task.WhenAll(tasks)` | `await asyncio.gather(*coros)` (albo `asyncio.TaskGroup`) |
| `SemaphoreSlim` + `WaitAsync/Release` | `sem = asyncio.Semaphore(n)` + `async with sem:` |
| `CancellationTokenSource(timeout)` | `async with asyncio.timeout(seconds):` |
| `ex.GetType().Name` | `type(ex).__name__` |
| `Func<string, Task<string>>` | `Callable[[str], Awaitable[str]]` |

W Pythonie nie przekazuje się CancellationToken. Anulowanie wrzuca `CancelledError` do korutyny w miejscu `await`, a `asyncio.timeout` zamienia je na `TimeoutError`.

Plik do edycji: `fetcher.py`. Testy są asynchroniczne (`pytest-asyncio`).
