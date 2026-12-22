"use strict";
// Click a line of code, get it in plain Polish. First match wins, so specific patterns come first.
const EXPLAIN = [
  [/^\s*#/, "To komentarz. Python go pomija, jest tylko dla ludzi."],
  [/asyncio\.gather/, "Uruchamia wszystkie zadania naraz i czeka, aż skończy się ostatnie. To odpowiednik Task.WhenAll."],
  [/^\s*from (\S+) import (.+)/, m => `Bierze ${m[2]} z ${m[1].includes(".") ? `pliku ${m[1].replaceAll(".", "/")}.py` : `modułu ${m[1]}`}. Python wykonuje przy tym cały ten plik.`],
  [/^\s*if __name__ == /, "Prawda tylko wtedy, gdy ten plik uruchamiasz bezpośrednio. Przy imporcie to, co niżej, nie rusza."],
  [/^\s*import\s+(\w+)/, m => `Wczytuje moduł ${m[1]}, tak jak using w C#.`],
  [/^\s*async def (\w+)\((.*)\)/, m => `Tworzy funkcję ${m[1]}, która umie czekać bez blokowania. Wpada do niej: ${m[2] || "nic"}.`],
  [/^\s*def (\w+)\((.*)\)/, m => `Tworzy funkcję ${m[1]}. Wpada do niej: ${m[2] || "nic"}. Wszystko z wcięciem poniżej należy do niej.`],
  [/for attempt in range\((\d+)\)/, m => `Powtarza to, co wcięte poniżej, najwyżej tyle razy: ${m[1]}.`],
  [/\[(.+) for (\w+) in (\w+) if (.+)\]/, m => `Tworzy nową listę: bierze ${m[2]} z ${m[3]}, ale tylko gdy ${m[4]}.`],
  [/\[(.+) for (\w+) in (\w+)\s*\]/, m => `Tworzy nową listę: bierze po kolei każdy ${m[2]} z ${m[3]}. Bez warunku, więc zostaje wszystko.`],
  [/^\s*for (\w+) in (\w+)/, m => `Bierze z ${m[2]} po jednym elemencie, nazywa go ${m[1]} i powtarza to, co wcięte poniżej.`],
  [/^\s*(if|elif) not (\w+):/, m => `Sprawdza, czy ${m[2]} jest puste, zerem albo None. Jeśli tak, robi to, co wcięte poniżej.`],
  [/^\s*(if|elif) (\w+) is None:/, m => `Sprawdza, czy ${m[2]} to None, czyli nic. None porównuje się przez is.`],
  [/^\s*@dataclass/, "Dopisuje klasie poniżej konstruktor, porównywanie i czytelny wydruk. Działa podobnie jak record w C#."],
  [/^\s*class (\w+)\((\w+)\):/, m => `Tworzy klasę ${m[1]}, która dziedziczy po ${m[2]}.`],
  [/^\s*class (\w+)/, m => `Tworzy klasę ${m[1]}. Pola i metody są wcięte poniżej.`],
  [/^\s*(\w+): (\w+) = (.+)/, m => `Pole ${m[1]} typu ${m[2]} z ustawieniem: ${m[3]}.`],
  [/^\s*(\w+): (\w+)$/, m => `Pole ${m[1]} typu ${m[2]}.`],
  [/^\s*assert (.+) == (.+)/, m => `Test: ${m[1]} ma dać ${m[2]}. Jeśli da coś innego, pytest to pokaże.`],
  [/^\s*with open\((\w+)\) as (\w+)/, m => `Otwiera plik ${m[1]} jako ${m[2]} i sam go zamyka na końcu, jak using w C#.`],
  [/os\.environ\[(.+)\]/, m => `Czyta zmienną środowiskową ${m[1]}. Gdy jej nie ma, program staje z KeyError.`],
  [/^\s*(\w+) \+= (.+)/, m => `Dodaje ${m[2]} do ${m[1]}.`],
  [/^\s*(if|elif) (\w+) in (\S+):/, m => `Sprawdza, czy ${m[2]} jest w ${m[3]}. Jeśli tak, robi to, co wcięte poniżej.`],
  [/^\s*(if|elif) (\w+) == (.+):/, m => `${m[1] === "elif" ? "Jeśli nie, to sprawdza" : "Sprawdza"}, czy ${m[2]} to dokładnie ${m[3]}. Dwa znaki = porównują, jeden przypisuje.`],
  [/^\s*(if|elif) (.+):/, m => `Sprawdza warunek: ${m[2]}. Jeśli jest prawdziwy, robi to, co wcięte poniżej.`],
  [/^\s*else:/, "Łapie wszystko, co nie pasowało wyżej."],
  [/^\s*try:/, "Próbuje wykonać to, co wcięte poniżej. Gdy coś wybuchnie, przechodzi do except."],
  [/^\s*except (\w+)/, m => `Tu trafia program, gdy w try zdarzy się ${m[1]}. Dzięki temu maszyna nie wybucha.`],
  [/sorted\((\w+).*reverse=True/, m => `Układa ${m[1]} od największego do najmniejszego.`],
  [/sorted\((\w+)/, m => `Układa ${m[1]} od najmniejszego do największego.`],
  [/return (\w+)\[:(\d+)\]/, m => `Oddaje tylko początek listy ${m[1]}, tyle elementów: ${m[2]}.`],
  [/return (\w+)\.get\((\w+), (.+)\)/, m => `Szuka ${m[2]} w słowniku ${m[1]}. Gdy go nie ma, oddaje ${m[3]}.`],
  [/return ([A-Za-z_]\w*)\[(\w+)\]/, m => `Oddaje to, co w słowniku ${m[1]} stoi pod kluczem ${m[2]}. Gdy klucza nie ma, wybucha.`],
  [/return f["']/, "Oddaje tekst, w którym {klamry} są zamienione na wartości zmiennych."],
  [/return (\w+) > (.+)/, m => `Oddaje True, gdy ${m[1]} jest większe niż ${m[2]}, a w innym przypadku False.`],
  [/^\s*return await (.+)/, m => `Czeka na wynik ${m[1]} i go oddaje.`],
  [/^\s*return (.+)/, m => `Kończy funkcję i oddaje: ${m[1]}.`],
  [/^\s*(\w+) = await (.+)/, m => `Czeka, aż skończy się ${m[2]}, i zapisuje wynik jako ${m[1]}.`],
  [/^\s*(\w+)\.append\((.+)\)/, m => `Dokłada ${m[2]} na koniec listy ${m[1]}.`],
  [/^\s*print\(/, "Wypisuje tekst. Przydaje się, żeby podejrzeć, co się dzieje."],
  [/^\s*(\w+) = \{(.+)\}/, m => `Tworzy słownik ${m[1]}: po lewej od dwukropka jest klucz, po prawej wartość.`],
  [/^\s*(\w+) = \[\]/, m => `Tworzy pustą listę ${m[1]}.`],
  [/^\s*(\w+) = \[(.+)\]/, m => `Tworzy listę ${m[1]}.`],
  [/^\s*(\w+) = \1 \+ (\w+)/, m => `Dodaje ${m[2]} do ${m[1]} i zapisuje nowy wynik.`],
  [/^\s*(\w+) = (.+)/, m => `Zapamiętuje ${m[2]} pod nazwą ${m[1]}. Typu nie trzeba podawać.`],
];
function explainLine(line) {
  for (const [pattern, text] of EXPLAIN) {
    const m = line.match(pattern);
    if (m) return typeof text === "function" ? text(m) : text;
  }
  return "";
}
