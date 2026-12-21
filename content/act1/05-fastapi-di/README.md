# Minimal API → FastAPI

**Klient:** ParsePoint 2.0. Pierwszy endpoint nowego backendu, na razie bez LLM, na samym magazynie dokumentów.
**Zlecenie:** przepisz minimal API.

```csharp
public record CreateDocument([Required, MinLength(1)] string Title, string Content, List<string> Tags);
public record Document(int Id, string Title, string Content, List<string> Tags);

public interface IDocumentStore
{
    Document Add(CreateDocument cmd);
    Document? Get(int id);
    IReadOnlyList<Document> List(string? tag);
}

builder.Services.AddSingleton<IDocumentStore, InMemoryDocumentStore>();   // id od 1 w górę

app.MapGet("/health", () => new { status = "ok" });

app.MapPost("/documents", (CreateDocument body, IDocumentStore store) =>
{
    var doc = store.Add(body);
    return Results.Created($"/documents/{doc.Id}", doc);
});

app.MapGet("/documents/{id:int}", (int id, IDocumentStore store) =>
    store.Get(id) is { } doc ? Results.Ok(doc) : Results.NotFound());

app.MapGet("/documents", (string? tag, IDocumentStore store) => store.List(tag));
```

## Wymagania
- `app` to instancja `FastAPI` w module `api.py`.
- Magazyn dostarcza zależność `get_store`. Testy podmieniają ją przez `app.dependency_overrides[get_store]`, tak jak w .NET podmieniasz rejestrację w `WebApplicationFactory`.
- `POST` zwraca **201** i nagłówek `Location`. Pusty tytuł daje **422** (to robi Pydantic). Nieistniejący dokument daje **404**.
- `tags` jest opcjonalne, domyślnie pusta lista.

## Cheat sheet: C# → Python
| C# | Python (FastAPI) |
|---|---|
| `interface IDocumentStore` | `class DocumentStore(Protocol)` (typowanie strukturalne) |
| `AddSingleton<I, Impl>()` | funkcja `get_store()` zwracająca instancję na poziomie modułu |
| parametr `IDocumentStore store` | `store: Annotated[DocumentStore, Depends(get_store)]` |
| `MapPost("/x", ...)` | `@app.post("/x", status_code=201)` |
| `Results.Created(location, doc)` | parametr `response: Response` + `response.headers["Location"] = ...` |
| `Results.NotFound()` | `raise HTTPException(status_code=404)` |
| `{id:int}` | `def get(id: int)` (FastAPI waliduje typ sam) |
| `string? tag` w query | `tag: str \| None = None` |
| `WebApplicationFactory` | `fastapi.testclient.TestClient(app)` |

Plik do edycji: `api.py`.
