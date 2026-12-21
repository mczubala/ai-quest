# 🧪 Dziennik laboratorium AI

Gra, w której uczysz się Pythona i AI engineeringu na prawdziwym kodzie. Każde zlecenie to moduł, który zostaje w `player/` i składa się na Twoje portfolio.

## Start

```bash
cd ai-quest
uv run quest                 # status, patch notes, zlecenia na biurku
uv run quest take 01-linq-orders
```

Otwórz `player/01-linq-orders/orders.py` w edytorze, a w drugim terminalu odpal:

```bash
uv run quest watch           # testy lecą przy każdym zapisie pliku
```

Gdy wszystko jest zielone:

```bash
uv run quest submit          # testy jawne + ukryte → XP, łup, odblokowania
uv run quest review          # senior review od Claude'a: pythoniczność i nawyki z C#
uv run quest rate fire "co ci się podobało / co nudziło"
```

Wskazówka: dodaj alias `alias quest="uv run --project ~/ścieżka/ai-quest quest"`.

## Komendy

| komenda | co robi |
|---|---|
| `quest` | ekran główny: poziom, gotowość na oferty AI, tydzień, zlecenia |
| `quest take <id>` | bierze zlecenie i kopiuje kod startowy do `player/<id>/` |
| `quest watch` / `quest test` | testy jawne przy każdym zapisie albo jednorazowo |
| `quest submit` | testy jawne + ukryte. Za pierwsze podejście +50% XP |
| `quest hint` | podpowiedź od Claude'a w 3 poziomach. Każda kosztuje 20% XP misji |
| `quest review [id]` | code review ostatniego albo wskazanego zlecenia |
| `quest rate fire\|meh\|boring "..."` | ocena dla mistrza gry |
| `quest wish "..."` | życzenie do `gm/BACKLOG.md` |
| `quest skills` | drzewo umiejętności z wagami z ofert pracy |
| `quest selfcheck` | brama jakości: kod startowy musi oblać testy, a rozwiązanie wzorcowe musi je przejść |

## Jak to jest zbudowane

```
quest/          silnik gry (deterministyczny: XP, stan, testy, odblokowania)
content/<akt>/<misja>/
    mission.toml   metadane: typ, XP, umiejętności, wymagania
    README.md      treść zlecenia z kodem C# i ściągą C# → Python
    starter/       kod startowy kopiowany do player/
    tests/         testy jawne
    hidden_tests/  przypadki brzegowe sprawdzane przy submit
    solution/      rozwiązanie wzorcowe (zaglądaj dopiero po zaliczeniu)
gm/
    skill_map.toml umiejętności z analizy ofert + wagi → licznik „gotowość na oferty AI”
    BACKLOG.md     co zmienić w grze
    CHANGELOG.md   patch notes pokazywane na ekranie głównym
state/          save.json, telemetry.jsonl, feedback.jsonl (dane dla mistrza gry)
player/         Twój kod
```

## Mistrz gry

Co noc (`quest gm install`, domyślnie o 3:00 przez launchd) albo ręcznie (`quest gm run`):

1. Skrypt liczy raport z Twojej gry (`gm/REPORT.md`, lokalny, poza repo): czasy, podejścia, podpowiedzi, oceny i luki w umiejętnościach.
2. W osobnym git worktree `claude -p` z instrukcją [`gm/GM_PROMPT.md`](gm/GM_PROMPT.md) dokłada misje, wykonuje życzenia z `gm/BACKLOG.md` i pisze patch notes.
3. Bramka jakości: tylko dozwolone ścieżki, nowy wpis w `gm/CHANGELOG.md`, zielone `quest selfcheck` i `pytest tests`.
4. Gdy wszystko przejdzie, zmiany są commitowane i scalane do `main`. Gdy nie, gałąź zostaje jako `gm-rejected/...`, a powód trafia do raportu na następną noc.

Mistrz gry nie dotyka `player/` ani `state/`, nie ma dostępu do internetu i nie commituje sam.

| komenda | co robi |
|---|---|
| `quest gm run` | jeden przebieg teraz |
| `quest gm report` | podgląd raportu, który dostaje mistrz gry |
| `quest gm install [--hour 3]` / `quest gm uninstall` | włącza albo wyłącza nocny harmonogram |
