"use strict";
// The factory hall: draws the belt, the machine and the bins, and replays the events the Python engine reported.
const Factory = (() => {
  const canvas = document.getElementById("factory"), g = canvas.getContext("2d");
  const W = 1000, H = 600, FLOOR = 520, BELT = 430, MX = 430, MW = 190, BIN_X = 800;
  const C = { ink: "#22313a", wall: "#f6e7c8", wall2: "#ecd6aa", floor: "#c9793f", floorD: "#a85f2c", teal: "#1f7a80", tealD: "#155a60",
    sun: "#f5a623", red: "#d9482b", green: "#3c8c40", paper: "#fffdf7", grey: "#8b979c" };
  const KINDS = { invoice: ["#f5a623", "zł"], contract: ["#1f7a80", "§"], receipt: ["#3c8c40", "≡"], spam: ["#d9482b", "!"], pizza: ["#e0702f", "◔"],
    photo: ["#7a5ba8", "☺"], chunk: ["#3f77b5", "¶"], email: ["#3f77b5", "@"], poison: ["#7b2f6b", "☠"] };
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let bins = [], docs = [], sparks = [], owned = new Set(), clock = 0, last = 0, playing = null, shake = 0, smoke = 0, left = 0, top = 0;

  function resize() {
    // Fit the 1000x600 scene to the element, keep the floor at the bottom and let the wall fill the rest.
    const r = Math.min(devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight, s = Math.min(w / W, h / H);
    if (!s) return;
    canvas.width = w * r; canvas.height = h * r;
    left = (w - W * s) / 2 / s; top = (h - H * s) / s;
    g.setTransform(s * r, 0, 0, s * r, left * s * r, top * s * r);
  }
  const lerp = (a, b, t) => a + (b - a) * t, clamp = t => Math.max(0, Math.min(1, t)), ease = t => 1 - (1 - t) ** 3;
  function box(x, y, w, h, r, fill, line = 4) {
    g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill();
    if (line) { g.lineWidth = line; g.strokeStyle = C.ink; g.stroke(); }
  }
  function disc(x, y, r, fill, line = 4) {
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = fill; g.fill();
    if (line) { g.lineWidth = line; g.strokeStyle = C.ink; g.stroke(); }
  }
  function text(s, x, y, size, color = C.ink, align = "center", weight = 700) {
    g.font = `${weight} ${size}px ui-rounded, "SF Pro Rounded", Nunito, system-ui, sans-serif`;
    g.textAlign = align; g.textBaseline = "middle"; g.fillStyle = color; g.fillText(s, x, y);
  }

  function hall() {
    const wide = W + 2 * left;
    g.fillStyle = C.wall; g.fillRect(-left, -top, wide, FLOOR + top);
    g.fillStyle = C.wall2;
    for (let y = 60 - 92 * Math.ceil(top / 92), odd = 0; y < FLOOR; y += 46, odd ^= 1) for (let x = odd * 90 - 60 - 180 * Math.ceil(left / 180); x < W + left; x += 180) if (Math.abs(x * 7 + y * 3) % 5 < 2) g.fillRect(x, y, 64, 20);
    box(60, 60, 170, 120, 8, "#9fd4d6"); disc(185, 100, 19, "#fff3cf", 0);
    g.fillStyle = "#5e9ea1"; g.beginPath(); g.moveTo(62, 178); g.lineTo(62, 150); g.lineTo(110, 122); g.lineTo(150, 156); g.lineTo(190, 132); g.lineTo(228, 160); g.lineTo(228, 178); g.fill();
    g.strokeStyle = C.ink; g.lineWidth = 4; g.beginPath(); g.moveTo(145, 60); g.lineTo(145, 180); g.stroke();
    g.fillStyle = C.floor; g.fillRect(-left, FLOOR, wide, H - FLOOR); g.fillStyle = C.floorD; for (let x = -40 - 120 * Math.ceil(left / 120); x < W + left; x += 120) g.fillRect(x + 30, FLOOR + 38, 60, 6);
    g.fillStyle = C.ink; g.fillRect(-left, FLOOR - 2, wide, 4);
    decor();
  }
  function decor() {
    if (owned.has("neon")) { g.save(); g.shadowColor = C.red; g.shadowBlur = calm ? 14 : 14 + 8 * Math.sin(clock / 300); text("PYTHON", 690, 60, 40, C.red); g.restore(); }
    if (owned.has("rocket")) { g.save(); g.translate(330, 175 + (calm ? 0 : Math.sin(clock / 500) * 5)); box(-17, -52, 34, 80, 17, C.paper); disc(0, -20, 8, "#9fd4d6"); g.fillStyle = C.red; g.beginPath(); g.moveTo(-17, 8); g.lineTo(-33, 36); g.lineTo(33, 36); g.lineTo(17, 8); g.closePath(); g.fill(); g.stroke(); g.restore(); }
    if (owned.has("plant")) { for (const a of [-1, -.5, 0, .5, 1]) { g.save(); g.translate(690, 480); g.rotate(a); g.beginPath(); g.ellipse(0, -46, 13, 40, 0, 0, 7); g.fillStyle = C.green; g.fill(); g.lineWidth = 4; g.strokeStyle = C.ink; g.stroke(); g.restore(); } box(664, 474, 52, 44, 6, C.red); }
    if (owned.has("coffee")) { box(268, 224, 74, 84, 8, C.red); box(282, 252, 46, 40, 4, C.ink, 0); box(294, 270, 22, 20, 3, C.paper, 0); g.fillStyle = C.ink; g.fillRect(248, 306, 114, 8); }
  }
  function floorPets() {
    if (owned.has("cat")) { const t = calm ? 0 : Math.sin(clock / 600) * 8; g.lineWidth = 8; g.strokeStyle = C.ink; g.beginPath(); g.moveTo(96, 566); g.quadraticCurveTo(66, 556, 72 + t, 524); g.stroke(); box(92, 536, 66, 36, 18, C.ink, 0); disc(158, 532, 19, C.ink, 0); g.beginPath(); g.moveTo(143, 522); g.lineTo(147, 503); g.lineTo(157, 516); g.lineTo(168, 503); g.lineTo(173, 522); g.fill(); disc(152, 531, 3, C.sun, 0); disc(165, 531, 3, C.sun, 0); }
    if (owned.has("robot")) { const x = calm ? 480 : 470 + Math.sin(clock / 1900) * 170; box(x - 32, 552, 64, 24, 12, C.grey); disc(x, 552, 7, C.green); }
  }
  function belt() {
    box(-20 - left, BELT, MX + 30 + left, 26, 13, C.ink, 0);
    const move = playing && !calm ? (clock / 6) % 40 : 0;
    g.fillStyle = "#53636c"; for (let x = -40 + move; x < MX; x += 40) g.fillRect(x, BELT + 5, 20, 5);
    for (let x = 30; x < MX; x += 92) { disc(x, BELT + 15, 9, C.grey, 3); g.fillStyle = C.ink; g.fillRect(x + 34, BELT + 26, 12, FLOOR - BELT - 26); }
  }
  function machine() {
    const j = shake > 0 && !calm ? (Math.random() - .5) * 9 : 0, busy = docs.some(d => d.state === "in");
    g.save(); g.translate(j, playing && busy && !calm ? Math.sin(clock / 45) * 1.5 : 0);
    box(MX + 124, 170, 30, 76, 5, C.grey); box(MX + 116, 160, 46, 18, 6, C.ink, 0);
    g.fillStyle = C.ink; g.fillRect(MX + 16, 505, 26, 15); g.fillRect(MX + MW - 42, 505, 26, 15);
    box(MX, 232, MW, 276, 22, C.teal, 5); box(MX + 5, 460, MW - 10, 43, 14, C.tealD, 0);
    box(MX - 20, 370, 34, 88, 8, C.sun, 5); box(MX + MW - 14, 290, 40, 60, 8, C.sun, 5);
    box(MX + 24, 296, 132, 128, 12, "#e2f3f1", 5);
    text(".py", MX + 60, 264, 25, "#fff");
    [C.red, C.sun, "#7ed07f"].forEach((c, i) => disc(MX + 108 + i * 24, 264, 8, (shake > 0 ? i === 0 : busy ? i === 1 : i === 2) ? c : C.tealD, 3));
    const inside = docs.filter(d => d.state === "in");
    if (!inside.length) { gear(MX + 72, 366, 27, clock / 900); gear(MX + 114, 344, 19, -clock / 640); }
    inside.forEach((d, i) => { const many = inside.length > 1; const x = MX + (many ? 46 + (i % 4) * 29 : 90), y = many ? 332 + (i >> 2) * 54 : 360; sheet(d, x, y, many ? .45 : 1, false); g.beginPath(); g.arc(x, y, many ? 13 : 46, -1.57, -1.57 + 6.28 * d.t); g.lineWidth = many ? 4 : 6; g.strokeStyle = C.sun; g.stroke(); });
    g.restore();
    if (smoke > 0 && !calm) for (let i = 0; i < 5; i++) { const p = (clock / 900 + i / 5) % 1; g.globalAlpha = (1 - p) * .7; disc(MX + 139 + Math.sin(i * 9 + p * 3) * 16, 150 - p * 100, 11 + p * 20, C.ink, 0); g.globalAlpha = 1; }
  }
  function gear(x, y, r, a) {
    if (calm || !playing) a = 0;
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = C.grey; for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.fillRect(-5, -r - 6, 10, 12); } g.restore(); disc(x, y, r, C.grey, 0); disc(x, y, r * .38, "#e2f3f1", 0);
  }
  const binY = i => bins.length === 1 ? 372 : lerp(92, 392, i / (bins.length - 1));
  function drawBins() {
    bins.forEach((b, i) => {
      const y = binY(i), dx = b.bad > 0 && !calm ? Math.sin(clock / 25) * 5 : 0;
      box(BIN_X + dx, y, 165, 108, 10, b.bad > 0 ? "#f3b29e" : b.good > 0 ? "#bfe3b4" : "#dcae6c", 5);
      box(BIN_X + 12 + dx, y - 9, 141, 18, 6, C.ink, 0);
      box(BIN_X + 12 + dx, y + 24, 141, 34, 5, C.paper, 3);
      text(b.label, BIN_X + 82 + dx, y + 42, b.label.length > 13 ? 15 : 18);
      text(b.count ? `${b.count}` : "–", BIN_X + 82 + dx, y + 81, 27);
    });
  }
  function sheet(d, x, y, size = 1, label = true, turn = 0) {
    const [color, sign] = KINDS[d.kind] || ["#8b979c", "•"];
    g.save(); g.translate(x, y); g.rotate(turn); g.scale(size, size);
    box(-24, -32, 48, 62, 5, C.paper); g.fillStyle = color; g.fillRect(-22, -30, 44, 15); text(sign, 0, 7, 26, color, "center", 800); g.restore();
    if (label) { g.font = '700 16px ui-rounded, "SF Pro Rounded", system-ui'; const w = g.measureText(d.label).width + 14; box(x - w / 2, y - 64, w, 24, 7, C.paper, 2.5); text(d.label, x, y - 51, 16); }
  }

  // Positions before a document enters the machine; labels alternate in height so neighbours stay readable.
  function drawQueue() {
    const queue = docs.filter(d => d.state === "wait");
    queue.slice().reverse().forEach(d => { const i = queue.indexOf(d); if (d.x > -60) { const up = i % 2 ? 26 : 0; if (up) { g.strokeStyle = C.ink; g.lineWidth = 2; g.beginPath(); g.moveTo(d.x, BELT - 62); g.lineTo(d.x, BELT - 88); g.stroke(); } sheet({ ...d, label: "" }, d.x, BELT - 31, 1, false); g.font = '700 16px ui-rounded, "SF Pro Rounded", system-ui'; const w = g.measureText(d.label).width + 14; box(d.x - w / 2, BELT - 94 - up, w, 24, 7, C.paper, 2.5); text(d.label, d.x, BELT - 81 - up, 16); } });
  }
  function step(dt) {
    shake -= dt; smoke -= dt; bins.forEach(b => { b.bad -= dt; b.good -= dt; });
    sparks = sparks.filter(s => (s.life -= dt) > 0);
    if (!playing) return;
    playing.t += dt * playing.speed;
    const U = playing.unit, LEAD = 700, FLY = 560;
    let waiting = 0;
    for (const d of docs) {
      const enter = LEAD + d.start * U, leave = LEAD + d.end * U, t = playing.t;
      if (t < enter) { d.state = "wait"; const slot = waiting++, target = MX - 52 - slot * 78; d.x = lerp(d.x ?? target, target, clamp(dt / 90)); if (enter - t < 160 && slot === 0) d.x = lerp(MX - 5, MX - 52, (enter - t) / 160); }
      else if (t < leave) { d.state = "in"; d.t = (t - enter) / (leave - enter); }
      else if (t < leave + FLY) { if (d.state !== "fly") { d.state = "fly"; if (d.bin === null) { shake = 420; smoke = 1500; Sound.play("boom"); } } d.t = clamp((t - leave) / FLY); }
      else if (d.state !== "done") land(d);
    }
    if (docs.every(d => d.state === "done")) { const done = playing.done; playing = null; setTimeout(done, 350); }
  }
  function land(d) {
    d.state = "done";
    const i = bins.findIndex(b => b.id === d.bin), x = i < 0 ? 706 : BIN_X + 82, y = i < 0 ? 500 : binY(i);
    if (i >= 0) { bins[i].count++; bins[i][d.ok ? "good" : "bad"] = 380; }
    d.rest = [x + (docs.indexOf(d) % 3) * 20 - 20, 508 + (docs.indexOf(d) % 2) * 20];
    if (d.ok) Sound.play("coin"); else if (i >= 0) Sound.play("wrong");
    sparks.push({ x, y: y - 24, life: 900, text: d.ok ? "✓" : "✗", color: d.ok ? C.green : C.red });
  }
  function flying() {
    for (const d of docs) {
      if (d.state === "fly") {
        const i = bins.findIndex(b => b.id === d.bin), x0 = MX + MW + 20, y0 = 320, x1 = i < 0 ? 706 : BIN_X + 82, y1 = i < 0 ? 510 : binY(i), t = d.t;
        sheet(d, lerp(x0, x1, t), lerp(y0, y1, t * t) - Math.sin(t * 3.14) * 70, .9, true, i < 0 ? t * 7 : Math.sin(t * 3) * .3);
      } else if (d.state === "done" && d.bin === null) sheet(d, d.rest[0], d.rest[1], .7, false, 1.3);
    }
    for (const s of sparks) { g.globalAlpha = clamp(s.life / 400); const y = s.y - (900 - s.life) / 18; disc(s.x, y, 19, s.color); text(s.text, s.x, y + 1, 22, "#fff"); g.globalAlpha = 1; }
  }
  function frame(now) {
    const dt = Math.min(now - last, 60); last = now; clock = now;
    step(dt); hall(); belt(); drawQueue(); machine(); drawBins(); flying(); floorPets();
    requestAnimationFrame(frame);
  }
  function setBins(map) { bins = Object.entries(map).map(([id, label]) => ({ id, label, count: 0, bad: 0, good: 0 })); }
  new ResizeObserver(resize).observe(canvas); resize(); requestAnimationFrame(frame);

  return {
    show(map, waiting) { playing = null; sparks = []; smoke = 0; setBins(map); docs = waiting.map((d, i) => ({ ...d, state: "wait", x: MX - 52 - i * 78 })); },
    play(map, events) {
      setBins(map); sparks = [];
      docs = events.map((e, i) => ({ ...e, state: "wait", x: MX - 52 - i * 78 }));
      const total = Math.max(...events.map(e => e.end));
      return new Promise(done => { playing = { t: 0, unit: Math.min(620, 5200 / total), speed: 1, done }; });
    },
    faster() { if (playing) playing.speed = 4; },
    explode() { shake = 600; smoke = 2500; Sound.play("boom"); },
    decorate(ids) { owned = new Set(ids); },
  };
})();
