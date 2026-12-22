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
  mode: localStorage.sound || "on", ctx: null,  // on, effects (no rain, hum or radio), off
  get on() { return this.mode !== "off"; },
  next() { this.mode = { on: "effects", effects: "off", off: "on" }[this.mode] || "on"; localStorage.sound = this.mode; this.label(); this.play("hit"); },
  label() { $("sound").textContent = { on: "Dźwięk: pełny", effects: "Dźwięk: efekty", off: "Dźwięk: brak" }[this.mode]; $("sound").classList.toggle("off", !this.on); },
  // Relay clicks and low tones. A streak climbs the scale.
  play(name, streak = 1) {
    if (!this.on) return;
    this.ctx ??= new AudioContext();
    const scale = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24, 27], hit = 220 * 2 ** (scale[Math.min(streak, 12) - 1] / 12);
    const tunes = { hit: [[hit, 0, "triangle"], [hit * 2, .03, "sine"]], wrong: [[98, 0, "sawtooth"], [92, .02, "sawtooth"]], boom: [[70, 0, "sawtooth"], [46, .06, "square"], [32, .16, "sawtooth"]],
      mark: [[330 * streak, 0, "triangle"], [165, 0, "sine"]], win: [[110, 0, "sawtooth"], [165, .08, "sawtooth"], [220, .16, "triangle"], [330, .3, "triangle"]], power: [[55, 0, "sawtooth"], [110, .12, "triangle"]], tick: [[1200, 0, "square"]] };
    for (const [hz, at, type] of tunes[name] || []) {
      const osc = this.ctx.createOscillator(), vol = this.ctx.createGain(), t = this.ctx.currentTime + at, long = name === "tick" ? .03 : .34;
      osc.type = type; osc.frequency.value = hz; vol.gain.setValueAtTime(type === "sine" || type === "triangle" ? .1 : .045, t); vol.gain.exponentialRampToValueAtTime(.001, t + long);
      osc.connect(vol).connect(this.ctx.destination); osc.start(t); osc.stop(t + long);
    }
  },
};

const wait = ms => new Promise(done => setTimeout(done, ms));
const esc = s => s.replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);


// ---------- code editor parts ----------
const TOKENS = /(#.*)|([fF]?"[^"\n]*"?|[fF]?'[^'\n]*'?)|\b(def|return|if|elif|else|for|in|not|and|or|import|from|try|except|async|await|while|True|False|None|break|continue|pass|lambda|class|with|as|raise|assert|is|yield)\b|\b(\d+(?:\.\d+)?)\b|(\w+)(?=\()/g;
function color(code) {
  let out = "", at = 0;
  for (const m of code.matchAll(TOKENS)) { out += esc(code.slice(at, m.index)) + `<span class="${"csknf"[[1, 2, 3, 4, 5].findIndex(i => m[i] !== undefined)]}">${esc(m[0])}</span>`; at = m.index + m[0].length; }
  return out + esc(code.slice(at));
}

function insert(text) { document.execCommand("insertText", false, text); }  // keeps undo working
function editorKeys(box, onRun) {
  box.addEventListener("keydown", e => {
    const line = box.value.slice(0, box.selectionStart).split("\n").pop();
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); onRun(); }
    else if (e.key === "Tab" && !e.shiftKey) { e.preventDefault(); insert("    "); }
    else if (e.key === "Enter") { e.preventDefault(); insert("\n" + line.match(/^ */)[0] + (line.trimEnd().endsWith(":") ? "    " : "")); }
    else if (e.key === "Backspace" && box.selectionStart === box.selectionEnd && line && !line.trim() && line.length % 4 === 0) {
      e.preventDefault(); box.setSelectionRange(box.selectionStart - 4, box.selectionStart); document.execCommand("delete");
    }
  });
}

// ---------- places ----------
const PLACES = { city: "#miasto", hall: "#hala", bench: "#warsztat" };
const leavePlace = {};  // what a place does before it is hidden
async function showPlace(name) {
  const from = Object.keys(PLACES).find(p => !$(p).hidden);
  if (from !== name) await leavePlace[from]?.();
  for (const p of Object.keys(PLACES)) { $(p).hidden = p !== name; $(`go-${p}`).classList.toggle("on", p === name); }
  history.replaceState(null, "", PLACES[name]);
}
