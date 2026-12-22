"use strict";
// The player's drone over the city: plays back a mission the server has already flown (quest/drone.py), step by step.
const CityDrone = ({ g, T, lift, glow, label, calm, C }) => {
  const TAU = Math.PI * 2, Z = 1.15, RGB = "255,176,74";
  const pad = { x: 0, y: 0 };
  let info = null, flight = null, spin = 0;

  const px = p => ({ x: p.x * T, y: p.y * T });
  /** `live` flights are slow and end by themselves. A replay stays on its last frame until the next one. */
  function start(mission, { live = false, end = null } = {}) {
    flight = { live, end, trace: mission.trace.map(s => ({ ...s, ...px(s) })), parcels: mission.parcels.map(p => ({ ...p, ...px(p), taken: false })),
      why: mission.why, passed: mission.passed, outcome: mission.outcome, i: 0, x: pad.x, y: pad.y, battery: 100, carrying: 0, hold: .5, over: false, said: "" };
  }
  /** A live flight cut short has already been paid for on the server, so its end still counts. */
  function stop() { const f = flight; flight = null; if (f?.live) f.end?.(); }
  const call = s => `${s.tool}(${s.id ? `"${s.id}"` : ""})${s.error ? ` → ${s.error}` : ""}`;
  function step(dt) {
    spin += dt * 38;
    const f = flight; if (!f) return;
    if ((f.hold -= dt) > 0) return;
    if (f.over) { if (f.live) { flight = null; f.end?.(); } return; }
    const s = f.trace[f.i];
    if (!s) { f.over = true; f.hold = f.live ? 2 : 0; return; }
    f.said = call({ ...s, error: "" });
    const dx = s.x - f.x, dy = s.y - f.y, d = Math.hypot(dx, dy), move = (f.live ? 260 : 1100) * dt;
    if (d > move) { f.x += dx / d * move; f.y += dy / d * move; f.battery = Math.max(s.battery, f.battery - move / T * 2); return; }
    Object.assign(f, { x: s.x, y: s.y, battery: s.battery, carrying: s.carrying, said: call(s) });
    const grabbed = s.tool === "grab" && !s.error && f.parcels.find(p => p.id === s.id);
    if (grabbed && !(f.i === f.trace.length - 1 && ["crash", "trap"].includes(f.outcome))) grabbed.taken = true;
    // A long loop is told quickly after its first turns.
    f.i++; f.hold = f.live ? .7 : f.i > 8 && f.outcome === "loop" ? .08 : .4;
  }

  /** A quadcopter, also used for the city's own drones. */
  function craft(x, y, color, rgb) {
    g.save(); g.translate(x, y); g.strokeStyle = "#10181a"; g.lineWidth = 6; g.beginPath(); g.moveTo(-18, -18); g.lineTo(18, 18); g.moveTo(18, -18); g.lineTo(-18, 18); g.stroke();
    for (const [a, b] of [[-18, -18], [18, -18], [18, 18], [-18, 18]]) {
      g.fillStyle = "#c9d6d426"; g.beginPath(); g.arc(a, b, 15, 0, TAU); g.fill();
      const r = calm ? 0 : spin + a; g.strokeStyle = "#dfe8e677"; g.lineWidth = 2; g.beginPath(); g.moveTo(a - Math.cos(r) * 14, b - Math.sin(r) * 14); g.lineTo(a + Math.cos(r) * 14, b + Math.sin(r) * 14); g.stroke();
    }
    g.fillStyle = "#26332f"; g.beginPath(); g.roundRect(-11, -11, 22, 22, 6); g.fill(); g.fillStyle = color; g.beginPath(); g.arc(0, 0, 5, 0, TAU); g.fill(); g.restore();
    g.globalCompositeOperation = "lighter"; glow(g, x, y, 42, rgb, .8); g.globalCompositeOperation = "source-over";
  }
  function drawPad() {
    if (!info?.open) return;
    g.fillStyle = "#39463f"; g.beginPath(); g.arc(pad.x, pad.y, 40, 0, TAU); g.fill(); g.strokeStyle = "#e9dfc7"; g.lineWidth = 4; g.beginPath(); g.arc(pad.x, pad.y, 34, 0, TAU); g.stroke();
    g.fillStyle = "#e9dfc7"; for (const [x, y, w, h] of [[-14, -16, 6, 32], [8, -16, 6, 32], [-9, -3, 18, 6]]) g.fillRect(pad.x + x, pad.y + y, w, h);
  }
  function bubble(x, y, text, bad) {
    g.font = "700 19px Menlo, monospace"; g.textAlign = "center"; g.textBaseline = "middle"; const w = g.measureText(text).width + 24;
    g.fillStyle = bad ? "#4a211b" : "#0b1210ee"; g.beginPath(); g.roundRect(x - w / 2, y - 74, w, 34, 6); g.fill(); g.fillStyle = bad ? "#ffb9a8" : C.sodium; g.fillText(text, x, y - 57);
  }
  function draw() {
    if (!info?.open) return;
    const f = flight;
    if (!f) { craft(pad.x, pad.y, C.sodium, RGB); label(info.released ? "TWÓJ DRON" : "DRON", pad.x, pad.y - 46, C.sodium); return; }
    for (const p of f.parcels) {
      if (p.taken) continue;
      const odd = p.from === "?", rgb = odd ? "255,106,82" : "233,223,199";
      g.fillStyle = odd ? "#7c2f24" : "#b98f56"; g.fillRect(p.x - 15, p.y - 13, 30, 26); g.fillStyle = "#e9dfc7"; g.fillRect(p.x - 3, p.y - 13, 6, 26);
      g.globalCompositeOperation = "lighter"; glow(g, p.x, p.y, 46, rgb, .5); g.globalCompositeOperation = "source-over";
      if (!f.live) label(`${p.id} ${p.from}`, p.x, p.y + 38, odd ? C.signal : C.paper);
    }
    const fell = f.over && f.outcome === "crash", [x, y] = fell ? [f.x, f.y] : lift(f.x, f.y, Z), next = f.trace[f.i];
    if (next && !f.over) { g.strokeStyle = "#ffb04a77"; g.lineWidth = 3; g.setLineDash([12, 12]); g.beginPath(); g.moveTo(f.x, f.y); g.lineTo(next.x, next.y); g.stroke(); g.setLineDash([]); }
    g.fillStyle = "#0006"; g.beginPath(); g.ellipse(f.x + 6, f.y + 8, 20, 15, 0, 0, TAU); g.fill();
    craft(x, y, fell ? C.signal : C.sodium, fell ? "255,106,82" : RGB);
    for (let i = 0; i < f.carrying; i++) { g.fillStyle = "#b98f56"; g.fillRect(x - 17 + i * 18, y + 16, 15, 13); }
    const k = Math.max(0, f.battery) / 100; g.fillStyle = "#0b1210"; g.fillRect(x - 27, y - 36, 54, 8); g.fillStyle = k < .25 ? C.signal : C.ok; g.fillRect(x - 25, y - 34, 50 * k, 4);
    const text = f.over ? f.why : f.said; if (text) bubble(x, y, text, f.over ? !f.passed : text.includes("→"));
  }
  return { pad, start, stop, step, draw, drawPad, craft,
    get info() { return info; }, set info(v) { info = v; Object.assign(pad, { x: v.base[0] * T, y: v.base[1] * T }); },
    get flight() { return flight; }, get focus() { return flight || pad; } };
};
