# Patch notes

## v4.8 — Lepsze sterowanie
- Panel kodu ma dwie kolumny: opis i dane po lewej, kod po prawej, a przyciski i wynik zawsze na ekranie.
- Edytor podpowiada nazwy i klucze z danych (Tab wstawia), domyka nawiasy i cudzysłowy, Shift+Tab cofa indent, a Cmd+/ komentuje linie. Działa też w Hali i Warsztacie.
- Auto skręca płynnie i spokojniej przy dużej prędkości. Hamulec ręczny nadal rzuca tyłem. Shift to bieg.
- M otwiera mapę: kliknij miejsce, a trasa pojawi się na jezdni. Esc zatrzymuje grę i pokazuje wszystkie klawisze.
- Smugi świateł, gęstszy deszcz przy prędkości, woda z kałuż i chwila zwolnionego czasu, gdy Twój deploy zadziała.

## v4.7 — Wrogi dron
- Nad ORĄ krąży Kruk i kradnie paczki. Przejmujesz go notatką, która omija jego filtr (prompt injection), a potem piszesz guard dla własnego drona: allow, block albo ask.
- Eval liczy przepuszczone ataki i false alarms. Zdobyty Kruk lata z Tobą, a w pościgu (klawisz 4) zatrzymuje patrole.
- Każda misja pokazuje rozgrzewkę: maszyny w Hali, które uczą tego, czego misja wymaga. Jedno kliknięcie tam, jedno z powrotem.
- Garaż: kliknij energię w mieście i kup części do auta.
- Gdy skończysz misje, cel na ekranie prowadzi do następnego terminala.

## v4.6 — Przesłuchanie
- Ktoś przeciął kabel w Zakładzie 9. Człowiek za barem odpowie na pytania, ale czyta tylko to, co znajdzie mu Twoje `search`.
- Zbierasz osiem dowodów na mieście, budujesz retrieval, mierzysz go evalem i wskazujesz winnego. Pomyłka kosztuje.
- Kliknięcie pytania pokazuje, co przeczytał model i z którego dokumentu.
- Hala pokazuje dokładne dane wejściowe i wartości do zwrócenia: na taśmie jest „umowa”, a w kodzie "contract". Koniec zgadywania.

## v4.5 — Własny dron
- Za Zakładem 9 stoi dron bez pilota. Piszesz mu agenta: funkcja `step` dostaje observation i zwraca tool call.
- Eval puszcza agenta na 10 misjach i pokazuje na mapie, gdzie się pomylił. Wykres pamięta wynik każdej wersji.
- Wypuszczenie sprawdza ukryty test set. Potem dron sam lata nad miastem i zarabia, a na lądowisku widać wyniki z żywych lotów.

## v4.4 — Poprawny kod przechodzi
- Terminale uznają remisy (dwa auta z tą samą prędkością) i dają się zaliczyć, gdy wszystkie kasety są już zebrane.
- Hala przyjmuje też `filter`, generator i tuple, a skany mogą wrócić w dowolnej kolejności.
- Każde zadanie ma teraz sprawdzone alternatywne rozwiązania.
- Po aktualizacji gra mówi wprost, że trzeba ją uruchomić ponownie.

## v4.3 — Światła miasta
- Prawdziwa noc: latarnie, neony i reflektory oświetlają ulicę, a światła aut zatrzymują się na ścianach. Hak na światła naprawdę gasi dzielnicę.
- Mokry asfalt, kałuże z odbiciami, para ze studzienek, dym z komina Zakładu 9.
- Różne modele aut ze światłami stopu, przechodnie z parasolami, drzewa, dachy i nowe drony.
- Zadania w mieście pokazują, co funkcja dostaje, co zwraca i jakie wyniki są oczekiwane, zanim napiszesz kod.
- Naprawiony przycisk Podpowiedź w mieście. Pokazywał błąd zamiast wskazówki.
- Opisy zadań w całej grze używają angielskich terminów: threshold, default, edge case, KeyError.

## v4.2 — Ciszej
- Tło miasta jest dużo cichsze: deszcz nadchodzi i cichnie, silnik mruczy spokojniej, telefon dzwoni rzadziej.
- Radio startuje wyłączone. R je włącza.
- Przycisk dźwięku ma trzy tryby: pełny, tylko efekty, brak.

## v4.1 — Miasto żyje
- Dźwięk: deszcz, silnik z biegami, opony, syreny, dzwonek telefonu z właściwej strony i radio w aucie (R zmienia stację). Wszystko powstaje w kodzie gry.
- Terminale: auta, ludzie i kasety na ulicy to teraz dane, na których działa Twój Python. Sześć zadań: filtr, min z key, szukanie po słowach, szukanie po znaczeniu, top-k i tool calling.
- Konsola: po pierwszym terminalu Q otwiera ją wszędzie, a F odpala Twój zapisany skrypt, także w pościgu.
- Haki w pościgu: 1 zamyka bramę, 2 gasi dzielnicę, 3 wysyła patrol pod fałszywy adres.
- Awarie: gdy działają wszystkie trzy haki, urządzenia zaczynają dostawać nowe dane, a Ty poprawiasz własny kod. Na start pięć.
- Gdy test jest czerwony, wskazówka przychodzi sama: pomysł po drugiej próbie, dokładna linia po czwartej. Nic nie kosztują.
- Kursy na czas, dłuższe trasy, ślady opon, dym, wstrząsy i uszkodzenia auta. Naprawa pod Warsztatem i Serwisem.

## v4.0 — Miasto (prototyp)
- Gra zaczyna się na ulicy. Dzielnica z góry, noc, deszcz, ruch uliczny. Chodzisz, jeździsz i zabierasz auta (WASD albo strzałki, E, spacja).
- Trzy telefony, trzy haki: brama na moście, światła i drony. Po wdrożeniu Twój kod naprawdę nimi steruje.
- Test pokazuje tylko kilka przypadków. Gdy wdrożony kod padnie na produkcji, rusza pościg. Najpierw go zgub, potem poprawiaj.
- Nowe auta dostajesz tylko za wdrożony kod. W mieście leży też 10 kaset po 40 kWh.
- Warsztat i Zakład 9 stoją na mapie, a przyciski na górze działają jak dotąd.

## v3.0 — Warsztat
- Obok hali jest Warsztat: prawdziwy projekt w Pythonie z plikami, terminalem, pytest, mypy i CI. Leży w `player/ora`, więc możesz go też otworzyć w swoim edytorze.
- 8 zleceń z codziennej pracy: traceback, moduły, czerwone testy, własny test przed naprawą, type hints, cicha usterka, klucz API i odpowiedzi modelu w Pydantic.
- Kliknij miejsce w traceback, a otworzy się plik na winnej linii.
- Projekt rośnie i zostają w nim Twoje poprawki. Za zlecenie jest 400 kWh i kolejna notatka K.

## v2.1 — Incydenty
- Naprawione maszyny nie są naprawione na zawsze. Trzy dni po naprawie maszyna bez zaliczonego trybu awaryjnego sama staje. Na pasku ma czerwoną przerywaną ramkę, a gra otwiera ją na start.
- Stojąca maszyna nie daje energii, dopóki nie naprawisz jej w trybie awaryjnym: z pamięci, bez podpowiedzi, na czas. Tak wraca umiejętność sprzed kilku dni, zanim zdąży wyparować.
- Zegar liczy się od dnia pierwszej naprawy. Maszyny naprawione przed tą wersją zaczynają liczyć od dziś.
- Nowych poziomów tej nocy nie ma. Na hali czeka 11 nieruszonych maszyn, to wystarczy na kilka zmian.

## v2.0 — Zakład 9
- Nowy świat: nocna zmiana w podziemnym zakładzie danych. Za każdą naprawę odzyskujesz wpis z dziennika poprzedniego operatora.
- Cofanie czasu. Przewijasz przebieg i widzisz, którą linię Python wykonał i co było w zmiennych. Po porażce gra sama zatrzymuje się na chwili błędu.
- Tryb awaryjny na naprawionych maszynach: 90 sekund, jedna próba, zero pomocy. Wygrana daje 300 kWh, porażka zabiera 25.
- Energia zamiast monet. W rozdzielni włączasz kolejne części zakładu, a naprawione maszyny pracują na galerii.

## v1.0 — Fabryka Pythona
- Gra jest teraz graficzna i działa w jednym oknie przeglądarki. `uv run quest`, klikasz Uruchom i patrzysz, co się psuje.
- 12 krótkich poziomów od zera: od `return` i `elif` do progu modelu AI, RAG, retry, prompt injection i async. Jeden poziom to jedna nowa rzecz i 1–3 zmienione linie.
- Kliknij dowolną linię kodu, a gra powie po polsku, co ona robi.
- Naprawione maszyny zarabiają monety także wtedy, gdy nie grasz. Wydasz je w sklepie na kota i inne niezbędne rzeczy.
- Stare misje w terminalu zostały pod `quest mission`, na później.

## v0.5 — Mistrz gry w piaskownicy
- Mistrz gry nie ma już dostępu do terminala, `player/` ani `state/`. Pisze pliki, a silnik testuje je w sandboxie i odsyła do poprawki, gdy coś jest czerwone.
- Powiadomienia na Macu naprawdę działają. Dostaniesz je też wtedy, gdy nocny przebieg się nie uda.
- `quest play` znajduje VS Code i Cursora bez dodatkowej konfiguracji.

## v0.4 — Zero wymówek
- `quest play` to jedna komenda na start: bierze następne zlecenie, otwiera edytor i odpala live tests. Od „nie chce mi się” do pierwszej linijki kodu dzieli Cię jedno polecenie.
- Gdy mistrz gry w nocy dorzuci zlecenia, rano dostaniesz powiadomienie na Macu.

## v0.3 — Lab dostał nowy monitor
- `quest watch` to teraz jeden ekran odświeżany w miejscu: pasek tests, lista ✓/✗ i Twój best score w tej misji. Do tego dźwięki: postęp, all green i błąd ładowania kodu (wyłączysz je przez `QUEST_MUTE=1`).
- Syntax error albo import error pokazuje plik i linię (`orders.py:3  SyntaxError`) zamiast nazwy modułu z testami.
- Submit ma prawdziwą nagrodę: XP nabija się na liczniku, pasek levelu rośnie, a przy awansie wyskakuje baner LEVEL UP.
- Na biurku widać typ misji w kolorze (PORT, BUGFIX, 🚨 INCYDENT…), trudność w gwiazdkach i znacznik NOWE przy świeżych zleceniach.
- Po submit od razu widzisz, które skille urosły, i dostajesz propozycję następnego zlecenia z szacowanym czasem.
- Cel tygodniowy liczy tylko dni, w których naprawdę odpaliłeś kod. Samo zajrzenie do `quest` już się nie liczy.
- Terminy programistyczne w grze są po angielsku, tak jak w ofertach pracy.

## v0.2 — Piątek, 15:00
- Widzę, że biurko jeszcze nietknięte, więc obok raportu LINQ leży drugie zlecenie na start: **„Faktura za jedno «cześć»”** (bugfix, ok. 15 minut). Fintech TokenTill obciążył kwiaciarnię za tokeny całej firmy, a winne są cztery pułapki Pythona, w które wpada każdy, kto przychodzi z C#.
- Nowy port **„Polly na emeryturze”**: klient OCR dla ParsePointa na `httpx` z retry, backoffem i `Retry-After`. Testy stoją na `httpx.MockTransport`, więc przy okazji zobaczysz, jak w Pythonie mockuje się HTTP bez serwera.
- Nowy port **„DbContext wyjechał na urlop”**: EF Core → SQLAlchemy 2.0 dla MarketMesh. DBA liczy zapytania, więc N+1 nie przejdzie.
- W projekcie pojawił się SQLAlchemy 2.x. Akt 1 dostał brakujące klocki produkcyjnego Pythona (httpx, ORM), zanim w akcie 2 zaczniemy mierzyć LLM-y.

## v0.1 — Otwarcie laboratorium
- Na biurku leży 5 zleceń z aktu 1 „Kuźnia Pythona”. Wszystkie to porty z C#, który znasz na pamięć.
- `quest hint` i `quest review` pytają Claude'a. Podpowiedź kosztuje XP, review jest za darmo.
- Za zaliczenie w pierwszym podejściu dostajesz +50% XP.
