"use strict";
// How the city looks. Everything is drawn in code: ground, night light, buildings, cars, people and rain.
// The order matters: things on the street are painted as if by day, then `shade` lays the night over them,
// and only lamps, headlights and neon take it away. Whatever shines by itself is drawn after that.
const CityArt = ({ g, T, W, H, tile, cam, buildings, lamps, hash, sign, calm }) => {
  const TAU = Math.PI * 2, LAMP = "255,164,72", HEAD = "255,238,200";
  let view = null, clock = 0, dark = false;

  const sheet = (w, h, paint) => { const c = document.createElement("canvas"); c.width = Math.ceil(w); c.height = Math.ceil(h); paint?.(c.getContext("2d"), c); return c; };
  const cache = new Map(), once = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
  const mix = (hex, to, k) => { const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16), at = s => Math.round((a >> s & 255) * (1 - k) + (b >> s & 255) * k); return `rgb(${at(16)},${at(8)},${at(0)})`; };
  const rgb = hex => { const n = parseInt(hex.slice(1), 16); return `${n >> 16},${n >> 8 & 255},${n & 255}`; };
  const seen = (x, y, r = 0) => Math.abs(x - cam.x) < view.reach.x + r && Math.abs(y - cam.y) < view.reach.y + r;

  /** A soft round light, painted once per colour. */
  function glow(c, x, y, r, color, a, squeeze = 1) {
    const img = once(`glow ${color}`, () => sheet(256, 256, q => { const p = q.createRadialGradient(128, 128, 0, 128, 128, 128); for (const [at, k] of [[0, 1], [.2, .72], [.45, .3], [.75, .07], [1, 0]]) p.addColorStop(at, `rgba(${color},${k})`); q.fillStyle = p; q.fillRect(0, 0, 256, 256); }));
    c.globalAlpha = Math.min(1, a); c.drawImage(img, x - r * squeeze, y - r, r * 2 * squeeze, r * 2); c.globalAlpha = 1;
  }

  // ---------- ground ----------
  const MANHOLES = [[13, 7.2], [27, 15.4], [3, 15], [8.2, 19], [33.4, 3], [16.2, 11.5], [24, 10.6]].map(([x, y]) => [x * T, y * T]);
  const TREES = Array.from({ length: 26 }, (_, i) => ({ x: (29.3 + hash(i) * 5.4) * T, y: (13.3 + hash(i + 50) * 3.4) * T, r: 30 + hash(i + 9) * 18, i })).filter(t => Math.hypot(t.x - 31.5 * T, t.y - 14.5 * T) > 130);
  const PUDDLES = Array.from({ length: 130 }, (_, i) => ({ x: hash(i * 3 + 1) * W * T, y: hash(i * 5 + 2) * H * T, r: 22 + hash(i) * 40, i })).filter(p => ["road", "walk"].includes(tile(Math.floor(p.x / T), Math.floor(p.y / T))) && [[-1, 0], [1, 0], [0, -1], [0, 1]].every(([a, b]) => !["build", "water"].includes(tile(Math.floor((p.x + a * p.r) / T), Math.floor((p.y + b * p.r) / T)))));
  for (const p of PUDDLES) {  // a smooth blob: curves through the middles of a wobbly ring of points
    const N = 9, ring = Array.from({ length: N }, (_, k) => { const a = k / N * TAU, r = p.r * (.6 + .4 * hash(p.i * 17 + k)); return [p.x + Math.cos(a) * r * 1.35, p.y + Math.sin(a) * r * .8]; }), half = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    p.path = new Path2D(); p.path.moveTo(...half(ring[N - 1], ring[0])); ring.forEach((q, k) => p.path.quadraticCurveTo(...q, ...half(q, ring[(k + 1) % N])));
  }

  function paintGround(c) {
    const speck = (x, y, n, seed, colors, size) => { for (let i = 0; i < n; i++) { c.fillStyle = colors[i % colors.length]; c.fillRect(x * T + hash(seed + i * 3.1 + x * 7 + y * 131) * T, y * T + hash(seed + i * 5.7 + x * 17 + y * 61) * T, size, size); } };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = tile(x, y), X = x * T, Y = y * T;
      c.fillStyle = { road: "#4d5557", walk: "#7b857e", water: "#1d3d4c", build: "#39443f", park: "#44704f" }[k]; c.fillRect(X, Y, T, T);
      if (k === "road") {
        speck(x, y, 70, 3, ["#5a6365", "#434a4c", "#61696a"], 2);
        if (hash(x * 9 + y * 77) > .8) { c.fillStyle = "#42494b"; c.fillRect(X + 14, Y + 20, 44 + hash(x) * 30, 30 + hash(y) * 34); }
        if (hash(x * 19 + y * 7) > .72) { c.strokeStyle = "#373d3f"; c.lineWidth = 1.6; c.beginPath(); c.moveTo(X + hash(x + y) * T, Y); for (let i = 1; i < 6; i++) c.lineTo(X + hash(x * 3 + y + i) * T, Y + i * 19); c.stroke(); }
      }
      if (k === "walk") {
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const n = hash(x * 41 + y * 23 + i * 7 + j * 3); c.fillStyle = n > .5 ? `rgba(255,255,255,${(n - .5) * .13})` : `rgba(0,0,0,${(.5 - n) * .2})`; c.fillRect(X + i * 32 + 1, Y + j * 32 + 1, 30, 30); }
        c.strokeStyle = "#5f6963"; c.lineWidth = 1.5; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) c.strokeRect(X + i * 32, Y + j * 32, 32, 32);
      }
      if (k === "water") { c.lineWidth = 2; for (let i = 0; i < 7; i++) { c.strokeStyle = i % 2 ? "#2c5668" : "#16323f"; const a = X + hash(x * 7 + y * 3 + i) * 60, b = Y + hash(x + y * 19 + i) * 92; c.beginPath(); c.moveTo(a, b); c.quadraticCurveTo(a + 12, b - 5, a + 24, b); c.quadraticCurveTo(a + 34, b + 4, a + 44, b); c.stroke(); } }
      if (k === "park") speck(x, y, 90, 8, ["#4d7d59", "#3b6346", "#578a60"], 3);
    }
    // Edges: a kerb by the road, a stone quay by the water.
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = tile(x, y), other = tile(x + dx, y + dy), strip = (size, color, out = 0) => { c.fillStyle = color; const a = dx > 0 ? x * T + T - size + out : dx < 0 ? x * T - out : x * T, b = dy > 0 ? y * T + T - size + out : dy < 0 ? y * T - out : y * T; c.fillRect(a, b, dx ? size : T, dy ? size : T); };
      if (k === "walk" && other === "road") { strip(9, "#353c3d", 9); strip(7, "#a5aea6"); strip(2, "#4c5650", -7); }
      if (k !== "water" && k !== "build" && other === "water") { strip(20, "#0f2630", 20); strip(12, "#8f978f"); strip(3, "#565f59", -12); }
      if (k === "walk" && other === "build") strip(16, "#5a645e");
      if (k === "walk" && other === "park") strip(6, "#525c55");
    }
    const dash = (a, b, d, e) => { c.beginPath(); c.moveTo(a * T, b * T); c.lineTo(d * T, e * T); c.stroke(); }, NX = [3, 13, 27, 37], NY = [3, 11, 19];
    c.strokeStyle = "#d8b765"; c.lineWidth = 5; c.setLineDash([34, 30]); c.globalAlpha = .7;
    for (const x of NX) for (let j = 0; j < 2; j++) dash(x, NY[j] + 1.4, x, NY[j + 1] - 1.4);
    for (const y of NY) { dash(4.4, y, 11.6, y); dash(28.4, y, 35.6, y); } dash(14.4, 11, 25.6, 11);
    c.setLineDash([]); c.fillStyle = "#dcd8c6";
    for (const x of NX) for (const y of NY) for (let i = 0; i < 6; i++) for (const s of [-1.3, 1.06]) {
      c.globalAlpha = .45 + .35 * hash(x * 3 + y + i + s); c.fillRect((x - .92 + i * .31) * T, (y + s) * T, 17, 23); c.fillRect((x + s) * T, (y - .92 + i * .31) * T, 23, 17);
    }
    c.globalAlpha = 1;
    for (const y of [10 * T - 9, 12 * T - 5]) { c.fillStyle = "#8d968f"; c.fillRect(14 * T, y, 12 * T, 14); c.fillStyle = "#4b5650"; for (let x = 14 * T; x < 26 * T; x += 32) c.fillRect(x, y + 3, 5, 8); }
    for (const [x, y] of MANHOLES) { c.fillStyle = "#2f3637"; c.beginPath(); c.arc(x, y, 17, 0, TAU); c.fill(); c.strokeStyle = "#6a7475"; c.lineWidth = 2.5; c.stroke(); for (let i = -2; i < 3; i++) { c.beginPath(); c.moveTo(x - 9, y + i * 5); c.lineTo(x + 9, y + i * 5); c.stroke(); } }
    c.strokeStyle = "#8f9382"; c.lineWidth = 22; c.beginPath(); c.arc(31.5 * T, 14.5 * T, 104, 0, TAU); c.stroke();
  }

  // ---------- a frame ----------
  /** Clears the screen and moves to world coordinates. `v`: {dpr, w, h, s, x, y}, x and y being where the camera looks at. */
  function begin(v, time, blackout) {
    view = v; view.reach = { x: v.w / v.s * .75 + 60, y: v.h / v.s * .6 + 60 }; clock = time; dark = blackout;
    g.setTransform(v.dpr, 0, 0, v.dpr, 0, 0); g.fillStyle = "#070d13"; g.fillRect(0, 0, v.w, v.h); world();
    g.drawImage(once("ground", () => sheet(W * T, H * T, paintGround)), 0, 0);
  }
  function world() { g.setTransform(view.dpr * view.s, 0, 0, view.dpr * view.s, view.dpr * (view.x - cam.x * view.s), view.dpr * (view.y - cam.y * view.s)); }

  const lit = i => !dark && (hash(i * 31) < .9 || hash(Math.floor(clock * 11) + i) > .35);  // one lamp in ten is on its way out
  const neon = b => !dark && hash(Math.floor(clock * 9) + b.id * 50) > .02;
  const NEONS = buildings.filter(b => b.name).map(b => ({ b, color: rgb(b.hue), at: [[b.x + b.w / 2, b.y - 44], [b.x + b.w / 2, b.y + b.h + 44], [b.x - 44, b.y + b.h / 2], [b.x + b.w + 44, b.y + b.h / 2]] }));

  /** The area a car lights up. Rays stop at walls, so a beam does not go through a house. */
  function cone(c, car, len, wide, rays) {
    const x = car.x + Math.cos(car.a) * 27, y = car.y + Math.sin(car.a) * 27;
    c.beginPath(); c.moveTo(car.x + Math.cos(car.a - .42) * 27, car.y + Math.sin(car.a - .42) * 27);
    for (let i = 0; i <= rays; i++) {
      const a = car.a - wide + 2 * wide * i / rays, dx = Math.cos(a), dy = Math.sin(a); let d = 24;
      while (d < len && tile(Math.floor((x + dx * d) / T), Math.floor((y + dy * d) / T)) !== "build") d += 14;
      c.lineTo(x + dx * Math.min(d + 8, len), y + dy * Math.min(d + 8, len));
    }
    c.lineTo(car.x + Math.cos(car.a + .42) * 27, car.y + Math.sin(car.a + .42) * 27); c.closePath();
    return [x, y];
  }
  function beam(c, car, len, wide, rays, a) {
    const [x, y] = cone(c, car, len, wide, rays), p = c.createRadialGradient(x, y, 0, x, y, len);
    p.addColorStop(0, `rgba(${HEAD},${a})`); p.addColorStop(.35, `rgba(${HEAD},${a * .55})`); p.addColorStop(1, `rgba(${HEAD},0)`); c.fillStyle = p; c.fill();
  }

  const buffer = sheet(8, 8), l = buffer.getContext("2d"), Q = 1 / 3;
  /** Lays the night over what is drawn so far. `spots`: [x, y, radius, "r,g,b", strength]. `cars`: those with lights on. */
  function shade(cars, spots) {
    const w = Math.ceil(view.w * Q), h = Math.ceil(view.h * Q); if (buffer.width !== w || buffer.height !== h) { buffer.width = w; buffer.height = h; }
    l.setTransform(1, 0, 0, 1, 0, 0); l.globalCompositeOperation = "source-over"; l.fillStyle = dark ? "#1a2233" : "#475c85"; l.fillRect(0, 0, w, h);
    l.setTransform(view.s * Q, 0, 0, view.s * Q, (view.x - cam.x * view.s) * Q, (view.y - cam.y * view.s) * Q); l.globalCompositeOperation = "lighter";
    lamps.forEach((p, i) => { if (lit(i) && seen(p.x, p.y, 330)) glow(l, p.x, p.y, 330, LAMP, .8); });
    for (const n of NEONS) if (neon(n.b)) for (const [x, y] of n.at) if (seen(x, y, 230)) glow(l, x, y, 230, n.color, .5);
    for (const [x, y, r, color, a] of spots) if (seen(x, y, r)) glow(l, x, y, r, color, a);
    for (const c of cars) if (seen(c.x, c.y, 300)) { beam(l, c, c.driven ? 520 : 300, c.driven ? .36 : .3, c.driven ? 30 : 12, c.driven ? .95 : .75); glow(l, c.x, c.y, 80, HEAD, .25); }
    g.setTransform(view.dpr, 0, 0, view.dpr, 0, 0); g.globalCompositeOperation = "multiply"; g.drawImage(buffer, 0, 0, view.w, view.h); g.globalCompositeOperation = "source-over"; world();
    wet(cars);
  }

  /** Puddles mirror lamps, neon and headlights. They lie on the ground, so they come before cars and people. */
  function puddles(cars) {
    for (const p of PUDDLES) if (seen(p.x, p.y, 80)) {
      g.save(); g.clip(p.path); g.fillStyle = "#39474f"; g.fillRect(p.x - 100, p.y - 70, 200, 140); g.globalCompositeOperation = "lighter";
      const wave = calm ? 0 : Math.sin(clock * 2.6 + p.i) * 4;
      const mirror = (x, y, color, a) => { const far = Math.hypot(x - p.x, y - p.y); if (far < 430) glow(g, p.x + (x - p.x) * .16 - (cam.x - p.x) * .05 + wave, p.y + (y - p.y) * .16 - (cam.y - p.y) * .05, p.r * 1.3, color, a * (1 - far / 430), .3); };
      lamps.forEach((q, i) => { if (lit(i)) mirror(q.x, q.y, "255,190,120", .6); });
      for (const n of NEONS) if (neon(n.b)) mirror(n.b.x + n.b.w / 2, n.b.y + n.b.h / 2, n.color, .85);
      for (const c of cars) mirror(c.x, c.y, HEAD, .35);
      g.restore();
    }
  }
  /** What else the rain adds: glints on the water, drops hitting the street, steam. */
  function wet(cars) {
    g.globalCompositeOperation = "lighter";
    for (let i = 0; i < 90; i++) {  // glints on the river
      const x = Math.floor(cam.x / 1800 + hash(i) - .5) * 1800 + hash(i) * 1800, y = Math.floor(cam.y / 1300 + hash(i + 90) - .5) * 1300 + hash(i + 90) * 1300;
      for (const [a, b] of [[x, y], [x + 1800, y], [x, y + 1300], [x + 1800, y + 1300]]) if (seen(a, b) && tile(Math.floor(a / T), Math.floor(b / T)) === "water" && tile(Math.floor((a + 34) / T), Math.floor(b / T)) === "water") { g.fillStyle = `rgba(120,170,190,${.1 + .12 * Math.sin((calm ? 0 : clock) * 1.4 + i)})`; g.fillRect(a, b + (calm ? 0 : Math.sin(clock + i) * 4), 18 + hash(i + 5) * 26, 2.5); }
    }
    if (!calm) {
      g.lineWidth = 1.4;
      for (let i = 0; i < 80; i++) {
        const age = clock * 1.9 + hash(i) * 9, n = Math.floor(age), t = age - n, near = (v, size, c) => c - size / 2 + ((v * size - c) % size + size) % size, x = near(hash(i * 7 + n * 13), 1900, cam.x), y = near(hash(i * 11 + n * 5), 1200, cam.y);
        if (["build"].includes(tile(Math.floor(x / T), Math.floor(y / T)))) continue;
        g.strokeStyle = `rgba(185,215,225,${.34 * (1 - t)})`; g.beginPath(); g.ellipse(x, y, 2 + t * 9, 1.6 + t * 7, 0, 0, TAU); g.stroke();
      }
      MANHOLES.forEach(([x, y], m) => { if (seen(x, y, 120)) for (let i = 0; i < 6; i++) { const t = (clock * .22 + i / 6 + m * .13) % 1; glow(g, x + Math.sin(t * 5 + m + i) * 12 + t * 34, y - t * 66, 16 + t * 46, "170,185,190", .2 * Math.sin(t * Math.PI)); } });
    }
    for (const c of cars) if (seen(c.x, c.y, 300)) beam(g, c, c.driven ? 420 : 230, c.driven ? .32 : .26, c.driven ? 24 : 8, .13);
    g.globalCompositeOperation = "source-over";
  }

  // ---------- things with height ----------
  const lift = (x, y, z) => { const k = 1 + z * .15; return [cam.x + (x - cam.x) * k, cam.y + (y - cam.y) * k]; };
  function quad(...p) { g.beginPath(); g.moveTo(...p[0]); for (const q of p.slice(1)) g.lineTo(...q); g.closePath(); }
  /** The walls the camera can see: [ax, ay, bx, by, light]. */
  function walls(x, y, w, h) {
    const x2 = x + w, y2 = y + h, out = [];
    if (cam.y > y2) out.push([x, y2, x2, y2, .1]); if (cam.y < y) out.push([x, y, x2, y, .3]); if (cam.x > x2) out.push([x2, y, x2, y2, .2]); if (cam.x < x) out.push([x, y, x, y2, .38]);
    return out;
  }
  /** A plain box, for chimneys, vents, booths and cabinets. Returns the middle of its top and the scale there. */
  function box(x, y, w, h, z0, z1, side, top) {
    for (const [ax, ay, bx, by, k] of walls(x, y, w, h)) { quad(lift(ax, ay, z0), lift(bx, by, z0), lift(bx, by, z1), lift(ax, ay, z1)); g.fillStyle = mix(side, "#000000", k); g.fill(); }
    const a = lift(x, y, z1), b = lift(x + w, y + h, z1); g.fillStyle = top; g.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 1 + z1 * .15];
  }

  const FACES = ["#4a3631", "#36433f", "#453f33", "#2c3c45", "#41383f"];
  function drawBuilding(b) {
    const x2 = b.x + b.w, y2 = b.y + b.h, face = FACES[b.id % FACES.length], warm = b.name ? mix(face, b.hue, .3) : mix(face, "#c98a4a", .28);
    for (const [ax, ay, bx, by, k] of walls(b.x, b.y, b.w, b.h)) {
      const on = (u, z) => lift(ax + (bx - ax) * u, ay + (by - ay) * u, z), low = on(.5, 0), high = on(.5, b.z), p = g.createLinearGradient(...low, ...high);
      p.addColorStop(0, dark ? "#10171a" : warm); p.addColorStop(.3, mix(face, "#000000", dark ? .7 : k)); p.addColorStop(1, mix(face, "#05090c", dark ? .85 : k + .3));
      quad(on(0, 0), on(1, 0), on(1, b.z), on(0, b.z)); g.fillStyle = p; g.fill();
      const n = Math.floor(Math.hypot(bx - ax, by - ay) / 40), rows = Math.round(b.z * 2.4);
      g.strokeStyle = "#0000003a"; g.lineWidth = 2; for (let r = 1; r < rows; r++) { g.beginPath(); g.moveTo(...on(0, b.z * r / rows)); g.lineTo(...on(1, b.z * r / rows)); g.stroke(); }
      for (let i = 0; i < n; i++) for (let r = 0; r < rows; r++) {
        const seed = b.id * 97 + i * 13 + r * 5 + ax, change = Math.floor(clock / 23 + hash(seed) * 9), h = hash(seed + change * (hash(seed + 1) > .8)), shop = b.name && !r;
        const u1 = (i + .2) / n, u2 = (i + .8) / n, z1 = b.z * (r + .24) / rows, z2 = b.z * (r + .8) / rows, color = dark ? "#0a1013" : shop ? mix(b.hue, "#fff1d0", .35) : h > .94 ? "#a9e4d9" : h > .8 ? "#f0b566" : h > .66 ? "#a87640" : "#121b1f";
        quad(on(u1, z1), on(u2, z1), on(u2, z2), on(u1, z2)); g.fillStyle = color; g.fill();
        if (!dark && !shop && h > .66 && h < .9) { quad(on(u1, z1), on((u1 + u2) / 2, z1), on((u1 + u2) / 2, z2), on(u1, z2)); g.fillStyle = "#0003"; g.fill(); }  // a curtain
      }
    }
    // Roof: gravel, a raised edge, vents, and on tall ones a mast.
    const a = lift(b.x, b.y, b.z), z = lift(x2, y2, b.z), w = z[0] - a[0], h = z[1] - a[1], k = w / b.w, roof = once(`roof ${b.id}`, () => sheet(b.w, b.h, q => {
      q.fillStyle = mix(face, "#1d2826", .72); q.fillRect(0, 0, b.w, b.h); for (let i = 0; i < b.w * b.h / 160; i++) { q.fillStyle = i % 2 ? "#ffffff0c" : "#00000026"; q.fillRect(hash(i + b.id) * b.w, hash(i * 3 + b.id) * b.h, 3, 3); }
      q.strokeStyle = "#0000002e"; q.lineWidth = 3; for (let y = 60; y < b.h; y += 60) { q.beginPath(); q.moveTo(0, y); q.lineTo(b.w, y); q.stroke(); }
      q.fillStyle = "#0004"; q.fillRect(10, 10, b.w - 20, 9); q.fillRect(10, 10, 9, b.h - 20);
      q.strokeStyle = mix(face, "#8fa39b", .4); q.lineWidth = 10; q.strokeRect(5, 5, b.w - 10, b.h - 10); q.strokeStyle = "#0005"; q.lineWidth = 1.5; q.strokeRect(11, 11, b.w - 22, b.h - 22);
      for (let i = 0; i < 2; i++) { q.fillStyle = "#6f8f9b22"; q.beginPath(); q.ellipse(b.w * (.25 + .5 * hash(b.id + i * 3)), b.h * (.2 + .6 * hash(b.id * 7 + i)), 34, 16, 0, 0, TAU); q.fill(); }
    }));
    g.drawImage(roof, a[0], a[1], w, h); if (dark) { g.fillStyle = "rgba(3,6,9,.6)"; g.fillRect(a[0], a[1], w, h); }
    for (let i = 0; i < 3; i++) {
      const edge = 26 + 20 * hash(b.id + i * 9), bw = 30, bh = 24, vx = i === 1 ? x2 - edge - bw : b.x + edge + (i === 2 ? b.w * .3 : 0), vy = i === 0 ? b.y + edge : y2 - edge - bh; if (b.h < 120 && i) continue;
      const [cx, cy, s] = box(vx, vy, bw, bh, b.z, b.z + .16, "#4d5a55", dark ? "#141b1c" : "#5d6b65"); g.save(); g.translate(cx, cy); g.scale(s, s); g.fillStyle = "#1a2221"; g.beginPath(); g.arc(0, 0, 9, 0, TAU); g.fill(); g.rotate(calm || dark ? 0 : clock * 5 + i); g.strokeStyle = "#7d8b84"; g.lineWidth = 2.5; g.beginPath(); g.moveTo(-8, 0); g.lineTo(8, 0); g.moveTo(0, -8); g.lineTo(0, 8); g.stroke(); g.restore();
    }
    if (b.z >= 2.4) { const p = [x2 - 24, b.y + 24], from = lift(...p, b.z), to = lift(...p, b.z + 1.1); g.strokeStyle = "#8b9a93"; g.lineWidth = 3; g.beginPath(); g.moveTo(...from); g.lineTo(...to); g.stroke(); if (!dark && clock * .8 % 1 < .5) { g.globalCompositeOperation = "lighter"; glow(g, ...to, 26, "255,70,50", .9); g.globalCompositeOperation = "source-over"; } }
    if (b.name === "ZAKŁAD 9") smokestack(b);
    if (b.name) {
      const size = Math.min(w / (b.name.length * .46), h * .5, 84 * k), text = once(`neon ${b.name}`, () => tubes(b.name, b.hue)), s = size / 100, on = neon(b);
      g.globalAlpha = on ? 1 : .22; g.drawImage(text, a[0] + w / 2 - text.width * s / 2, a[1] + h / 2 - text.height * s / 2, text.width * s, text.height * s);
      if (on) { g.globalCompositeOperation = "lighter"; g.globalAlpha = .08; g.drawImage(text, a[0] + w / 2 - text.width * s / 2, a[1] + h / 2 - text.height * s / 2, text.width * s, text.height * s); g.globalCompositeOperation = "source-over"; } g.globalAlpha = 1;
    }
  }
  /** A neon sign: a wide glow, a coloured tube and a nearly white core. */
  const tubes = (text, hue) => sheet(text.length * 50 + 160, 220, (q, c) => {
    q.font = `700 100px ${sign}`; q.textAlign = "center"; q.textBaseline = "middle"; q.lineJoin = "round"; const x = c.width / 2, y = 112;
    q.shadowColor = hue; q.fillStyle = hue; q.lineWidth = 2; for (const blur of [54, 26]) { q.shadowBlur = blur; q.globalAlpha = .75; q.fillText(text, x, y); }
    q.shadowBlur = 0; q.globalAlpha = 1; q.lineWidth = 5; q.strokeStyle = mix(hue, "#000000", .25); q.strokeText(text, x, y); q.fillStyle = hue; q.fillText(text, x, y); q.lineWidth = 1.6; q.strokeStyle = mix(hue, "#ffffff", .7); q.strokeText(text, x, y);
  });
  function smokestack(b) {
    const x = b.x + b.w - 78, y = b.y + 30, [cx, cy, s] = box(x, y, 44, 44, b.z, b.z + 1.3, "#6a4438", "#2a1d19"); g.fillStyle = "#0b0807"; g.beginPath(); g.arc(cx, cy, 14 * s, 0, TAU); g.fill();
    for (let i = 0; i < 9; i++) { const t = ((calm ? 0 : clock * .09) + i / 9) % 1, [px, py] = lift(x + 22 + t * 130, y + 22 - t * 60, b.z + 1.3 + t * 1.6); glow(g, px, py, 26 + t * 95, "150,158,162", .8 * Math.sin(Math.min(1, t * 1.15) * Math.PI)); }
  }
  /** Lamp posts, and tree tops that turn see-through over the player. */
  function drawTall(me) {
    lamps.forEach((p, i) => {
      if (!seen(p.x, p.y, 60)) return; const head = lift(p.x + p.dx * 26, p.y + p.dy * 26, .8), top = lift(p.x, p.y, .8);
      g.strokeStyle = "#0b1112"; g.lineWidth = 5; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(...top); g.lineTo(...head); g.stroke(); g.fillStyle = "#0b1112"; g.beginPath(); g.arc(p.x, p.y, 6, 0, TAU); g.arc(...head, 8, 0, TAU); g.fill();
      if (lit(i)) { g.globalCompositeOperation = "lighter"; glow(g, ...head, 46, LAMP, .75); g.fillStyle = "#ffe9c0"; g.beginPath(); g.arc(...head, 4.5, 0, TAU); g.fill(); g.globalCompositeOperation = "source-over"; }
    });
    for (const t of TREES) if (seen(t.x, t.y, 60)) {
      const img = once(`tree ${t.i % 4}`, () => sheet(140, 140, q => { for (let i = 0; i < 26; i++) { const a = hash(i + t.i) * TAU, r = 44 * Math.sqrt(hash(i * 3 + t.i)); q.fillStyle = ["#12241b", "#1a3325", "#234430", "#2d553b"][Math.floor(i / 7)]; q.beginPath(); q.arc(70 + Math.cos(a) * r - i * .3, 70 + Math.sin(a) * r - i * .3, 21 - i * .35, 0, TAU); q.fill(); } }));
      const sway = calm ? 0 : Math.sin(clock * 1.1 + t.i) * 2.5, [x, y] = lift(t.x + sway, t.y, .5), size = t.r * 3; g.globalAlpha = (Math.hypot(t.x - me.x, t.y - me.y) < 75 ? .3 : .96) * (dark ? .7 : 1); g.drawImage(img, x - size / 2, y - size / 2, size, size); g.globalAlpha = 1;
    }
  }

  // ---------- cars and people ----------
  const KINDS = ["sedan", "kombi", "van", "sedan", "coupe", "sedan"];
  const kindOf = c => c.patrol ? "patrol" : { "Kombi K.": "kombi", Kurier: "van", Widmo: "coupe" }[c.name] || KINDS[Math.floor(hash(c.id * 7) * KINDS.length)];
  const carSheet = (kind, color) => sheet(256, 160, q => {
    q.scale(3.4, 3.4); q.translate(256 / 6.8, 160 / 6.8); const van = kind === "van", low = kind === "coupe", R = (x, y, w, h, r, fill) => { q.fillStyle = fill; q.beginPath(); q.roundRect(x, y, w, h, r); q.fill(); };
    for (const [x, y] of [[-20, -15.5], [11, -15.5], [-20, 11.5], [11, 11.5]]) R(x, y, 11, 4, 1.5, "#0b0f0e");
    const paint = q.createLinearGradient(0, -14, 0, 14); for (const [at, c] of [[0, mix(color, "#000000", .45)], [.16, mix(color, "#ffffff", .25)], [.5, color], [.84, mix(color, "#000000", .12)], [1, mix(color, "#000000", .55)]]) paint.addColorStop(at, c);
    q.fillStyle = paint; q.beginPath(); if (van) q.roundRect(-30, -14, 60, 28, [4, 8, 8, 4]); else q.roundRect(-30, -13.5, 60, 27, low ? [9, 13, 13, 9] : [7, 10, 10, 7]); q.fill();
    q.strokeStyle = "#0006"; q.lineWidth = .8; q.stroke();
    if (kind === "patrol") { R(-10, -13.5, 17, 27, 0, "#cfd6d4"); }
    const front = van ? 15 : low ? 8 : 10, back = { sedan: -17, patrol: -17, kombi: -26, van: -28, coupe: -18 }[kind], half = van ? 12 : 10.5;
    const glass = q.createLinearGradient(front - 9, -10, front + 3, 10); glass.addColorStop(0, "#1b2b33"); glass.addColorStop(.5, "#5f7f8c"); glass.addColorStop(.62, "#22343d"); glass.addColorStop(1, "#111c22");
    q.fillStyle = glass; q.beginPath(); q.moveTo(front - 7, -half + 1.5); q.lineTo(front + 2, -half - .5); q.quadraticCurveTo(front + 5, 0, front + 2, half + .5); q.lineTo(front - 7, half - 1.5); q.fill();
    if (!van) { q.fillStyle = "#16232a"; q.beginPath(); q.moveTo(back + 5, -half + 2); q.lineTo(back, -half + .5); q.quadraticCurveTo(back - 2, 0, back, half - .5); q.lineTo(back + 5, half - 2); q.fill(); for (const s of [-1, 1]) R(back + 5, s > 0 ? half - 1.2 : -half - .6, front - back - 13, 1.9, .6, "#16232a"); }
    const roof = q.createLinearGradient(0, -half, 0, half); roof.addColorStop(0, mix(color, "#ffffff", .32)); roof.addColorStop(.55, mix(color, "#ffffff", .06)); roof.addColorStop(1, mix(color, "#000000", .22));
    R(back + 5, -half + 1.5, front - 12 - back, half * 2 - 3, 3, roof);
    if (van) for (let x = back + 9; x < front - 12; x += 7) R(x, -half + 3, 1.2, half * 2 - 6, 0, "#0002"); if (kind === "kombi") for (const s of [-8, 6.8]) R(back + 7, s, front - 17 - back, 1.2, .6, "#0006");
    if (low) for (const s of [-3.6, 1.6]) R(-29, s, 58, 2, 0, "#23201c88");
    q.strokeStyle = "#0000004a"; q.lineWidth = .7; for (const s of [-5.5, 5.5]) { q.beginPath(); q.moveTo(front + 6, s); q.lineTo(27, s * .85); q.stroke(); }
    for (const s of [-1, 1]) { R(front - 4, s > 0 ? 13 : -16, 3.5, 3, 1, mix(color, "#000000", .35)); R(26, s > 0 ? 6 : -12, 4, 6, 2, "#e9e2cc"); R(-30, s > 0 ? 5.5 : -12, 3, 6.5, 1, "#7d2018"); }
  });
  function drawCar(c) {
    if (!seen(c.x, c.y, 60)) return;
    g.save(); g.translate(c.x, c.y); g.fillStyle = "#0006"; g.save(); g.translate(5, 6); g.rotate(c.a); g.beginPath(); g.roundRect(-32, -16, 64, 32, 10); g.fill(); g.restore(); g.rotate(c.a);
    g.drawImage(once(`car ${kindOf(c)} ${c.color}`, () => carSheet(kindOf(c), c.color)), -256 / 6.8, -160 / 6.8, 256 / 3.4, 160 / 3.4);
    if (c.hp < 70) { g.strokeStyle = "#0b100ebb"; g.lineWidth = 1.6; g.beginPath(); g.moveTo(14, -13); g.lineTo(20, -3); g.lineTo(13, 4); g.moveTo(-24, 12); g.lineTo(-14, 6); g.stroke(); }
    if (c.hp < 40) { g.fillStyle = "#0b100ecc"; g.fillRect(19, -13, 11, 13); }
    g.restore();
  }
  /** The parts of a car that shine: lamps, brakes, the horn flash and the siren. */
  function shine(c, on) {
    if (!seen(c.x, c.y, 200)) return;
    const cos = Math.cos(c.a), sin = Math.sin(c.a), put = (x, y, r, color, a) => glow(g, c.x + cos * x - sin * y, c.y + sin * x + cos * y, r, color, a); g.globalCompositeOperation = "lighter";
    if (on) { for (const y of c.hp < 40 ? [9] : [-9, 9]) put(29, y, 15, HEAD, 1); for (const y of [-9, 9]) put(-30, y, c.brake > clock ? 34 : 13, "255,58,38", c.brake > clock ? 1 : .8); }
    if (c.flash > clock && Math.floor(clock * 8) % 2) for (const y of [-9, 9]) put(30, y, 46, "255,214,130", 1);
    if (c.patrol && c.hp > 0) { const f = calm || Math.floor(clock * 7) % 2; put(-1, -6, f ? 60 : 14, "255,60,45", 1); put(-1, 6, f ? 14 : 60, "70,150,255", 1); }
    g.globalCompositeOperation = "source-over";
  }
  function drawPerson(p, color, umbrella = false) {
    if (!seen(p.x, p.y, 40)) return;
    g.save(); g.translate(p.x, p.y); g.fillStyle = "#0006"; g.beginPath(); g.ellipse(5, 6, umbrella ? 21 : 11, umbrella ? 21 : 13, 0, 0, TAU); g.fill(); g.rotate(p.a);
    const s = Math.sin(p.pace || 0) * 6, coat = mix(color, "#ffffff", .18);
    g.fillStyle = "#1a2120"; g.beginPath(); g.ellipse(2 + s, -5, 7, 3.4, 0, 0, TAU); g.ellipse(2 - s, 5, 7, 3.4, 0, 0, TAU); g.fill();
    g.fillStyle = mix(color, "#000000", .3); g.beginPath(); g.ellipse(-s * .6, -11, 5.5, 3.2, 0, 0, TAU); g.ellipse(s * .6, 11, 5.5, 3.2, 0, 0, TAU); g.fill();
    g.fillStyle = coat; g.beginPath(); g.ellipse(0, 0, 7.5, 12, 0, 0, TAU); g.fill(); g.fillStyle = "#3b2f28"; g.beginPath(); g.arc(0, 0, 6, 0, TAU); g.fill(); g.fillStyle = "#d9b797"; g.beginPath(); g.arc(2.2, 0, 4.4, 0, TAU); g.fill();
    if (umbrella) {
      g.rotate(.3); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, b = (i + 1) / 8 * TAU; g.fillStyle = mix(umbrella, i % 2 ? "#000000" : "#ffffff", i % 2 ? .28 : .1); g.beginPath(); g.moveTo(5, 0); g.lineTo(5 + Math.cos(a) * 20, Math.sin(a) * 20); g.quadraticCurveTo(5 + Math.cos((a + b) / 2) * 17, Math.sin((a + b) / 2) * 17, 5 + Math.cos(b) * 20, Math.sin(b) * 20); g.fill(); }
      g.fillStyle = "#e8e2d0"; g.beginPath(); g.arc(5, 0, 1.8, 0, TAU); g.fill();
    }
    g.restore();
  }

  // ---------- over the picture ----------
  /** Rain in front of the camera, darker corners, film grain, and the siren's colour at the edges. */
  function finish(wind, alarm) {
    const { dpr, w, h } = view, storm = 1 + Math.min(1, Math.hypot(wind.x, wind.y) / 570) * .9; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!calm) for (const [count, len, speed, a, thick] of [[70, 20, 800, .16, 1], [26, 46, 1500, .15, 1.8]]) {
      const lean = -3 - wind.x * .02 * len / 20, fall = len - wind.y * .012 * len / 20; g.strokeStyle = `rgba(185,210,220,${a})`; g.lineWidth = thick; g.beginPath();
      for (let i = 0; i < count * storm; i++) { const x = ((hash(i + len) * w * 1.3 - clock * (90 + wind.x * .5)) % w + w) % w, y = ((hash(i + 200 + len) * h + clock * (speed * (1 + .3 * hash(i + 7)) - wind.y * .5)) % h + h) % h; g.moveTo(x, y); g.lineTo(x + lean, y + fall); } g.stroke();
    }
    const corner = (key, color, a) => { g.globalAlpha = a; g.drawImage(once(key, () => sheet(320, 200, q => { q.scale(1, .625); const p = q.createRadialGradient(160, 160, 90, 160, 160, 218); p.addColorStop(0, `rgba(${color},0)`); p.addColorStop(1, `rgba(${color},1)`); q.fillStyle = p; q.fillRect(0, 0, 320, 320); })), 0, 0, w, h); g.globalAlpha = 1; };
    corner("dusk", "2,5,10", .42); if (alarm) corner(calm || Math.floor(clock * 3.5) % 2 ? "red" : "blue", calm || Math.floor(clock * 3.5) % 2 ? "255,60,45" : "60,130,255", .16);
    const grain = once("grain", () => sheet(180, 180, q => { const d = q.createImageData(180, 180); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() * 255; d.data[i + 3] = 9; } q.putImageData(d, 0, 0); })), shift = calm ? 0 : Math.floor(clock * 14);
    for (let x = -hash(shift) * 180; x < w; x += 180) for (let y = -hash(shift + 9) * 180; y < h; y += 180) g.drawImage(grain, x, y);
  }

  return { PUDDLES, begin, puddles, shade, glow, lift, box, drawBuilding, drawTall, drawCar, shine, drawPerson, finish, sheet };
};
