"use strict";
let world, level, busy = false, errorLine = null, hints = 0, fails = 0, execLine = null, replay = false, hard = null;
// ---------- editor ----------
const code = $("code");
function paint() {
  const cls = i => i === errorLine ? " err" : i === execLine ? " exec" : "";
  $("paint").innerHTML = code.value.split("\n").map((line, i) => `<span class="ln${cls(i + 1)}">${color(line) || " "}</span>`).join("");
  $("paint").scrollTop = code.scrollTop;
}
function describe(line, step) {
  const meaning = explainLine(line), box = $("explain");
  box.replaceChildren();
  const p = document.createElement(meaning ? "p" : "span");
  p.textContent = meaning || (hard ? "Tryb awaryjny. Liczysz tylko na siebie." : "Kliknij linię kodu, a powiem, co robi.");
  box.append(p);
  if (!step) return;
  const rows = Object.entries(step.vars).reverse().slice(0, 3).map(([k, v]) => [k, v]);
  if (step.returned !== undefined) rows.unshift(["wypada", step.returned]);
  if (step.error) rows.unshift(["błąd", step.error]);
  const dl = document.createElement("dl");
  for (const [k, v] of rows) { const dt = document.createElement("dt"), dd = document.createElement("dd"); dt.textContent = k; dd.textContent = dd.title = v; if (k === "błąd") dd.className = "bad"; dl.append(dt, dd); }
  box.append(dl);
}
function explain() {
  if (replay || hard) return;
  describe(code.value.split("\n")[code.value.slice(0, code.selectionStart).split("\n").length - 1]);
}

// ---------- time machine ----------
let shown = null;
function tick() {
  const step = replay && !hard ? Factory.step : undefined;
  $("time").value = Factory.end ? Factory.time / Factory.end * 1000 : 0;
  $("toggle").textContent = Factory.moving ? "Zatrzymaj" : "Odtwórz";
  if (step === shown) return;
  shown = step; execLine = step ? step.line : null; paint();
  if (step) describe(code.value.split("\n")[step.line - 1] || "", step); else if (!busy) { const was = replay; replay = false; explain(); replay = was; }
}
Factory.ontick(tick);
function tape(on) { for (const id of ["back", "toggle", "forward", "time"]) $(id).disabled = !on; }
function eject() { replay = false; shown = null; execLine = null; tape(false); $("marks").replaceChildren(); $("time").value = 0; $("toggle").textContent = "Odtwórz"; }
$("time").oninput = () => Factory.seek($("time").value / 1000 * Factory.end);
$("time").onkeydown = e => { const dir = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (dir) { e.preventDefault(); Factory.move(dir); } };
$("back").onclick = () => Factory.move(-1); $("forward").onclick = () => Factory.move(1); $("toggle").onclick = () => Factory.toggle();

code.addEventListener("input", () => { errorLine = null; if (replay && !busy) { eject(); Factory.show(level.bins, waiting); } paint(); explain(); });
code.addEventListener("scroll", paint);
document.addEventListener("selectionchange", () => { if (document.activeElement === code && !busy) explain(); });
editorKeys(code, () => run(), () => hard ? null : `${level.gets} ${waiting.map(e => e.value).join(" ")} ${level.example}`);

// ---------- screen ----------
function say(text, mood = "") { $("say").textContent = text; $("say").className = `say ${mood}`; }
const pips = n => "■".repeat(n) + "□".repeat(3 - n);
let shownCoins = null;
function countTo(target) {
  const from = shownCoins ?? target, began = performance.now(); shownCoins = target;
  $("shop-open").classList.toggle("hit", target > from);
  const step = () => { const p = Math.min(1, (performance.now() - began) / 900); $("coins").textContent = Math.round(from + (target - from) * p); if (p < 1 && shownCoins === target) setTimeout(step, 30); else $("shop-open").classList.remove("hit"); };
  step();
}
function drawTop() {
  countTo(world.coins); $("rate").textContent = world.per_hour ? `+${world.per_hour}/h` : "";
  if (!$("hall").hidden) $("line").replaceChildren(...world.levels.map((lv, i) => {
    const b = document.createElement("button");
    b.innerHTML = `${i + 1}<small>${lv.stars ? pips(lv.stars) : ""}</small>`;
    b.title = !lv.open ? "Napraw najpierw poprzednią maszynę" : lv.incident ? `${lv.title} (incydent: stoi, aż naprawisz ją w trybie awaryjnym)` : lv.hard ? `${lv.title} (tryb awaryjny zaliczony)` : lv.title;
    b.disabled = !lv.open; b.className = (level && lv.id === level.id ? "now" : "") + (lv.hard ? " hard" : "") + (lv.incident ? " incident" : "");
    b.onclick = () => { if (!busy) open(lv.id); };
    return b;
  }));
  Factory.decorate(world.shop.filter(s => s.owned).map(s => s.id), world.levels.map(l => l.stars), world.levels.findIndex(l => level && l.id === level.id));
}
let waiting = [];
/** What the function receives, exactly as Python sees it, next to the label on the belt. */
function arrivals() {
  const rows = [...new Map(waiting.map(e => [e.value, e.label]))], wide = Math.max(0, ...rows.map(([v]) => v.length));
  return rows.length ? rows.map(([v, name]) => `${v.padEnd(wide)}   # ${name}`).join("\n") : "Wczytuję...";
}
function tab(name) {
  document.querySelectorAll("[data-tab]").forEach(b => { b.classList.toggle("on", b.dataset.tab === name); b.hidden = b.dataset.tab === "log" && !level.log; });
  $("example").textContent = name === "data" ? arrivals() : name === "log" ? `${level.log}\nK.` : level[name].trim(); $("example").classList.toggle("diary", name === "log");
}
document.querySelectorAll("[data-tab]").forEach(b => { b.onclick = () => tab(b.dataset.tab); });

async function open(id) {
  endHard(); eject(); $("win").close();
  level = world.levels.find(l => l.id === id);
  errorLine = null; hints = fails = 0; waiting = [];
  $("title").textContent = level.title; $("goal").textContent = level.goal; $("gets").textContent = level.gets; $("gives").textContent = level.gives;
  $("learned").textContent = `Nowe: ${level.learned}`; $("lesson").textContent = level.lesson;
  tab("data"); code.value = level.code; paint(); explain();
  $("hint").textContent = "Podpowiedź"; $("printed").hidden = true; $("hard").hidden = !level.stars;
  drawTop(); Factory.show(level.bins, []);
  $("run").classList.toggle("call", !level.runs);
  if (level.incident) say("Incydent. Ta maszyna znowu stanęła. Nie daje energii, dopóki nie naprawisz jej w trybie awaryjnym. Z pamięci.", "bad");
  else say(level.stars ? `Maszyna działa. ${level.hard ? "Tryb awaryjny też za Tobą." : "Spróbuj trybu awaryjnego: ten sam problem, bez pomocy i na czas."}` : "Uruchom maszynę i zobacz, co robi źle.");
  const { events } = await api("preview", { level: id });
  if (level.id === id && !busy) { waiting = events; Factory.show(level.bins, events); if (document.querySelector("[data-tab=data]").classList.contains("on")) tab("data"); }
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
  busy = true; errorLine = null; eject(); paint(); $("printed").hidden = true;
  $("run").classList.remove("call"); $("run").textContent = "Szybciej"; say("Maszyna pracuje...");
  const emergency = hard; if (emergency) clearInterval(emergency.timer);
  try {
    const report = await api(emergency ? "hard" : "run", { level: level.id, code: code.value });
    if (!emergency) { level.code = code.value; level.runs++; }
    $("printed").hidden = !report.printed; $("printed").textContent = report.printed;
    if (report.error) {
      Factory.show(level.bins, waiting); Factory.explode(); errorLine = report.error.line; paint();
      const where = `${report.error.line ? `Linia ${report.error.line}. ` : ""}${report.error.text}`;
      if (emergency) await failHard(report, where); else { fails++; say(where, "bad"); }
    } else {
      replay = true; shown = null;
      await Factory.play(level.bins, report.events, report.steps);
      if (emergency) { await (report.passed ? winHard(report) : failHard(report, verdict(report))); }
      else {
        tape(true); drawMarks();
        const meter = report.meter.label ? ` ${report.meter.label}: ${report.meter.value}, cel: ${report.meter.target}.` : "";
        if (report.passed) { say(`Działa.${meter} ${report.message}`, "good"); await win(report); }
        else {
          fails++; const guided = fails > 1 || level.id === world.levels[0].id, crime = Factory.crime();
          say(`${verdict(report)}${meter} ${guided ? level.fail_tip : crime !== null ? "Czas cofnięty do chwili błędu. Podświetlona linia o tym zdecydowała." : "Porównaj swój kod z przykładem."}`, "bad");
          if (crime !== null) Factory.seek(crime);
        }
      }
    }
  } catch (err) { say(err.message, "bad"); }
  busy = false; $("run").textContent = "Uruchom";
}
function drawMarks() {
  $("marks").replaceChildren(...Factory.marks().map(m => { const i = document.createElement("i"); i.style.left = `${m.at * 100}%`; if (!m.ok) i.className = "bad"; return i; }));
}

async function win(report) {
  const id = level.id;
  Factory.celebrate(report.coins ? 18 : 0); Sound.play("win");
  world = await api("state"); level = world.levels.find(l => l.id === id);
  await wait(report.coins ? 700 : 0); drawTop(); $("hard").hidden = false; tab("example");
  if (!report.first_win && !report.coins) return;
  await wait(900);
  const i = world.levels.findIndex(l => l.id === id), todo = l => l.open && !l.stars, next = world.levels.slice(i + 1).find(todo) || world.levels.find(todo);
  $("stars").replaceChildren(...report.stars.map((on, n) => { const m = document.createElement("i"); if (on) { setTimeout(() => { m.className = "on"; Sound.play("mark", n + 1); }, 420 + n * 330); } return m; }));
  $("stars").setAttribute("role", "img"); $("stars").setAttribute("aria-label", `Ocena ${report.stars.filter(Boolean).length} z 3`);
  $("win-title").textContent = next ? "Maszyna ruszyła" : "Cała hala pracuje";
  $("win-skill").textContent = `Umiesz już: ${level.learned}. Hala daje teraz ${world.per_hour} kWh na godzinę, także gdy Cię tu nie ma.${next ? "" : " Kolejne maszyny pojawią się w nocy."}`;
  $("win-why").replaceChildren(...[[1, "Brakuje: bez podglądania rozwiązania"], [2, `Brakuje: krótszy kod, najwyżej ${level.par} linii`]].filter(([n]) => !report.stars[n]).map(([, t]) => Object.assign(document.createElement("li"), { textContent: t })));
  $("win-log").replaceChildren(level.log, Object.assign(document.createElement("footer"), { textContent: "K., poprzednia zmiana" }));
  $("win-log").hidden = !report.first_win;
  document.querySelectorAll("[data-rate]").forEach(b => { b.classList.remove("on"); b.disabled = false; b.onclick = () => { api("rate", { level: id, rating: b.dataset.rate }); document.querySelectorAll("[data-rate]").forEach(x => { x.disabled = true; }); b.classList.add("on"); }; });
  $("next").hidden = !next; $("next").onclick = () => open(next.id);
  $("win-back").hidden = !comeBack; $("next").classList.toggle("go", !comeBack); $("win-back").onclick = () => { const go = comeBack; comeBack = null; $("win").close(); go(); };
  $("win").show(); (comeBack ? $("win-back") : next ? $("next") : $("stay")).focus();
}

let comeBack = null;  // the mission that sent the player here

// ---------- emergency mode ----------
const HEAT = 90;
async function startHard() {
  if (busy) return;
  eject(); $("win").close(); hard = { left: HEAT }; document.body.classList.add("emergency"); Factory.alarm(true); Sound.play("boom");
  code.value = level.starter; errorLine = null; paint(); describe(""); $("hard").textContent = "Przerwij"; $("printed").hidden = true;
  $("heat").hidden = false; $("heat").textContent = HEAT; Factory.show(level.bins, waiting); code.focus();
  say(`Usterka wróciła. Masz ${HEAT} sekund i jedną próbę. ${level.hard ? "Nagroda już odebrana, grasz dla wprawy." : "Naprawa daje 300 kWh, porażka kosztuje 25."}`, "bad");
  hard.timer = setInterval(() => {
    hard.left--; $("heat").textContent = hard.left; if (hard.left <= 10) Sound.play("tick");
    if (hard.left <= 0) run();
  }, 1000);
}
function endHard() {
  if (!hard) return;
  clearInterval(hard.timer); hard = null; document.body.classList.remove("emergency"); Factory.alarm(false);
  $("heat").hidden = true; $("hard").textContent = "Tryb awaryjny"; code.value = level.code; errorLine = null; paint(); explain();
}
async function refresh() { const id = level.id; world = await api("state"); level = world.levels.find(l => l.id === id); drawTop(); }
async function failHard(report, why) {
  await wait(900); await refresh(); endHard(); Factory.show(level.bins, waiting);
  say(`${why} Maszyna przegrzana${report.coins ? `, tracisz ${-report.coins} kWh` : ""}. Obejrzyj działający kod i spróbuj jeszcze raz.`, "bad");
}
async function winHard(report) {
  const left = hard.left; Factory.celebrate(18); Sound.play("win"); await wait(900); await refresh(); endHard();
  say(`Opanowane z zapasem ${left} s.${report.coins ? ` Zyskujesz ${report.coins} kWh.` : ""}`, "good");
}
$("hard").onclick = () => { if (busy) return; if (hard) { endHard(); say("Tryb awaryjny przerwany."); Factory.show(level.bins, waiting); } else startHard(); };

$("run").onclick = run;
$("stay").onclick = () => $("win").close();
$("reset").onclick = () => { if (busy) return; code.focus(); code.select(); insert(level.starter.trimEnd()); say("Kod maszyny wrócił do stanu początkowego."); };
$("hint").onclick = async () => {
  hints++;
  if (hints === 1) { say(level.fail_tip); $("hint").textContent = "Jeszcze jedna"; }
  else if (hints === 2) { say(level.hint); $("hint").textContent = level.stars ? "Pokaż rozwiązanie" : "Rozwiązanie (niższa ocena)"; }
  else { const { solution } = await api("peek", { level: level.id }); $("printed").hidden = false; $("printed").textContent = solution; say("Rozwiązanie jest pod przyciskami. Przepisz je ręcznie, wtedy zostanie w głowie."); }
};
leavePlace.hall = () => endHard();
/** From a mission in the city to the machine that prepares for it. `back` returns there after the win. */
async function goToMachine(id, back) { await showPlace("hall"); await refresh(); await open(id); comeBack = back; }
$("go-hall").onclick = async () => { await showPlace("hall"); await refresh(); };
$("sound").onclick = () => Sound.next();
Sound.label();

function drawShop() {
  $("shop-title").textContent = "Rozdzielnia"; $("shop-text").textContent = "Energią z naprawionych maszyn włączasz kolejne części zakładu. Każda zwiększa produkcję o 25%.";
  $("goods").replaceChildren(...world.shop.map(s => {
    const b = document.createElement("button"), pic = document.createElement("canvas"), row = document.createElement("span");
    Factory.picture(s.id, pic); row.textContent = s.owned ? "Włączone" : `${s.price} kWh`; b.append(pic, s.name, row); b.disabled = s.owned || world.coins < s.price;
    b.onclick = async () => { try { await api("buy", { item: s.id }); Sound.play("power"); } catch (err) { say(err.message, "bad"); } world = await api("state"); drawTop(); drawShop(); };
    return b;
  }));
}
$("shop-open").onclick = () => { if (City.shown) City.garage(); else drawShop(); $("shop").showModal(); };
$("shop-close").onclick = () => $("shop").close();

(async () => {
  try {
    world = await api("state");
    const todo = world.levels.find(l => l.incident) || world.levels.find(l => l.open && !l.stars) || world.levels.at(-1);
    await open(todo.id);
    if (location.hash === PLACES.bench) await Bench.show();
    else if (location.hash === PLACES.hall) $("go-hall").click();
    else await City.show();
    if (world.earned > 0 && !world.incident) say(`Gdy Cię nie było, hala wyprodukowała ${world.earned} kWh.`, "good");
  } catch (err) { say(err.message, "bad"); }
})();
