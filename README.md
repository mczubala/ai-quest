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

## Mistrz gry (faza 1, jeszcze niepodłączony)

Nocne zadanie (`claude -p`) czyta `state/telemetry.jsonl`, `state/feedback.jsonl`, `gm/BACKLOG.md` i `gm/skill_map.toml`, a potem dokłada nowe misje w `content/`. Zmiany są przyjmowane tylko wtedy, gdy `quest selfcheck` przechodzi, a każda trafia do `gm/CHANGELOG.md`. Mistrz gry nie dotyka `player/` ani `state/save.json`.
