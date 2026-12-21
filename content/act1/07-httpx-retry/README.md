# Polly na emeryturze

**Klient:** ParsePoint. Zewnętrzny dostawca OCR wyciąga tekst ze skanów faktur. Działa świetnie, z wyjątkiem piątków o 15:00, kiedy (według ich supportu) „wdrażają poprawki stabilności”.
**Zlecenie:** przepisz klienta OCR z .NET na Pythona. Ten sam kod będzie potem wołał API LLM, które też lubi zwracać 429 i 529, więc retry musi być porządne.

```csharp
public record OcrResult(string Text, double Confidence);
public class DocumentNotFoundException(string documentId) : Exception { public string DocumentId => documentId; }

public class OcrClient(HttpClient http)
{
    private static readonly AsyncRetryPolicy<HttpResponseMessage> Retry = Policy
        .Handle<HttpRequestException>()
        .OrResult<HttpResponseMessage>(r => (int)r.StatusCode >= 500 || (int)r.StatusCode == 429)
        .WaitAndRetryAsync(
            retryCount: 3,
            sleepDurationProvider: (attempt, outcome, _) =>
                outcome.Result?.Headers.RetryAfter?.Delta              // 429 z Retry-After: czekaj tyle, ile każą
                ?? TimeSpan.FromSeconds(0.1 * Math.Pow(2, attempt - 1)), // inaczej 0.1, 0.2, 0.4 s
            onRetryAsync: (_, _, _, _) => Task.CompletedTask);

    public async Task<OcrResult> ExtractAsync(string documentId, CancellationToken ct = default)
    {
        var resp = await Retry.ExecuteAsync(
            () => http.PostAsJsonAsync("/v1/extract", new { document_id = documentId }, ct));
        if (resp.StatusCode == HttpStatusCode.NotFound) throw new DocumentNotFoundException(documentId);
        resp.EnsureSuccessStatusCode();
        return (await resp.Content.ReadFromJsonAsync<OcrResult>(ct))!;
    }
}
```

## Wymagania
- `OcrClient(http, *, max_retries=3, base_delay=0.1, sleep=asyncio.sleep)`. `http` to wstrzyknięty `httpx.AsyncClient` (z ustawionym `base_url`), a `sleep` to wstrzykiwana funkcja czekania. Testy podają fałszywe `sleep`, żeby nie czekać naprawdę.
- `await client.extract(document_id)` wysyła `POST /v1/extract` z JSON-em `{"document_id": ...}` i zwraca `OcrResult` (model Pydantic z polami `text` i `confidence`).
- Ponawiaj przy statusie `>= 500`, przy `429` i przy błędzie sieci (`httpx.TransportError`). Najwyżej `max_retries` ponowień, czyli `max_retries + 1` prób.
- Przerwy: `base_delay * 2**(n-1)` przed n-tym ponowieniem. Jeśli odpowiedź 429 ma nagłówek `Retry-After` w sekundach, czekaj tyle, ile mówi.
- `404` daje `DocumentNotFound` z polem `document_id`, bez ponawiania. Inne `4xx` dają `httpx.HTTPStatusError`, też bez ponawiania.
- Gdy ponowienia się skończą: przy złym statusie leci `httpx.HTTPStatusError`, a przy błędzie sieci oryginalny wyjątek sieciowy.

## Jak to się testuje (warto podejrzeć testy)
Nikt nie stawia serwera. `httpx.MockTransport(handler)` to odpowiednik własnego `HttpMessageHandler` w .NET: handler dostaje `httpx.Request` i zwraca `httpx.Response`. Klienta tworzy się tak: `httpx.AsyncClient(transport=httpx.MockTransport(handler), base_url="https://ocr.test")`.

## Cheat sheet: C# → Python
| C# | Python |
|---|---|
| `HttpClient` wstrzyknięty przez DI | `httpx.AsyncClient` przekazany w `__init__` |
| `PostAsJsonAsync(url, obj)` | `await http.post(url, json={...})` |
| `resp.StatusCode` | `resp.status_code` (int) |
| `EnsureSuccessStatusCode()` | `resp.raise_for_status()` (rzuca `httpx.HTTPStatusError`) |
| `HttpRequestException` (sieć) | `httpx.TransportError` (np. `httpx.ConnectError`) |
| `resp.Headers.RetryAfter.Delta` | `resp.headers.get("retry-after")` (nagłówki bez rozróżniania wielkości liter) |
| `ReadFromJsonAsync<OcrResult>()` | `OcrResult.model_validate(resp.json())` |
| `Task.Delay(ts)` | `await asyncio.sleep(seconds)`, tutaj `await self._sleep(seconds)` |
| własny `HttpMessageHandler` w testach | `httpx.MockTransport(handler)` |
| Polly | pętla `for attempt in range(max_retries + 1)` (albo biblioteka `tenacity`, ale tu piszesz ręcznie) |

Plik do edycji: `ocr_client.py`.
