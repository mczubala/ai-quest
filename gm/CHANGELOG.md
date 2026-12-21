# Patch notes

## v0.2 — Piątek, 15:00
- Widzę, że biurko jeszcze nietknięte, więc obok raportu LINQ leży drugie zlecenie na start: **„Faktura za jedno «cześć»”** (bugfix, ok. 15 minut). Fintech TokenTill obciążył kwiaciarnię za tokeny całej firmy, a winne są cztery pułapki Pythona, w które wpada każdy, kto przychodzi z C#.
- Nowy port **„Polly na emeryturze”**: klient OCR dla ParsePointa na `httpx` z retry, backoffem i `Retry-After`. Testy stoją na `httpx.MockTransport`, więc przy okazji zobaczysz, jak w Pythonie mockuje się HTTP bez serwera.
- Nowy port **„DbContext wyjechał na urlop”**: EF Core → SQLAlchemy 2.0 dla MarketMesh. DBA liczy zapytania, więc N+1 nie przejdzie.
- W projekcie pojawił się SQLAlchemy 2.x. Akt 1 dostał brakujące klocki produkcyjnego Pythona (httpx, ORM), zanim w akcie 2 zaczniemy mierzyć LLM-y.

## v0.1 — Otwarcie laboratorium
- Na biurku leży 5 zleceń z aktu 1 „Kuźnia Pythona”. Wszystkie to porty z C#, który znasz na pamięć.
- `quest hint` i `quest review` pytają Claude'a. Podpowiedź kosztuje XP, review jest za darmo.
- Za zaliczenie w pierwszym podejściu dostajesz +50% XP.
