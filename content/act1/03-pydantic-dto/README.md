# DTO, które same się walidują

**Klient:** ParsePoint 2.0. API do ekstrakcji danych z dokumentów przyjmuje żądania od frontendu w camelCase.
**Zlecenie:** przenieś request i response na Pydantic v2.

Dlaczego to ważne w AI: structured output, tool calling i odpowiedzi z LLM parsuje się w Pythonie właśnie modelami Pydantic.

```csharp
public enum ExtractionMode { Fast, Accurate }

public class ExtractionRequest
{
    [Required, StringLength(200, MinimumLength = 1)]
    public string DocumentName { get; set; }

    [Required, RegularExpression(@"^[a-z]{2}$")]
    public string Language { get; set; } = "pl";

    [Range(0.0, 1.0)]
    public double MinConfidence { get; set; } = 0.7;

    public ExtractionMode Mode { get; set; } = ExtractionMode.Fast;

    [MinLength(1)]
    public List<string> Fields { get; set; }   // np. ["nip", "kwota", "data"]
}

public record ExtractedField(string Name, string? Value, double Confidence);

public record ExtractionResponse(string DocumentName, List<ExtractedField> Fields)
{
    // pola z confidence poniżej progu z requestu trzeba odfiltrować w metodzie Accepted(minConfidence)
}
```

JSON z frontu wygląda tak: `{"documentName": "faktura.pdf", "minConfidence": 0.9, "mode": "accurate", "fields": ["nip"]}`.

## Wymagania
- Modele przyjmują JSON w **camelCase**, a w Pythonie pola są w **snake_case**. Dump do JSON-a też ma być w camelCase.
- Pola z `fields` są normalizowane: bez spacji na brzegach, małymi literami, bez duplikatów (kolejność zostaje).
- `ExtractionResponse.accepted(min_confidence)` zwraca listę pól z `confidence >= min_confidence`.

## Cheat sheet: C# → Python
| C# | Python (Pydantic v2) |
|---|---|
| `[StringLength(200, MinimumLength=1)]` | `Annotated[str, Field(min_length=1, max_length=200)]` |
| `[RegularExpression]` | `Field(pattern=r"...")` |
| `[Range(0,1)]` | `Field(ge=0, le=1)` |
| `enum` | `class Mode(StrEnum)` |
| `JsonNamingPolicy.CamelCase` | `model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)` (`from pydantic.alias_generators import to_camel`) |
| `JsonSerializer.Deserialize<T>(json)` | `T.model_validate_json(json)` |
| `JsonSerializer.Serialize(obj)` | `obj.model_dump_json(by_alias=True)` |
| własny `IValidatableObject` | `@field_validator("fields")` |
| `string?` | `str \| None` |

Plik do edycji: `dto.py`.
