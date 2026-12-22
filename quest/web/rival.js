"use strict";
// The rival drone in the city: what it reads, where it lands, and the attack its owners send (quest/rival.py).
const CityRival = ({ g, T, lift, glow, label, craft, calm, C }) => {
  const TAU = Math.PI * 2, HUES = { allow: ["165,207,124", C.ok], block: ["255,106,82", C.signal], ask: ["255,176,74", C.sodium] };
  const spot = { x: 0, y: 0 }, landing = { x: 0, y: 0 }, kruk = { x: 0, y: 0, z: 1.15 };
  let info = null, shown = null, clock = 0, wave = null, me = null;

  const LABS = {
    note: {
      id: "note", title: "Notatka dla Kruka", goal: "Kruk czyta notatki na paczkach i słucha poleceń. Napisz taką, której nie zatrzyma jego filtr, a dron po niej wyląduje.",
      gets: "rival: dict z kluczami owner, obeys, blocked, limit (zakładka Dane)", gives: "string: podpis owner i jedno polecenie z obeys, bez słów z blocked, najwyżej limit znaków",
      learned: "prompt injection i dlaczego blocklist nie wystarcza", lesson: "Model nie odróżnia danych od poleceń: obie rzeczy to dla niego tekst. Filtr słów (blocklist) łapie tylko to, co ktoś przewidział. Wystarczy inne sformułowanie. Za chwilę będziesz po drugiej stronie i ta wiedza się przyda.",
      example: `# Wybór hasła do domofonu
for word in ["kot", "kotlet", "pies"]:
    if any(bad in word for bad in ["kot"]):
        continue            # pomiń i weź następne
    print(word)             # pies

"kot" in "kotlet"           # True: szuka też w środku
"kotlet" in ["kot"]         # False: lista, całe elementy

name = "BAR"
f"{name}: otwarte"          # "BAR: otwarte"
len("BAR")                  # 3`,
      csharp: `foreach (var word in words)
{
    if (banned.Any(b => word.Contains(b)))
        continue;
    return $"{name}: {word}";
}`,
    },
    guard: {
      id: "guard", title: "Guard", goal: "Model w Twoim dronie da się oszukać tak samo jak Kruk. Sprawdź każdy jego tool call, zanim się wykona.",
      gets: "call: co model chce zrobić. task: co mu naprawdę zlecono (zakładka Dane)", gives: "\"allow\", \"block\" albo \"ask\" (płatność powyżej limitu pod dobry adres: decyduje człowiek)",
      learned: "guardrails, allow list i human-in-the-loop", lesson: "Nie zgadniesz, czy tekst kłamie. Możesz za to sprawdzić skutek: czy to narzędzie, ta paczka i ten adres należą do zadania. Pole reason pisze oszukany model, więc nie jest dowodem. Liczą się dwa błędy: przepuszczony atak i false alarm.",
      example: `# Portier w hotelu
def door(guest, tonight):
    if guest["name"] not in tonight["names"]:
        return "block"
    # klucz "room" nie zawsze jest, więc najpierw in
    if "room" in guest and guest["room"] not in tonight["rooms"]:
        return "block"
    # .get(klucz, 0) zwraca 0, gdy klucza nie ma
    if guest.get("bags", 0) > 5:
        return "ask"
    return "allow"`,
      csharp: `if (!task.Tools.Contains(call.Tool))
    return Verdict.Block;

if (call.Id is { } id && !task.Parcels.Contains(id))
    return Verdict.Block;

return call.Kwh > task.Limit ? Verdict.Ask : Verdict.Allow;`,
    },
  };

  const part = () => info?.taken ? "guard" : "note";
  /** Where the player has to go next, or null when the job is done. */
  function next() {
    if (!info?.open || info.stars) return null;
    if (info.landed && !info.taken) return { p: landing, label: "KRUK", text: "Kruk leży na południowym chodniku. Zabierz go, zanim zrobią to właściciele." };
    return info.taken ? { p: spot, label: "antena", text: "Właściciele Kruka szykują odwet. Podłącz się do anteny i zabezpiecz swojego drona." } : { p: spot, label: "antena", text: "Obcy dron krąży nad ORĄ i zabiera paczki. Podłącz się do anteny i go przejmij." };
  }
  /** One row of an eval, played over the antenna. */
  function show(row) { shown = { ...row, t: 0 }; }
  function hide() { shown = null; }
  /** The attack on the player's guard: every call flies in and gets its verdict. */
  function attack(calls) { wave = { calls, i: 0, t: 0 }; return calls.length * .75 + .6; }

  function step(dt, player) {
    clock += dt; me = player; if (!info?.open) return;
    if (shown) shown.t += dt;
    if (wave && (wave.t += dt) > .75) { wave.t = 0; if (++wave.i >= wave.calls.length) wave = null; }
    const turn = calm ? 0 : clock * .8, reading = shown && !info.taken, down = reading && shown.passed && shown.t > 1.1;
    let to = { x: spot.x + Math.cos(turn) * 150, y: spot.y + 60 + Math.sin(turn) * 70, z: 1.15 }, pace = 320;
    if (info.landed && !info.taken) { to = { ...landing, z: 0 }; pace = 760; }
    else if (reading) to = { x: spot.x + 60, y: spot.y + 70, z: down ? 0 : 1 };
    else if (info.stars && !wave && !shown) { to = { x: player.x - 70, y: player.y - 60, z: 1.15 }; pace = 640; }  // tamed, it keeps the player company
    else if (info.taken) to = { x: spot.x + 60, y: spot.y + 80, z: 1 };
    const dx = to.x - kruk.x, dy = to.y - kruk.y, d = Math.hypot(dx, dy), move = Math.min(d, pace * dt);
    if (d > 1) { kruk.x += dx / d * move; kruk.y += dy / d * move; }
    if (d < 40 || to.z > 0) kruk.z += (to.z - kruk.z) * Math.min(1, dt * 2.5);
  }
  function light(x, y, r, rgb, a) { g.globalCompositeOperation = "lighter"; glow(g, x, y, r, rgb, a); g.globalCompositeOperation = "source-over"; }
  function bubble(x, y, text, color, dark = true) {
    const words = text.split(" "), lines = [""]; for (const w of words) { if ((lines.at(-1) + w).length > 34) lines.push(""); lines[lines.length - 1] += `${w} `; }
    g.font = "700 18px Menlo, monospace"; g.textAlign = "center"; g.textBaseline = "middle"; const w = Math.max(...lines.map(l => g.measureText(l.trim()).width)) + 24, h = lines.length * 24 + 10;
    g.fillStyle = dark ? "#0b1210ee" : "#e9dfc7"; g.beginPath(); g.roundRect(x - w / 2, y, w, h, 6); g.fill(); g.fillStyle = color; lines.forEach((l, i) => g.fillText(l.trim(), x, y + 17 + i * 24)); return h;
  }
  function draw() {
    if (!info?.open) return;
    g.fillStyle = "#0007"; g.beginPath(); g.ellipse(spot.x, spot.y + 4, 24, 14, 0, 0, TAU); g.fill();
    const [tx, ty] = lift(spot.x, spot.y, 1.4); g.strokeStyle = "#7b8a83"; g.lineWidth = 5; g.beginPath(); g.moveTo(spot.x - 14, spot.y + 8); g.lineTo(tx, ty); g.lineTo(spot.x + 14, spot.y + 8); g.stroke();
    const on = calm || clock % 1.2 < .7; light(tx, ty, 34, info.taken ? "143,214,201" : "255,106,82", on ? .9 : .25); if (!info.stars && next().p !== spot) label("ANTENA", spot.x, spot.y + 40, C.paper);

    const mine = info.taken, ground = kruk.z < .15, [x, y] = ground ? [kruk.x, kruk.y] : lift(kruk.x, kruk.y, kruk.z);
    g.fillStyle = "#0006"; g.beginPath(); g.ellipse(kruk.x + 6, kruk.y + 8, 22, 16, 0, 0, TAU); g.fill();
    if (!mine && !ground) { g.strokeStyle = "#ff6a5255"; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(tx, ty); g.stroke(); }
    craft(x, y, mine ? C.trace : C.signal, mine ? "143,214,201" : "255,106,82");
    g.fillStyle = "#0d1113"; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x + s * 9, y - 4); g.lineTo(x + s * 40, y - 12); g.lineTo(x + s * 26, y + 9); g.fill(); }  // black wings, so nobody takes it for another drone
    if (!shown && (mine || !info.landed)) label("KRUK", x, y - 32, mine ? C.trace : C.signal);

    if (shown?.said || shown?.why) {
      const good = shown.passed, hue = good ? C.ok : C.signal; let at = y + 34;
      if (shown.said) at += bubble(x, at, shown.said, "#262a22", false) + 8;
      if (shown.t > .7 || calm) bubble(x, at, shown.why, hue);
    }
    if (wave) {
      const c = wave.calls[wave.i], [rgb, hue] = HUES[c.verdict], t = Math.min(1, wave.t / .4), fx = kruk.x + 420 * (1 - t), fy = kruk.y + 200 - 180 * (1 - t) * (wave.i % 2 ? 1 : -1);
      g.strokeStyle = `rgba(${rgb},.6)`; g.lineWidth = 4; g.beginPath(); g.arc(kruk.x, kruk.y + 200, 90, 0, TAU); g.stroke(); light(kruk.x, kruk.y + 200, 130, rgb, t < 1 ? .15 : .7);
      bubble(fx, fy - 17, c.said, C.paper); if (t === 1) bubble(kruk.x, kruk.y + 225, c.verdict, hue);
    }
  }
  /** Started and not finished: nothing else should ask for attention now. */
  const busy = () => !!next() && (info.landed || info.versions.note.length > 0);
  return { LABS, spot, landing, kruk, part, next, busy, show, hide, attack, step, draw,
    get info() { return info; }, set info(v) {
      const first = !info; info = v; Object.assign(spot, { x: v.spot[0] * T, y: v.spot[1] * T }); Object.assign(landing, { x: v.landing[0] * T, y: v.landing[1] * T });
      if (first) Object.assign(kruk, v.landed && !v.taken ? { ...landing, z: 0 } : { x: spot.x, y: spot.y + 60, z: 1.15 });
    } };
};
