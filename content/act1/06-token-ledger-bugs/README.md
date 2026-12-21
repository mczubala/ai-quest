# Faktura za jedno „cześć”

**Klient:** TokenTill, fintech, który rozlicza firmy za zużycie tokenów LLM.
**Zgłoszenie (priorytet: płonie):**

> Pani Halina z kwiaciarni „Storczyk” napisała do naszego bota jedno słowo: „cześć”.
> Dostała fakturę na 1 843,27 zł, z pozycjami za modele, o których nie słyszała.
> Księgowość twierdzi też, że kwoty „czasem różnią się o grosz”. Rabaty dostają nie ci, co trzeba.
> Kod napisał stażysta, który „przecież zna C#, a Python to to samo, tylko bez klamerek”.

Moduł `billing.py` wygląda niewinnie i nawet się uruchamia. Ma cztery błędy, a każdy z nich to klasyczna pułapka dla kogoś, kto przychodzi z C#. Znajdź je i napraw. Nazwy funkcji i typy zwracane zostają bez zmian.

## Objawy
1. **Wspólna kieszeń.** Dwa nowe `Ledger` dla różnych klientów widzą nawzajem swoje wpisy. A gdy przekażesz do `Ledger` własną listę, `add()` po cichu dopisuje do niej.
2. **Grosz w tę, grosz w tamtą.** `total()` ma zwracać `Decimal` zaokrąglony do groszy **w górę od połowy** (`0.025 → 0.03`), a zwraca `float`.
3. **Wszyscy w najwyższym progu.** `build_tier_checks([100, 1000])` zwraca dwie funkcje, ale obie sprawdzają próg 1000.
4. **Znikające największe zużycie.** `summarize()` dostaje czasem generator i wtedy `biggest` wynosi 0.

Dodatkowo nieznany model ma dawać `ValueError` z nazwą modelu, a nie `KeyError`, który kończy się błędem 500.

## Cheat sheet: C# → Python
| C# | Python | Pułapka |
|---|---|---|
| parametr domyślny `= null` + `?? new List<>()` | `entries: list[Usage] \| None = None` | wartość domyślna `= []` powstaje **raz**, przy definicji funkcji, i jest współdzielona |
| `decimal` | `Decimal` | `float` to `double`. Do pieniędzy używaj `Decimal` i `quantize(Decimal("0.01"), ROUND_HALF_UP)` |
| `Math.Round(x, 2)` | `round(x, 2)` | `round` w Pythonie zaokrągla „do parzystej” (banker's rounding), tak jak domyślnie `Math.Round` |
| lambda w pętli `foreach` (C# 5+ łapie kopię) | `lambda t, limit=limit: ...` albo `functools.partial` | Python łapie **zmienną**, nie wartość: wszystkie lambdy widzą ostatnią wartość |
| `IEnumerable<T>` można przejść wiele razy | `Iterable[T]` | generator przechodzi się **raz**. Zrób `list(...)` albo licz w jednym przejściu |
| `KeyNotFoundException` | `KeyError` | łap go i rzucaj `ValueError` z czytelnym komunikatem (`raise ... from None`) |

Plik do edycji: `billing.py`. Zadanie zaliczasz, gdy przejdą testy jawne i ukryte.
