"use strict";
// The interrogation in the city: evidence on the pavements, the informant behind the bar and what the model reads (quest/case.py).
const CityCase = ({ g, T, glow, calm, C }) => {
  const TAU = Math.PI * 2, HUES = { ok: "165,207,124", bad: "255,106,82", plain: "255,176,74" };
  const spot = { x: 0, y: 0 };
  let info = null, shown = null, clock = 0;

  const places = () => info.evidence.map((e, i) => ({ x: e.at[0] * T, y: e.at[1] * T, title: e.title, i, found: info.found.includes(i) }));
  const active = () => !!info?.started && !info.solved;
  const missing = () => active() ? places().filter(p => !p.found) : [];
  /** Light runs from the documents that search() returned to the informant. */
  function show(sources, mood) { shown = { sources, mood }; }
  function hide() { shown = null; }
  /** The camera looks between the informant and the documents in play. */
  const focus = () => {
    const at = shown?.sources.length ? places().filter(p => shown.sources.includes(p.i)) : [], n = at.length;
    return n ? { x: (spot.x + at.reduce((s, p) => s + p.x, 0) / n) / 2, y: (spot.y + at.reduce((s, p) => s + p.y, 0) / n) / 2 } : spot;
  };
  function step(dt) { clock += dt; }
  function light(x, y, r, rgb, a) { g.globalCompositeOperation = "lighter"; glow(g, x, y, r, rgb, a); g.globalCompositeOperation = "source-over"; }
  function sheet(p) {
    const up = calm ? 0 : Math.sin(clock * 2 + p.i) * 3; g.save(); g.translate(p.x, p.y + up); g.rotate(-.12);
    g.fillStyle = "#0006"; g.fillRect(-12, -14, 28, 36); g.fillStyle = "#e9dfc7"; g.fillRect(-15, -18, 28, 36); g.fillStyle = "#8a8270"; for (let i = 0; i < 5; i++) g.fillRect(-10, -9 + i * 5, i === 4 ? 9 : 18, 1.8);
    g.fillStyle = C.signal; g.fillRect(-10, -15, 10, 3); g.restore(); light(p.x, p.y, 62, "233,223,199", .5);
  }
  /** Returns the signs to draw over everything else. */
  function draw() {
    if (!info?.open) return [];
    const signs = [["INFORMATOR", spot.x, spot.y - 42, C.sodium]];
    g.fillStyle = "#0007"; g.beginPath(); g.ellipse(spot.x + 4, spot.y + 7, 19, 13, 0, 0, TAU); g.fill();
    g.fillStyle = "#4b3a2c"; g.beginPath(); g.ellipse(spot.x, spot.y, 19, 13, 0, 0, TAU); g.fill();  // a coat, a hat and a cigarette
    g.fillStyle = "#2a211a"; g.beginPath(); g.arc(spot.x, spot.y, 12, 0, TAU); g.fill(); g.fillStyle = "#5d4836"; g.beginPath(); g.arc(spot.x, spot.y, 7.5, 0, TAU); g.fill();
    light(spot.x + 13, spot.y + 12, 13, "255,140,60", calm ? .7 : .5 + Math.sin(clock * 3) * .4);
    for (const p of missing()) { sheet(p); signs.push(["DOWÓD", p.x, p.y - 32, C.paper]); }
    if (shown) for (const p of places().filter(p => shown.sources.includes(p.i))) {
      const rgb = HUES[shown.mood], d = Math.hypot(spot.x - p.x, spot.y - p.y);
      sheet(p); signs.push([p.title || "", p.x, p.y - 32, `rgb(${rgb})`]);
      g.strokeStyle = `rgba(${rgb},.5)`; g.lineWidth = 4; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(spot.x, spot.y); g.stroke();
      for (let k = 0; k < 3; k++) { const t = calm ? (k + 1) / 4 : (clock * 420 / d + k / 3) % 1; light(p.x + (spot.x - p.x) * t, p.y + (spot.y - p.y) * t, 26, rgb, .9); }
    }
    return signs;
  }
  return { spot, show, hide, focus, step, draw, missing, active, get info() { return info; }, set info(v) { info = v; Object.assign(spot, { x: v.spot[0] * T, y: v.spot[1] * T }); } };
};
