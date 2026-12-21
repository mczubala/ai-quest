"use strict";
const $ = id => document.getElementById(id);
const TOKEN = document.querySelector("meta[name=quest-token]").content;

async function api(action, body = {}) {
  let res;
  try { res = await fetch(`/api/${action}`, { method: "POST", headers: { "X-Quest-Token": TOKEN, "Content-Type": "application/json" }, body: JSON.stringify(body) }); }
  catch { throw new Error("Gra jest zamknięta. Uruchom ją jeszcze raz w terminalu: uv run quest"); }
  if (res.status === 403) { location.reload(); throw new Error("Odświeżam stronę..."); }
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

const Sound = {
  on: localStorage.sound !== "off", ctx: null,
  play(name) {
    if (!this.on) return;
    this.ctx ??= new AudioContext();
    const tunes = { coin: [[880, 0], [1320, .07]], wrong: [[180, 0], [140, .1]], boom: [[90, 0], [60, .08], [45, .18]], win: [[523, 0], [659, .11], [784, .22], [1047, .33]], buy: [[660, 0], [990, .09]] };
    for (const [hz, at] of tunes[name]) {
      const osc = this.ctx.createOscillator(), vol = this.ctx.createGain(), t = this.ctx.currentTime + at;
      osc.type = name === "boom" || name === "wrong" ? "sawtooth" : "triangle"; osc.frequency.value = hz;
      vol.gain.setValueAtTime(.09, t); vol.gain.exponentialRampToValueAtTime(.001, t + .22);
      osc.connect(vol).connect(this.ctx.destination); osc.start(t); osc.stop(t + .24);
    }
  },
};

let world, level, busy = false, errorLine = null, hints = 0, fails = 0;
const esc = s => s.replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);

// ---------- editor ----------
const TOKENS = /(#.*)|([fF]?"[^"\n]*"?|[fF]?'[^'\n]*'?)|\b(def|return|if|elif|else|for|in|not|and|or|import|from|try|except|async|await|while|True|False|None|break|continue|pass|lambda)\b|\b(\d+(?:\.\d+)?)\b|(\w+)(?=\()/g;
function color(code) {
  let out = "", at = 0;
  for (const m of code.matchAll(TOKENS)) { out += esc(code.slice(at, m.index)) + `<span class="${"csknf"[[1, 2, 3, 4, 5].findIndex(i => m[i] !== undefined)]}">${esc(m[0])}</span>`; at = m.index + m[0].length; }
  return out + esc(code.slice(at));
}
const code = $("code");
function paint() {
  $("paint").innerHTML = code.value.split("\n").map((line, i) => i + 1 === errorLine ? `<span class="err">${color(line) || " "}</span>` : color(line)).join("\n") + "\n";
  $("paint").scrollTop = code.scrollTop; $("paint").scrollLeft = code.scrollLeft;
}
function explain() {
  const line = code.value.slice(0, code.selectionStart).split("\n").length - 1, text = code.value.split("\n")[line];
  const meaning = explainLine(text);
  $("explain").innerHTML = meaning ? `<code>${esc(text.trim())}</code><br>${esc(meaning)}` : "Kliknij linię kodu, a powiem, co robi.";
}
function insert(text) { document.execCommand("insertText", false, text); }  // keeps undo working
code.addEventListener("input", () => { errorLine = null; paint(); explain(); });
code.addEventListener("scroll", paint);
document.addEventListener("selectionchange", () => { if (document.activeElement === code) explain(); });
code.addEventListener("keydown", e => {
  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); run(); }
  else if (e.key === "Tab" && !e.shiftKey) { e.preventDefault(); insert("    "); }
  else if (e.key === "Enter") { e.preventDefault(); const line = code.value.slice(0, code.selectionStart).split("\n").pop(); insert("\n" + line.match(/^ */)[0] + (line.trimEnd().endsWith(":") ? "    " : "")); }
  else if (e.key === "Backspace" && code.selectionStart === code.selectionEnd) { const before = code.value.slice(0, code.selectionStart).split("\n").pop(); if (before && !before.trim() && before.length % 4 === 0) { e.preventDefault(); code.setSelectionRange(code.selectionStart - 4, code.selectionStart); insert(""); if (code.selectionStart !== code.selectionEnd) document.execCommand("delete"); } }
});

// ---------- screen ----------
function say(text, mood = "") { $("say").textContent = text; $("say").className = `say ${mood}`; }
function starsText(n) { return "★".repeat(n) + "☆".repeat(3 - n); }
function drawTop() {
  $("coins").textContent = world.coins; $("rate").textContent = world.per_hour ? `+${world.per_hour}/h` : "";
  $("line").replaceChildren(...world.levels.map((lv, i) => {
    const b = document.createElement("button");
    b.innerHTML = lv.open ? `${i + 1}<small>${lv.stars ? starsText(lv.stars) : "nowa"}</small>` : `${i + 1}`;
    b.title = lv.open ? lv.title : "Napraw najpierw poprzednią maszynę"; b.disabled = !lv.open; b.className = level && lv.id === level.id ? "now" : "";
    b.onclick = () => { if (!busy) open(lv.id); };
    return b;
  }));
  Factory.decorate(world.shop.filter(s => s.owned).map(s => s.id));
}
function tab(name) {
  document.querySelectorAll("[data-tab]").forEach(b => b.classList.toggle("on", b.dataset.tab === name));
  $("example").textContent = level[name].trim();
}
document.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => tab(b.dataset.tab));

async function open(id) {
  level = world.levels.find(l => l.id === id);
  errorLine = null; hints = fails = 0;
  $("title").textContent = level.title; $("goal").textContent = level.goal;
  $("learned").textContent = `Nowość: ${level.learned}`; $("lesson").textContent = level.lesson;
  tab("example"); code.value = level.code; paint(); explain();
  $("hint").textContent = "Podpowiedź"; $("printed").hidden = true;
  drawTop(); Factory.show(level.bins, []);
  $("run").classList.toggle("call", !level.runs);
  say(level.stars === 3 ? "Ta maszyna działa idealnie. Możesz tu swobodnie eksperymentować." : level.stars ? "Ta maszyna już działa. Możesz ją poprawić i zdobyć brakujące gwiazdki." : "Kliknij Uruchom i zobacz, co się psuje.");
  const { events } = await api("preview", { level: id });
  if (level.id === id && !busy) Factory.show(level.bins, events);
}

function verdict(report) {
  if (report.message) return report.message;
  const wrong = report.events.find(e => !e.ok);
  if (!wrong) return "Prawie. Spróbuj jeszcze raz.";
  const should = level.bins[wrong.expected];
  if (wrong.bin === null) return `„${wrong.label}” spadł na podłogę.${wrong.note ? ` ${wrong.note}.` : ""}`;
  return `„${wrong.label}” trafia do: ${level.bins[wrong.bin]}, a powinien do: ${should}.`;
}

async function run() {
  if (busy) { Factory.faster(); return; }
  busy = true; errorLine = null; paint();
  $("run").classList.remove("call"); $("run").textContent = "▶▶ Szybciej"; say("Maszyna pracuje...");
  try {
    const report = await api("run", { level: level.id, code: code.value });
    level.code = code.value; level.runs++;
    $("printed").hidden = !report.printed; $("printed").textContent = report.printed;
    if (report.error) {
      Factory.explode(); errorLine = report.error.line; paint(); fails++;
      say(`${report.error.line ? `Linia ${report.error.line}. ` : ""}${report.error.text}`, "bad");
    } else {
      await Factory.play(level.bins, report.events);
      const meter = report.meter.label ? ` ${report.meter.label}: ${report.meter.value}, cel: ${report.meter.target}.` : "";
      if (report.passed) { say(`Działa!${meter} ${report.message}`, "good"); await win(report); }
      else { fails++; const guided = fails > 1 || level.id === world.levels[0].id; say(`${verdict(report)}${meter} ${guided ? level.fail_tip : "Przykład po prawej pokazuje, jak to naprawić."}`, "bad"); }
    }
  } catch (err) { say(err.message, "bad"); }
  busy = false; $("run").textContent = "▶ Uruchom";
}

async function win(report) {
  const id = level.id;
  world = await api("state"); level = world.levels.find(l => l.id === id); drawTop();
  if (!report.first_win && !report.coins) return;
  Sound.play("win");
  const got = report.stars.filter(Boolean).length, i = world.levels.findIndex(l => l.id === id), next = world.levels[i + 1];
  $("stars").innerHTML = "★".repeat(got) + `<i>${"★".repeat(3 - got)}</i>`;
  $("stars").setAttribute("aria-label", `${got} z 3 gwiazdek`);
  $("win-title").textContent = next ? "Maszyna naprawiona!" : "Cała fabryka działa!";
  $("win-skill").textContent = `Już umiesz: ${level.learned}`;
  $("win-coins").textContent = `+${report.coins} monet. Fabryka zarabia teraz ${world.per_hour} na godzinę, także gdy śpisz.${next ? "" : " Nowe maszyny dostawia w nocy mistrz gry."}`;
  const why = [[1, "Bez podglądania rozwiązania"], [2, `Krótki kod, najwyżej linii: ${level.par}`]].filter(([n]) => !report.stars[n]);
  $("win-why").replaceChildren(...why.map(([, t]) => Object.assign(document.createElement("li"), { textContent: `Brakująca gwiazdka: ${t}` })));
  document.querySelectorAll("[data-rate]").forEach(b => { b.classList.remove("on"); b.onclick = () => { api("rate", { level: id, rating: b.dataset.rate }); document.querySelectorAll("[data-rate]").forEach(x => { x.disabled = true; }); b.classList.add("on"); }; b.disabled = false; });
  $("next").hidden = !next; $("next").onclick = () => { $("win").close(); open(next.id); };
  $("win").showModal(); if (next) $("next").focus();
}

$("run").onclick = run;
$("stay").onclick = () => $("win").close();
$("reset").onclick = () => { if (busy) return; code.focus(); code.select(); insert(level.starter.trimEnd()); };
$("hint").onclick = async () => {
  hints++;
  if (hints === 1) { say(level.fail_tip); $("hint").textContent = "Jeszcze jedna"; }
  else if (hints === 2) { say(level.hint); $("hint").textContent = level.stars ? "Pokaż rozwiązanie" : "Rozwiązanie za 1 ★"; }
  else { const { solution } = await api("peek", { level: level.id }); $("printed").hidden = false; $("printed").textContent = solution; say("Rozwiązanie jest pod przyciskami. Przepisz je ręcznie, wtedy lepiej wejdzie do głowy."); }
};
$("sound").onclick = () => { Sound.on = !Sound.on; localStorage.sound = Sound.on ? "on" : "off"; $("sound").classList.toggle("off", !Sound.on); Sound.play("coin"); };
$("sound").classList.toggle("off", !Sound.on);

function drawShop() {
  $("goods").replaceChildren(...world.shop.map(s => {
    const b = document.createElement("button");
    b.innerHTML = `<span>${s.name}</span><span>${s.owned ? "masz" : s.price}</span>`; b.disabled = s.owned || world.coins < s.price;
    b.onclick = async () => { try { await api("buy", { item: s.id }); Sound.play("buy"); } catch (err) { say(err.message, "bad"); } world = await api("state"); drawTop(); drawShop(); };
    return b;
  }));
}
$("shop-open").onclick = () => { drawShop(); $("shop").showModal(); };
$("shop-close").onclick = () => $("shop").close();

(async () => {
  try {
    world = await api("state");
    const todo = world.levels.find(l => l.open && !l.stars) || world.levels.at(-1);
    await open(todo.id);
    if (world.earned > 0) say(`Gdy Cię nie było, maszyny zarobiły ${world.earned} monet. ${level.stars ? "" : "Kliknij Uruchom i zobacz, co się psuje."}`, "good");
  } catch (err) { say(err.message, "bad"); }
})();
