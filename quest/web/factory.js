"use strict";
// The hall. Everything about a run is a pure function of `time`, so the page can play it, pause it and rewind it.
const Factory = (() => {
  const canvas = document.getElementById("factory");
  let g = canvas.getContext("2d");
  const W = 1000, H = 700, FLOOR = 610, BELT = 520, MX = 425, MW = 200, BIN_X = 795, BIN_W = 170, BIN_H = 104, FLY = 540;
  const C = { ink: "#0c1311", wall: "#3b4238", oil: "#223c33", trim: "#8d7a4a", floor: "#241f1b", steel: "#56645d", steelD: "#35423c", body: "#4d5f57", bodyD: "#2b3a34",
    paper: "#e9dfc7", sodium: "#ffb04a", signal: "#ff6a52", trace: "#8fd6c9", ok: "#a5cf7c" };
  const KINDS = { invoice: ["#b9812f", "zł"], contract: ["#3b7a70", "§"], receipt: ["#6d8a4c", "≡"], spam: ["#a3452f", "!"], unknown: ["#1c2522", "?"], photo: ["#5c5470", "▣"],
    chunk: ["#48708a", "¶"], email: ["#48708a", "@"], poison: ["#7a2230", "✕"], tape: ["#5a4a35", "◎"], meter: ["#8a6a2f", "kWh"] };
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = t => Math.max(0, Math.min(1, t)), lerp = (a, b, t) => a + (b - a) * t;

  let bins = [], docs = [], steps = [], owned = new Set(), fixed = [], here = -1;
  let time = 0, end = 0, speed = 0, first = null, onTick = () => {}, clock = 0, last = 0, left = 0, top = 0, crash = 0, party = 0, bolts = [], alarm = false;

  function resize() {
    const r = Math.min(devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight, s = Math.min(w / W, h / H);
    if (!s) return;
    canvas.width = w * r; canvas.height = h * r;
    left = (w - W * s) / 2 / s; top = (h - H * s) / s;
    g.setTransform(s * r, 0, 0, s * r, left * s * r, top * s * r);
  }
  function rect(x, y, w, h, fill, edge = C.ink, line = 2, r = 2) {
    g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill();
    if (line) { g.lineWidth = line; g.strokeStyle = edge; g.stroke(); }
  }
  function disc(x, y, r, fill, line = 2) {
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = fill; g.fill();
    if (line) { g.lineWidth = line; g.strokeStyle = C.ink; g.stroke(); }
  }
  function font(size) { return `700 ${size}px "DIN Condensed","Avenir Next Condensed","Roboto Condensed","Arial Narrow",sans-serif`; }
  function text(s, x, y, size, color, align = "center") { g.font = font(size); g.textAlign = align; g.textBaseline = "middle"; g.fillStyle = color; g.fillText(s, x, y); }
  function glow(x, y, r, color, power = 1) {
    const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, color); f.addColorStop(1, "transparent");
    g.save(); g.globalCompositeOperation = "lighter"; g.globalAlpha = power; g.fillStyle = f; g.fillRect(x - r, y - r, 2 * r, 2 * r); g.restore();
  }

  // ---------- the room ----------
  function room() {
    const wide = W + 2 * left;
    g.fillStyle = C.wall; g.fillRect(-left, -top, wide, FLOOR + top);
    g.fillStyle = C.oil; g.fillRect(-left, 300, wide, FLOOR - 300);
    g.fillStyle = C.trim; g.fillRect(-left, 297, wide, 4);
    g.strokeStyle = "#0c131133"; g.lineWidth = 2;
    for (let x = -Math.ceil(left / 140) * 140; x < W + left; x += 140) { g.beginPath(); g.moveTo(x, -top); g.lineTo(x, FLOOR); g.stroke(); }
    g.fillStyle = C.floor; g.fillRect(-left, FLOOR, wide, H - FLOOR);
    g.strokeStyle = "#0c1311"; for (let i = -12; i < 14; i++) { g.beginPath(); g.moveTo(W / 2 + i * 90, FLOOR); g.lineTo(W / 2 + i * 150, H); g.stroke(); }
    g.fillStyle = C.ink; g.fillRect(-left, FLOOR - 3, wide, 5);
  }
  function gallery() {
    const n = Math.max(fixed.length, 12), from = Math.max(0, n - 12), step = 78;
    for (let i = 0; i < 12; i++) {
      const id = from + i, x = 32 + i * step, on = fixed[id], now = id === here;
      rect(x, 38, 62, 96, on ? C.body : "#2a312b", C.ink, 2);
      rect(x + 7, 46, 48, 34, on ? "#10201b" : "#1d231e", C.ink, 1);
      if (on) {
        g.strokeStyle = now ? C.sodium : C.trace; g.lineWidth = 1.6; g.beginPath();
        for (let k = 0; k <= 44; k += 2) { const y = 63 + Math.sin(k / (2.5 + id % 4) + (calm ? 0 : clock / (170 + id * 23))) * (4 + id % 3 * 3); k ? g.lineTo(x + 9 + k, y) : g.moveTo(x + 9, y); }
        g.stroke();
        for (let k = 0; k < 3; k++) { g.fillStyle = k < on ? C.sodium : C.bodyD; g.fillRect(x + 9 + k * 16, 88, 12, 5); }
      }
      text(fixed.length > id ? `${id + 1}` : "", x + 31, 116, 26, now ? C.sodium : on ? C.paper : "#66736b");
    }
    g.fillStyle = C.ink; g.fillRect(-left, 136, W + 2 * left, 8);
    g.strokeStyle = C.ink; g.lineWidth = 3; g.beginPath(); for (let x = -left; x < W + left; x += 78) { g.moveTo(x, 144); g.lineTo(x + 39, 160); g.lineTo(x + 78, 144); } g.stroke();
    g.fillRect(-left, 158, W + 2 * left, 4);
  }
  function wallClock() {
    const d = new Date(), x = 705, y = 232; disc(x, y, 34, C.paper, 5); g.lineCap = "round"; g.strokeStyle = C.ink;
    for (const [a, l, w] of [[(d.getHours() % 12 + d.getMinutes() / 60) / 12, 17, 5], [d.getMinutes() / 60, 26, 3]]) { g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a * 6.283) * l, y - Math.cos(a * 6.283) * l); g.stroke(); }
    g.strokeStyle = C.signal; g.lineWidth = 1.5; const s = d.getSeconds() / 60 * 6.283; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(s) * 28, y - Math.cos(s) * 28); g.stroke(); g.lineCap = "butt";
  }
  const PARTS = {
    fan() { const x = 112, y = 285; disc(x, y, 86, C.steelD, 5); disc(x, y, 72, "#0a100e", 3); glow(x, y, 80, "#ffb04a", .35); g.save(); g.translate(x, y); g.rotate(calm ? .4 : clock / 700); g.fillStyle = C.steelD; for (let i = 0; i < 5; i++) { g.rotate(6.283 / 5); g.beginPath(); g.moveTo(8, 0); g.quadraticCurveTo(44, -34, 68, -10); g.lineTo(66, 12); g.closePath(); g.fill(); } g.restore(); disc(x, y, 15, C.steel); },
    tapes() { for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) { const x = 226 + c * 88, y = 186 + r * 98; rect(x, y, 80, 90, C.steelD); disc(x + 40, y + 42, 31, "#141c19"); g.save(); g.translate(x + 40, y + 42); g.rotate(calm ? 0 : clock / (400 + 90 * (r * 2 + c)) * (c ? 1 : -1)); g.fillStyle = C.steel; for (let i = 0; i < 3; i++) { g.rotate(2.094); g.beginPath(); g.arc(17, 0, 7, 0, 7); g.fill(); } g.restore(); disc(x + 40, y + 42, 6, C.sodium, 0); g.fillStyle = (Math.floor(clock / 260) + r + c) % 3 ? C.bodyD : C.trace; g.fillRect(x + 8, y + 80, 12, 4); } },
    radio() { rect(642, 330, 124, 76, C.body); rect(650, 338, 76, 42, "#10201b", C.ink, 1); g.strokeStyle = C.signal; g.lineWidth = 1.6; g.beginPath(); for (let k = 0; k <= 72; k += 2) { const burst = Math.sin(clock / 900) > .4 ? 14 : 3, y = 359 + (calm ? 0 : Math.sin(k * 1.7 + clock / 40) * burst * Math.sin(k / 72 * 3.14)); k ? g.lineTo(652 + k, y) : g.moveTo(652, y); } g.stroke(); disc(746, 350, 9, C.paper); disc(746, 376, 9, C.steelD); g.lineWidth = 3; g.strokeStyle = C.steel; g.beginPath(); g.moveTo(752, 330); g.lineTo(772, 262); g.stroke(); rect(636, 406, 136, 7, C.ink, C.ink, 0); },
    reactor() { const x = 700, y = 655, p = calm ? .8 : .72 + Math.sin(clock / 800) * .18; g.save(); g.beginPath(); g.ellipse(x, y, 118, 30, 0, 0, 7); g.fillStyle = "#071f2a"; g.fill(); g.clip(); glow(x, y, 130, "#3fc7ff", p); g.strokeStyle = C.ink; g.lineWidth = 5; for (let i = -6; i < 7; i++) { g.beginPath(); g.moveTo(x + i * 20, y - 34); g.lineTo(x + i * 24, y + 34); g.stroke(); } g.restore(); g.beginPath(); g.ellipse(x, y, 118, 30, 0, 0, 7); g.lineWidth = 6; g.strokeStyle = C.steel; g.stroke(); glow(x, y - 60, 210, "#2a9fd0", p * .4); },
    cat() { const x = 84, y = 655, t = calm ? 0 : Math.sin(clock / 700) * 10, blink = clock % 4200 < 140; g.fillStyle = "#050807"; g.strokeStyle = "#050807"; g.lineWidth = 7; g.lineCap = "round"; g.beginPath(); g.moveTo(x - 20, y + 20); g.quadraticCurveTo(x - 58, y + 22, x - 50 + t, y - 14); g.stroke(); g.lineCap = "butt"; g.beginPath(); g.ellipse(x, y + 6, 22, 28, 0, 0, 7); g.fill(); g.beginPath(); g.arc(x + 4, y - 27, 15, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - 10, y - 32); g.lineTo(x - 8, y - 54); g.lineTo(x + 3, y - 40); g.lineTo(x + 14, y - 53); g.lineTo(x + 18, y - 30); g.fill(); if (!blink) { g.fillStyle = C.sodium; g.fillRect(x - 3, y - 30, 5, 3); g.fillRect(x + 8, y - 30, 5, 3); } g.beginPath(); g.ellipse(x + 62, y + 28, 22, 7, 0, 0, 7); g.fillStyle = C.steel; g.fill(); },
    lamps() { for (const x of [170, 860]) { g.fillStyle = C.ink; g.fillRect(x - 2, 160, 4, 14); g.beginPath(); g.moveTo(x - 30, 188); g.lineTo(x - 13, 172); g.lineTo(x + 13, 172); g.lineTo(x + 30, 188); g.fill(); g.fillStyle = "#ffe2ae"; g.fillRect(x - 24, 188, 48, 4); } },
  };

  // ---------- a run as a function of time ----------
  const at = (d, t) => t < d.enter ? "wait" : t < d.leave ? "in" : t < d.leave + FLY ? "fly" : "done";
  function layout(events, trace) {
    const total = Math.max(...events.map(e => e.end)), perDoc = trace.length && Math.max(...trace.map(s => s.call)) + 1 === events.length;
    // One call for the whole batch: read the code first, then sort. One call per document: play the first one slowly.
    const lead = perDoc || !trace.length ? 450 : Math.max(900, Math.min(4200, trace.length * 230));
    const unit = Math.min(720, 6200 / total), slow = perDoc ? 1500 : 0, when = u => lead + u * unit + Math.min(u, 1) * slow;
    docs = events.map((e, i) => ({ ...e, i, enter: when(e.start), leave: when(e.end) + 130 * events.filter((o, k) => k < i && o.end === e.end).length }));
    steps = trace.map((s, k) => {
      const group = trace.filter(o => o.call === s.call), n = group.indexOf(s), d = docs[s.call];
      return { ...s, t: perDoc ? lerp(d.enter, d.leave, (n + .5) / group.length) : lead * (k + .5) / trace.length };
    });
    end = Math.max(...docs.map(d => d.leave)) + FLY + 250;
  }
  const slot = (d, t) => docs.reduce((n, o) => o.i < d.i ? n + clamp((o.enter - t) / 170) : n, 0);
  const binY = i => bins.length === 1 ? 372 : lerp(bins.length === 2 ? 236 : 184, bins.length === 2 ? 430 : 446, i / (bins.length - 1));
  const target = d => { const i = bins.findIndex(b => b.id === d.bin); return i < 0 ? [690 + d.i % 4 * 22, 596 + d.i % 2 * 22] : [BIN_X + BIN_W / 2, binY(i)]; };

  function belt(t) {
    g.fillStyle = C.ink; g.fillRect(-left, BELT, MX + left + 10, 20);
    const move = speed && !calm ? (clock / 7) % 34 : 0;
    g.fillStyle = C.steel; for (let x = -left - 34 + move; x < MX; x += 34) g.fillRect(x, BELT + 3, 16, 3);
    for (let x = 26; x < MX; x += 96) { disc(x, BELT + 12, 7, C.steel, 2); g.fillStyle = C.ink; g.fillRect(x + 40, BELT + 20, 9, FLOOR - BELT - 20); }
    const queue = docs.filter(d => at(d, t) === "wait").map(d => ({ d, x: MX - 44 - slot(d, t) * 76 + (1 - clamp((d.enter - t) / 170)) * 44 })).filter(q => q.x > -60 - left).reverse();
    for (const { d, x } of queue) { sheet(d, x, BELT - 31); tag(d.label, x, BELT - 82 - d.i % 2 * 27); }
  }
  function sheet(d, x, y, size = 1, turn = 0, edge = C.ink) {
    const [color, sign] = KINDS[d.kind] || ["#56645d", "•"];
    g.save(); g.translate(x, y); g.rotate(turn); g.scale(size, size);
    rect(-22, -30, 44, 60, C.paper, edge, edge === C.ink ? 2 : 4, 1); g.fillStyle = color; g.fillRect(-21, -29, 42, 9);
    text(sign, 0, 1, sign.length > 2 ? 20 : 30, color); g.fillStyle = "#0c131155"; g.fillRect(-15, 17, 30, 2); g.fillRect(-15, 22, 20, 2); g.restore();
  }
  function tag(label, x, y) { g.font = font(19); const w = g.measureText(label).width + 14; rect(x - w / 2, y - 12, w, 24, C.ink, C.steel, 1); text(label, x, y + 1, 19, C.paper); }

  // The oscilloscope is the machine's voice: calm, thinking, distorted after a mistake, flat after a crash.
  function scope(t, inside, hurt, dead) {
    const x = MX + 18, y = 326, w = MW - 36, h = 82;
    rect(x, y, w, h, "#0b1a16", C.ink, 3);
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.strokeStyle = "#8fd6c922"; g.lineWidth = 1; for (let i = 1; i < 8; i++) { g.beginPath(); g.moveTo(x + i * w / 8, y); g.lineTo(x + i * w / 8, y + h); g.stroke(); } g.beginPath(); g.moveTo(x, y + h / 2); g.lineTo(x + w, y + h / 2); g.stroke();
    const joy = party > 0, color = dead || hurt ? C.signal : joy ? C.sodium : C.trace, c = calm ? 500 : clock;
    g.beginPath();
    for (let k = 0; k <= w; k += 2) {
      let v = Math.sin(k / 17 + c / 420) * 6;
      if (dead) v = 0; else if (hurt) v = Math.sin(k * 1.9 + c / 9) * 26 * Math.sin(k / w * 3.14);
      else if (joy) v = Math.sin(k / 9 + c / 90) * 24 * Math.cos(k / 31 - c / 300);
      else if (inside) v = Math.sin(k / 6 + c / 70) * 12 + Math.sin(k / 19 - c / 110) * 9;
      k ? g.lineTo(x + k, y + h / 2 + v) : g.moveTo(x, y + h / 2 + v);
    }
    g.lineWidth = 2.5; g.strokeStyle = color; g.shadowColor = color; g.shadowBlur = 12; g.stroke(); g.restore();
  }
  function machine(t) {
    const inside = docs.filter(d => at(d, t) === "in"), bad = docs.filter(d => !d.ok && t > d.leave && t - d.leave < 650);
    const dead = crash > 0 || bad.some(d => d.bin === null), hurt = bad.length > 0, reading = steps.length && t > 0 && t < docs[0]?.enter;
    g.save(); if (dead && !calm && (speed || crash > 1600)) g.translate((Math.random() - .5) * 8, (Math.random() - .5) * 4);
    rect(MX + 138, 238, 26, 74, C.steelD); rect(MX + 132, 230, 38, 12, C.ink);
    rect(MX, 306, MW, FLOOR - 306, C.body, C.ink, 4, 5); rect(MX + 4, 560, MW - 8, 46, C.bodyD, C.ink, 0);
    for (let i = 0; i < 9; i++) { g.fillStyle = C.ink; g.fillRect(MX + 22 + i * 18, 572, 9, 22); }
    scope(t, inside.length || reading, hurt, dead);
    rect(MX + 18, 420, MW - 36, 128, "#14201c", C.ink, 3); rect(MX - 14, 470, 24, 78, C.steelD, C.ink, 3); rect(MX + MW - 8, 418, 28, 54, C.steelD, C.ink, 3);
    if (inside.length) glow(MX + MW / 2, 484, 90, C.sodium, .35);
    inside.forEach((d, i) => { const many = inside.length > 1, x = MX + (many ? 44 + i % 4 * 38 : MW / 2), y = many ? 454 + (i >> 2) * 60 : 484; sheet(d, x, y, many ? .72 : 1.3); });
    if (inside.length) { const p = inside.length > 1 ? .5 + Math.sin(clock / 200) / 2 : (t - inside[0].enter) / (inside[0].leave - inside[0].enter); g.fillStyle = C.trace; g.fillRect(MX + 21, lerp(424, 543, p), MW - 42, 3); }
    if (dead) { g.fillStyle = "#0c131177"; g.beginPath(); g.ellipse(MX + 150, 330, 70, 40, .3, 0, 7); g.fill(); }
    g.restore();
    const age = crash > 0 ? 2600 - crash : Math.min(...docs.filter(d => d.bin === null && t > d.leave).map(d => t - d.leave), 1e9);
    if (age < 2600 && !calm) for (let i = 0; i < 9; i++) { const p = (age / 1500 + i / 9) % 1; g.globalAlpha = (1 - p) * .55 * clamp((2600 - age) / 700); disc(MX + 151 + Math.sin(i * 7 + p * 4) * 30 * p, 226 - p * 150, 9 + p * 34, "#0a0e0d", 0); g.globalAlpha = 1; }
  }
  function drawBins(t) {
    bins.forEach((b, i) => {
      const y = binY(i), mine = docs.filter(d => d.bin === b.id && t >= d.leave + FLY), fresh = mine.filter(d => t - d.leave - FLY < 420), wrong = mine.filter(d => !d.ok), fire = b.label === "Piec";
      wrong.slice(-4).forEach((d, k) => sheet(d, BIN_X + 32 + k * 35, y - 12, .72, (k % 2 ? 1 : -1) * .13, C.signal));
      rect(BIN_X, y, BIN_W, BIN_H, fire ? "#33201a" : C.steelD, fresh.some(d => !d.ok) ? C.signal : fresh.length ? C.ok : C.ink, 4);
      if (fire) { const f = calm ? .7 : .6 + Math.sin(clock / 90) * .1 + (fresh.length ? .5 : 0); rect(BIN_X + 14, y + 50, BIN_W - 28, 40, "#120806", C.ink, 2); g.save(); g.beginPath(); g.rect(BIN_X + 14, y + 50, BIN_W - 28, 40); g.clip(); glow(BIN_X + BIN_W / 2, y + 96, 96, "#ff6a1f", f); g.restore(); glow(BIN_X + BIN_W / 2, y + 74, 150, "#a83a10", f * .3); }
      g.fillStyle = C.ink; g.fillRect(BIN_X + 8, y - 5, BIN_W - 16, 10);
      text(b.label, BIN_X + BIN_W / 2, y + 29, 27, C.paper);
      text(mine.length ? String(mine.length) : "0", BIN_X + BIN_W / 2, y + 73, 40, mine.length ? C.sodium : "#71807a");
    });
  }
  function flights(t) {
    for (const d of docs) {
      const s = at(d, t), [x1, y1] = target(d);
      if (s === "fly") { const p = (t - d.leave) / FLY, x = lerp(MX + MW + 14, x1, p), y = lerp(444, y1, p * p) - Math.sin(p * 3.14) * 64; sheet(d, x, y, .95, d.bin === null ? p * 7 : Math.sin(p * 3) * .25); tag(d.label, x, y - 48); }
      else if (s === "done" && d.bin === null) sheet(d, x1, y1, .75, 1.2 + d.i, C.signal);
    }
    const landed = docs.filter(d => at(d, t) === "done").sort((a, b) => a.leave - b.leave); let run = 0; for (const d of landed) run = d.ok ? run + 1 : 0;
    if (run > 1) { const age = t - landed.at(-1).leave - FLY; rect(MX + 18, 566, MW - 36, 34, "#0b1a16", C.ink, 3); text(`${run} z rzędu`, MX + MW / 2, 584, 26 + 12 * clamp(1 - age / 260), C.sodium); }
  }
  function light() {
    const f = calm ? 1 : clock % 9000 < 90 ? .55 : 1, lamps = owned.has("lamps");
    g.save(); g.globalCompositeOperation = "multiply"; g.fillStyle = alarm ? "#7a4a42" : lamps ? "#ccccc0" : "#a6b0a9"; g.fillRect(-left, -top, W + 2 * left, H + top); g.restore();
    for (const x of lamps ? [170, 525, 860] : [525]) {
      const c = g.createLinearGradient(0, 175, 0, 660); c.addColorStop(0, alarm ? "#ff5a3c66" : "#ffb04a66"); c.addColorStop(1, "transparent");
      g.save(); g.globalCompositeOperation = "lighter"; g.globalAlpha = f * (alarm && !calm ? .5 + Math.sin(clock / 160) * .4 : .75); g.fillStyle = c; g.beginPath(); g.moveTo(x - 26, 188); g.lineTo(x + 26, 188); g.lineTo(x + 230, 670); g.lineTo(x - 230, 670); g.fill(); g.restore();
      glow(x, 190, 70, alarm ? C.signal : C.sodium, .5 * f);
    }
  }
  function sparks(dt) {
    bolts = bolts.filter(b => (b.age += dt) < b.life);
    for (const b of bolts) { const p = b.age / b.life; if (p < 0) continue; const x = lerp(b.x, W + left - 30, p * p), y = lerp(b.y, -top, p * p) - Math.sin(p * 3.14) * b.up; glow(x, y, 26, C.sodium, .9); g.fillStyle = "#fff0cf"; g.fillRect(x - 3, y - 3, 6, 6); }
  }

  function draw(dt = 0) {
    const t = time;
    room(); gallery(); wallClock();
    for (const id of ["fan", "tapes", "radio", "reactor"]) if (owned.has(id)) PARTS[id]();
    g.fillStyle = C.ink; g.fillRect(523, 160, 4, 14); g.beginPath(); g.moveTo(495, 188); g.lineTo(512, 172); g.lineTo(538, 172); g.lineTo(555, 188); g.fill();
    if (owned.has("lamps")) PARTS.lamps();
    light(); belt(t); machine(t); drawBins(t); if (owned.has("cat")) PARTS.cat(); flights(t); sparks(dt);
  }
  function sounds(from, to) {
    let run = 0;
    for (const d of [...docs].sort((a, b) => a.leave - b.leave)) {
      const land = d.leave + FLY; if (land > to) break;
      run = d.ok ? run + 1 : 0;
      if (land > from) Sound.play(d.ok ? "hit" : "wrong", run);
    }
    if (docs.some(d => d.bin === null && d.leave > from && d.leave <= to)) Sound.play("boom");
  }
  function frame(now) {
    const dt = Math.min(now - last, 60); last = now; clock = now; crash = Math.max(0, crash - dt); party = Math.max(0, party - dt);
    if (speed) {
      const before = time; time = Math.min(end, time + dt * speed); sounds(before, time);
      if (time >= end) { speed = 0; if (first) { const done = first; first = null; setTimeout(done, 60); } }
      onTick();
    }
    draw(dt); requestAnimationFrame(frame);
  }
  new ResizeObserver(resize).observe(canvas); resize(); requestAnimationFrame(frame);

  return {
    show(map, waiting) { bins = Object.entries(map).map(([id, label]) => ({ id, label })); docs = waiting.map((d, i) => ({ ...d, i, enter: 1e9, leave: 1e9 })); steps = []; time = end = speed = 0; first = null; },
    play(map, events, trace) { bins = Object.entries(map).map(([id, label]) => ({ id, label })); layout(events, trace); time = 0; speed = 1; return new Promise(done => { first = done; }); },
    seek(t) { speed = 0; time = clamp(t / end) * end; onTick(); },
    move(dir) { const next = dir > 0 ? steps.find(s => s.t > time + 1) : steps.findLast(s => s.t < time - 1); if (next) this.seek(next.t); },
    toggle() { if (!speed && time >= end) time = 0; speed = speed ? 0 : 1; onTick(); },
    faster() { if (speed) speed = 5; },
    // The moment the first wrong document was decided.
    crime() { const d = docs.find(o => !o.ok); if (!d) return null; const mine = steps.filter(s => s.t <= d.leave); return mine.length ? mine.at(-1).t : null; },
    get step() { return time >= end ? undefined : steps.findLast(s => s.t <= time); },
    get time() { return time; }, get end() { return end; }, get moving() { return speed > 0; },
    marks() { return docs.map(d => ({ at: d.leave / end, ok: d.ok })); },
    ontick(fn) { onTick = fn; },
    explode() { crash = 2600; Sound.play("boom"); },
    celebrate(count) { party = 2600; bolts = Array.from({ length: calm ? 0 : count }, (_, i) => ({ x: MX + 60 + Math.random() * 80, y: 360, up: 60 + Math.random() * 160, age: -i * 45, life: 900 })); },
    decorate(ids, levels, now) { owned = new Set(ids); fixed = levels; here = now; },
    alarm(on) { alarm = on; },
    // Shop picture: the part itself, cut out of the hall.
    picture(id, target) {
      const [x, y, w] = { lamps: [80, 150, 180], fan: [2, 200, 220], tapes: [204, 178, 200], cat: [0, 580, 180], radio: [610, 250, 190], reactor: [560, 570, 280] }[id], main = g;
      target.width = 300; target.height = 200; g = target.getContext("2d"); g.scale(300 / w, 300 / w); g.translate(-x, -y);
      if (id === "lamps") { g.fillStyle = "#ffb04a55"; g.beginPath(); g.moveTo(146, 190); g.lineTo(194, 190); g.lineTo(240, 290); g.lineTo(100, 290); g.fill(); }
      if (id === "cat") { g.fillStyle = C.oil; g.fillRect(0, 560, 200, 200); }
      PARTS[id](); g = main;
    },
  };
})();
