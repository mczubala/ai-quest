"use strict";
// The city from above. Hacks the player deploys (city/<id>) change how the gate, the lights and the drones behave here.
const City = (() => {
  const T = 96, W = 40, H = 22, TAU = Math.PI * 2;
  const C = { soot: "#121b18", road: "#1c2523", walk: "#2c3a35", line: "#8a7a4d", sodium: "#ffb04a", signal: "#ff6a52", trace: "#8fd6c9", paper: "#e9dfc7", ok: "#a5cf7c", water: "#0b1a22", park: "#1d3226" };
  const SIGN = getComputedStyle(document.documentElement).getPropertyValue("--sign") || "sans-serif";
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canvas = $("streets"), g = canvas.getContext("2d");
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
  const hash = n => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
  const at = (x, y) => ({ x: x * T, y: y * T });

  // ---------- map ----------
  const NX = [3, 13, 27, 37], NY = [3, 11, 19];  // centres of the crossings, in tiles
  const buildings = [];
  const build = (x, y, w, h, z, name = "", hue = "") => buildings.push({ x: x * T + 6, y: y * T + 6, w: w * T - 12, h: h * T - 12, z, name, hue, id: buildings.length });
  build(5, 5, 3, 4, 1, "WARSZTAT", C.sodium); build(9, 5, 2, 2, 2.4, "BAR", C.signal); build(9, 7, 2, 2, 1.4);
  build(5, 13, 4, 4, 1.5, "ZAKŁAD 9", C.trace); build(10, 13, 1, 4, 3);
  build(15, 5, 2, 2, 1.8, "HOTEL", C.signal); build(15, 8, 2, 1, 1); build(15, 13, 2, 4, 2.6, "PORT", C.trace);
  build(23, 5, 2, 4, 3.2, "BANK", C.ok); build(23, 13, 2, 2, 2, "KINO", C.signal); build(23, 16, 2, 1, 1.2);
  build(29, 5, 2, 4, 2.2, "SERWIS", C.sodium); build(32, 5, 3, 2, 3.4, "ORA", C.trace); build(32, 8, 3, 1, 1.3);
  const between = (v, a, b) => v >= a && v <= b;
  function kind(x, y) {
    if (x <= 0 || y <= 0 || x >= W - 1 || y >= H - 1) return "water";
    const bridge = between(y, 10, 11) && between(x, 14, 25);
    if (between(x, 18, 21) && !bridge) return "water";
    if (between(y, 2, 19) && NX.some(n => x === n || x === n - 1)) return "road";
    if (NY.some(n => y === n || y === n - 1) && (between(x, 2, 13) || between(x, 26, 37))) return "road";
    if (bridge) return "road";
    if (between(x, 29, 34) && between(y, 13, 16)) return "park";
    if (buildings.some(b => x * T + 48 > b.x && x * T + 48 < b.x + b.w && y * T + 48 > b.y && y * T + 48 < b.y + b.h)) return "build";
    return "walk";
  }
  const map = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => kind(x, y)));
  const gate = { x: 18, y: 10, open: 0, want: 0 };
  const tile = (x, y) => map[y]?.[x] ?? "water";
  const solid = (x, y) => ["water", "build"].includes(tile(x, y)) || (x === gate.x && between(y, 10, 11) && gate.open < .9);

  const DOORS = {
    bench: { ...at(6.5, 9.45), text: "wejdź do Warsztatu" }, hall: { ...at(7, 12.5), text: "wejdź do Zakładu 9" },
  };
  // One phone and one device per hack, in the order of the hacks.
  const JOBS = [
    { phone: at(11.5, 9.5), device: at(17.5, 9.5), spot: at(18.5, 11), name: "skrzynka bramy" },
    { phone: at(25.5, 12.5), device: at(28.5, 9.5), spot: at(27, 11), name: "szafka świateł" },
    { phone: at(35.5, 9.5), device: at(31.5, 14.5), spot: at(32, 11), name: "nadajnik dronów" },
  ];
  const TAPES = [[8.5, 6.5], [1.5, 1.5], [15.5, 2.5], [9.5, 14.5], [16.5, 19.5], [22.5, 1.5], [31.5, 6.5], [38.5, 4.5], [33.5, 15.5], [22.5, 19.5]].map(([x, y]) => at(x, y));
  const CARS = [{ name: "Kombi K.", max: 430, acc: 430, color: "#c98a3a" }, { name: "Kurier", max: 490, acc: 520, color: "#7fb7ab" }, { name: "Widmo", max: 570, acc: 660, color: "#e4dcc8" }];

  // ---------- state ----------
  let data = null, clock = 0, last = 0, looping = false, keys = new Set(), panel = false, talk = null, cine = null, answered = false, moved = false, busy = false, banner = null;
  const me = { x: 6.5 * T, y: 9.5 * T, a: 0, car: null, vx: 0, vy: 0 };
  const cam = { x: me.x, y: me.y, s: 1 };
  const heat = { level: 0, lost: 0, held: 0, seen: 0, patrols: [], flow: null, flowAt: 0 };
  let cars = [], traffic = [], peds = [], sparks = [];
  const done = i => !!data?.hacks[i]?.done;
  const current = () => data ? data.hacks.findIndex((h, i) => h.id === data.current && JOBS[i]) : -1;

  // ---------- movement ----------
  /** Pushes a circle out of walls. Returns the wall normal, or null. */
  function pushOut(p, r) {
    let hit = null;
    for (let y = Math.floor((p.y - r) / T); y <= (p.y + r) / T; y++) for (let x = Math.floor((p.x - r) / T); x <= (p.x + r) / T; x++) {
      if (!solid(x, y)) continue;
      const nx = clamp(p.x, x * T, x * T + T), ny = clamp(p.y, y * T, y * T + T), dx = p.x - nx, dy = p.y - ny, d = Math.hypot(dx, dy);
      if (d >= r) continue;
      if (d < .01) { p.x = p.px ?? p.x; p.y = p.py ?? p.y; hit = { x: 0, y: 0 }; continue; }
      p.x += dx / d * (r - d); p.y += dy / d * (r - d); hit = { x: dx / d, y: dy / d };
    }
    return hit;
  }
  function drive(c, dt, gas, steer, hand) {
    const cos = Math.cos(c.a), sin = Math.sin(c.a);
    let f = c.vx * cos + c.vy * sin, s = -c.vx * sin + c.vy * cos;
    f += gas * c.acc * (gas * f < 0 ? 2.2 : gas < 0 ? .6 : 1) * dt;
    f *= Math.exp(-(gas ? .25 : .9) * dt - (hand ? 1.4 * dt : 0)); s *= Math.exp(-(hand ? 1.3 : 6.5) * dt);
    f = clamp(f, -c.max * .4, c.max);
    c.a += steer * (hand ? 3.6 : 2.9) * clamp(f / 190, -1, 1) * dt;
    c.vx = f * cos - s * sin; c.vy = f * sin + s * cos; c.f = f; c.slip = Math.abs(s);
    const steps = Math.ceil(Math.hypot(c.vx, c.vy) * dt / 20) || 1;
    for (let i = 0; i < steps; i++) { c.x += c.vx * dt / steps; c.y += c.vy * dt / steps; walls(c); }
  }
  function walls(c) {
    for (const k of [-1, 1]) {
      const ox = Math.cos(c.a) * 15 * k, oy = Math.sin(c.a) * 15 * k, p = { x: c.x + ox, y: c.y + oy, px: c.x - c.vx * .03 + ox, py: c.y - c.vy * .03 + oy }, n = pushOut(p, 17);
      if (!n) continue;
      c.x = p.x - ox; c.y = p.y - oy;
      const into = (c.vx || 0) * n.x + (c.vy || 0) * n.y;
      if (into < 0) { c.vx -= into * 1.25 * n.x; c.vy -= into * 1.25 * n.y; if (into < -140) bump(p, -into); }
    }
  }
  function bump(p, force) {
    if (force > 160 && clock - bumpAt > .25) { bumpAt = clock; Sound.play("wrong"); }
    if (!calm) for (let i = 0; i < 7; i++) sparks.push({ x: p.x, y: p.y, vx: (hash(clock * 99 + i) - .5) * 300, vy: (hash(clock * 71 + i) - .5) * 300, t: .4 });
  }
  let bumpAt = 0;
  function collide(list) {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d >= 42 || d < .01) continue;
      const nx = dx / d, ny = dy / d, gap = 42 - d;
      a.x -= nx * gap / 2; a.y -= ny * gap / 2; b.x += nx * gap / 2; b.y += ny * gap / 2;
      const rel = ((b.vx || 0) - (a.vx || 0)) * nx + ((b.vy || 0) - (a.vy || 0)) * ny;
      if (rel < 0) { a.vx += rel * .6 * nx; a.vy += rel * .6 * ny; b.vx -= rel * .6 * nx; b.vy -= rel * .6 * ny; if (rel < -120) bump({ x: a.x + dx / 2, y: a.y + dy / 2 }, -rel); }
      walls(a); walls(b);
    }
  }

  // ---------- traffic ----------
  const node = ([i, j]) => ({ x: NX[i] * T, y: NY[j] * T });
  function exits([i, j]) {
    const out = [];
    if (j > 0) out.push([i, j - 1]); if (j < 2) out.push([i, j + 1]);
    for (const k of [i - 1, i + 1]) if (k >= 0 && k <= 3) if (Math.min(i, k) !== 1 || (j === 1 && gate.open > .9)) out.push([k, j]);
    return out;
  }
  function lane(a, b) {
    const p = node(a), q = node(b), d = dist(p, q), x = (q.x - p.x) / d, y = (q.y - p.y) / d, off = 46;
    return { start: { x: p.x + x * 112 - y * off, y: p.y + y * 112 + x * off }, end: { x: q.x - x * 118 - y * off, y: q.y - y * 118 + x * off }, a: Math.atan2(y, x), axis: x ? "east" : "north" };
  }
  const same = (a, b) => a[0] === b[0] && a[1] === b[1];
  const PAINT = ["#5d6f77", "#7a4b42", "#4f6656", "#8a8270", "#454f66", "#6d5a72"];
  function spawnTraffic(far = false) {
    for (let tries = 0; tries < 40; tries++) {
      const from = [Math.floor(Math.random() * 4), Math.floor(Math.random() * 3)], opts = exits(from), to = opts[Math.floor(Math.random() * opts.length)], l = lane(from, to), k = Math.random();
      const c = { x: l.start.x + (l.end.x - l.start.x) * k, y: l.start.y + (l.end.y - l.start.y) * k, a: l.a, vx: 0, vy: 0, v: 90, from, to, phase: 0, wait: 0, max: 440, acc: 440, name: "cudze auto", color: PAINT[Math.floor(Math.random() * PAINT.length)] };
      if ((far && dist(c, me) < 900) || [...traffic, ...cars].some(o => dist(o, c) < 110)) continue;
      return c;
    }
    return null;
  }
  const lights = {};  // "i,j" -> axis with green
  let lightAt = 0;
  function switchLights() {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
      const key = `${i},${j}`;
      if (i === 2 && j === 1) {  // this crossing runs the player's code
        if (!done(1)) { lights[key] = "east"; continue; }
        const queue = axis => traffic.filter(c => same(c.to, [i, j]) && !c.phase && c.v < 25 && lane(c.from, c.to).axis === axis).length;
        lights[key] = queue("north") >= queue("east") ? "north" : "east";
        if (!queue("north") && !queue("east")) lights[key] = Math.floor(clock / 4) % 2 ? "north" : "east";
      } else lights[key] = (Math.floor(clock / 5) + i + j) % 2 ? "north" : "east";
    }
  }
  function moveTraffic(c, dt, others) {
    const l = lane(c.from, c.to), goal = c.phase ? l.start : l.end;
    const red = !c.phase && lights[c.to.join()] !== l.axis && dist(c, goal) < 34;
    if (!red && dist(c, goal) < 28) {
      if (c.phase) c.phase = 0;
      else { const next = exits(c.to).filter(n => !same(n, c.from)), pick = (next.length ? next : [c.from])[Math.floor(Math.random() * (next.length || 1))]; c.from = c.to; c.to = pick; c.phase = 1; }
      return;
    }
    const want = Math.atan2(goal.y - c.y, goal.x - c.x);
    c.a += clamp(turn(c.a, want), -4 * dt, 4 * dt);
    const ahead = others.some(o => { if (o === c) return false; const d = dist(o, c); return d < 82 && Math.abs(turn(c.a, Math.atan2(o.y - c.y, o.x - c.x))) < .5; });
    const top = red || (ahead && c.wait < 5) ? 0 : c.phase ? 95 : 165;
    c.wait = ahead && !red ? c.wait + dt : Math.max(0, c.wait - dt * 4);
    c.v += clamp(top - c.v, -420 * dt, 170 * dt);
    c.vx *= Math.exp(-4 * dt); c.vy *= Math.exp(-4 * dt);  // what is left of a bump
    c.x += (Math.cos(c.a) * c.v + c.vx) * dt; c.y += (Math.sin(c.a) * c.v + c.vy) * dt; walls(c);
  }

  // ---------- pursuit ----------
  function flowField() {
    const dx = [1, -1, 0, 0], dy = [0, 0, 1, -1], d = new Int16Array(W * H).fill(-1), start = [Math.floor(me.x / T), Math.floor(me.y / T)], q = [start];
    d[start[1] * W + start[0]] = 0;
    for (let i = 0; i < q.length; i++) { const [x, y] = q[i]; for (let k = 0; k < 4; k++) { const nx = x + dx[k], ny = y + dy[k]; if (nx < 0 || ny < 0 || nx >= W || ny >= H || solid(nx, ny) || d[ny * W + nx] >= 0) continue; d[ny * W + nx] = d[y * W + x] + 1; q.push([nx, ny]); } }
    return d;
  }
  function clear(a, b) {
    const n = Math.ceil(dist(a, b) / 40);
    for (let i = 1; i < n; i++) if (tile(Math.floor((a.x + (b.x - a.x) * i / n) / T), Math.floor((a.y + (b.y - a.y) * i / n) / T)) === "build") return false;
    return true;
  }
  function startChase(level) {
    heat.level = clamp(level, 1, 3); heat.held = 0; heat.lost = -8; heat.flow = flowField();  // below zero: they are still on their way
    const spots = [];
    for (let y = 1; y < H; y++) for (let x = 1; x < W; x++) if (tile(x, y) === "road" && between(heat.flow[y * W + x], 13, 19)) spots.push([x, y]);
    while (heat.patrols.length < heat.level && spots.length) { const [x, y] = spots.splice(Math.floor(Math.random() * spots.length), 1)[0]; heat.patrols.push({ x: x * T + 48, y: y * T + 48, a: Math.random() * TAU, vx: 0, vy: 0, max: 395, acc: 330, stuck: 0, back: 0, color: "#1a2233", patrol: true }); }
    Sound.play("boom");
  }
  function endChase() { heat.level = 0; heat.patrols = []; heat.held = heat.seen = 0; }
  function movePatrol(p, dt) {
    const near = dist(p, me) < 260 && clear(p, me); let goal = me;
    if (!near) {
      const x = Math.floor(p.x / T), y = Math.floor(p.y / T); let best = heat.flow[y * W + x] < 0 ? 999 : heat.flow[y * W + x];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = heat.flow[(y + dy) * W + x + dx]; if (v >= 0 && v < best) { best = v; goal = { x: (x + dx) * T + 48, y: (y + dy) * T + 48 }; } }
    }
    const off = turn(p.a, Math.atan2(goal.y - p.y, goal.x - p.x));
    if (p.back > 0) { p.back -= dt; drive(p, dt, -1, -Math.sign(off), false); return; }
    drive(p, dt, Math.abs(off) > 1.2 && p.f > 120 ? -.6 : near && dist(p, me) < 60 ? 0 : 1, clamp(off * 2.6, -1, 1), Math.abs(off) > 1);
    p.stuck = Math.abs(p.f) < 25 && dist(p, me) > 70 ? p.stuck + dt : 0;
    if (p.stuck > .9) { p.stuck = 0; p.back = .7; }
  }
  const SIGHT = 165;
  const DRONES = [at(27, 3), at(37, 3), at(32, 11), at(37, 19)].map((c, i) => ({ c, x: c.x, y: c.y, k: i * 1.7 }));
  function chase(dt) {
    for (const d of DRONES) { d.k += dt * .55; d.x = d.c.x + Math.cos(d.k) * 150; d.y = d.c.y + Math.sin(d.k) * 150; }
    if (!heat.level) {
      const spotted = !done(2) && gate.open > .9 && DRONES.some(d => dist(d, me) < SIGHT);
      heat.seen = clamp(heat.seen + (spotted ? dt : -dt), 0, 2);
      if (heat.seen >= 1.5) { heat.seen = 0; startChase(1); shout("Dron wziął Cię za kogoś innego. Uciekaj."); }
      return;
    }
    if (clock - heat.flowAt > .3) { heat.flow = flowField(); heat.flowAt = clock; }
    heat.patrols.forEach(p => movePatrol(p, dt));
    const seen = heat.patrols.some(p => dist(p, me) < 500 && clear(p, me));
    heat.lost = seen ? 0 : heat.lost + dt;
    if (heat.lost > need()) { endChase(); shout("Zgubieni. Możesz wracać do roboty.", true); Sound.play("power"); return; }
    const speed = me.car ? Math.abs(me.car.f || 0) : 0, close = heat.patrols.some(p => dist(p, me) < 66);
    heat.held = close && speed < 60 ? heat.held + dt : Math.max(0, heat.held - dt * 2);
    if (heat.held > 1.4) caught();
  }
  const need = () => done(2) ? 4 : 6;
  async function caught() {
    endChase(); me.car = null; Object.assign(me, at(6.5, 9.5)); parkMine(); keys.clear();
    try { const { coins } = await api("city-caught"); if (coins) { data.coins += coins; countTo(data.coins); } shout(`Złapali Cię. ${coins ? `Tracisz ${-coins} kWh i budzisz` : "Budzisz"} się pod Warsztatem.`); } catch (err) { shout(err.message); }
  }

  // ---------- player ----------
  function parkMine() {
    const best = CARS[data.hacks.every(h => h.done) ? 2 : data.hacks.filter(h => h.done).length >= 2 ? 1 : 0];
    cars = cars.filter(c => !c.mine || c === me.car);
    if (!cars.some(c => c.mine)) cars.push({ ...best, mine: true, x: 7.6 * T, y: 9.8 * T, a: Math.PI, vx: 0, vy: 0, f: 0 });
    return best;
  }
  function movePlayer(dt) {
    const on = (...k) => k.some(x => keys.has(x)) ? 1 : 0, up = on("KeyW", "ArrowUp") - on("KeyS", "ArrowDown"), side = on("KeyD", "ArrowRight") - on("KeyA", "ArrowLeft");
    if (up || side) moved = true;
    if (me.car) { drive(me.car, dt, up, side, keys.has("Space")); me.x = me.car.x; me.y = me.car.y; me.a = me.car.a; return; }
    if (!up && !side) { me.pace = 0; return; }
    const d = Math.hypot(up, side), v = 175; me.a = Math.atan2(-up, side); me.pace = (me.pace || 0) + dt * 9;
    me.px = me.x; me.py = me.y; me.x += side / d * v * dt; me.y -= up / d * v * dt; pushOut(me, 13);
  }
  /** What E does right now: { text, act } or null. */
  function option() {
    if (!data || panel || talk || cine) return null;
    if (me.car) return Math.abs(me.car.f || 0) < 90 ? { text: "wysiądź", act: leave } : null;
    const i = current(), job = JOBS[i];
    const near = p => dist(p, me) < 74, calmOnly = act => heat.level ? () => shout("Najpierw zgub pościg.") : act;
    if (job && !answered && near(job.phone)) return { text: "odbierz telefon", act: calmOnly(() => { answered = true; speak(data.hacks[i].call, "Głos w słuchawce"); }) };
    if (job && answered && near(job.device)) return { text: `podłącz się: ${job.name}`, act: calmOnly(() => openPanel(i)) };
    for (const [k, p] of Object.entries(DOORS)) if (near(p)) return { text: p.text, act: calmOnly(() => k === "bench" ? Bench.show() : $("go-hall").click()) };
    const car = [...cars, ...traffic].filter(c => dist(c, me) < 72).sort((a, b) => dist(a, me) - dist(b, me))[0];
    if (car) return { text: car.mine ? `wsiądź: ${car.name}` : "zabierz auto", act: () => enter(car) };
    const old = JOBS.findIndex((j, k) => done(k) && near(j.device));
    if (old >= 0) return { text: "obejrzyj swój kod", act: calmOnly(() => openPanel(old)) };
    return null;
  }
  function enter(car) {
    if (traffic.includes(car)) { traffic.splice(traffic.indexOf(car), 1); cars.push(car); car.vx = Math.cos(car.a) * car.v; car.vy = Math.sin(car.a) * car.v; }
    me.car = car; moved = false; Sound.play("power");
  }
  function leave() {
    const c = me.car; me.car = null; c.vx = c.vy = c.f = 0;
    for (const side of [-1, 1]) for (const k of [40, 60]) { const p = { x: c.x + Math.sin(c.a) * k * side, y: c.y - Math.cos(c.a) * k * side }; if (!solid(Math.floor(p.x / T), Math.floor(p.y / T))) { me.x = p.x; me.y = p.y; pushOut(me, 13); return; } }
  }
  function pickTapes() {
    TAPES.forEach((p, i) => {
      if (data.cassettes.includes(i) || dist(p, me) > 46) return;
      data.cassettes.push(i); Sound.play("hit", data.cassettes.length);
      api("city-cassette", { number: i }).then(r => { data.coins += r.coins; countTo(data.coins); shout(`Kaseta ${data.cassettes.length} z ${data.cassette_count}. Zyskujesz ${r.coins} kWh.`, true); }).catch(() => {});
    });
  }

  // ---------- step ----------
  const RINGS = [[4, 4, 11, 9], [4, 12, 11, 17], [14, 4, 17, 9], [14, 12, 17, 17], [22, 4, 25, 9], [22, 12, 25, 17], [28, 4, 35, 9], [28, 12, 35, 17]];
  function movePed(p, dt) {
    const [x1, y1, x2, y2] = RINGS[p.ring], pts = [[x1, y1], [x2, y1], [x2, y2], [x1, y2]].map(([x, y]) => at(x + .5, y + .5)), goal = pts[p.i];
    const threat = [me.car, ...heat.patrols].find(c => c && Math.abs(c.f || 0) > 60 && dist(c, p) < 95);
    if (threat) { const a = Math.atan2(p.y - threat.y, p.x - threat.x); p.a = a; p.x += Math.cos(a) * 330 * dt; p.y += Math.sin(a) * 330 * dt; p.pace += dt * 16; }
    else { p.a = Math.atan2(goal.y - p.y, goal.x - p.x); p.x += Math.cos(p.a) * 48 * dt; p.y += Math.sin(p.a) * 48 * dt; p.pace += dt * 6; if (dist(p, goal) < 12) p.i = (p.i + p.dir + 4) % 4; }
    pushOut(p, 10);
  }
  function step(dt) {
    clock += dt;
    if (!data) return;
    gate.want = done(0) ? 1 : 0; gate.open = clamp(gate.open + (gate.want ? dt * .8 : -1), 0, 1);
    if (clock - lightAt > 1.5) { lightAt = clock; switchLights(); }
    const paused = panel || talk || cine, others = [...traffic, ...cars, ...heat.patrols, ...(me.car ? [] : [me])];
    traffic.forEach(c => moveTraffic(c, dt, others));
    traffic = traffic.filter(c => c.wait < 9 || dist(c, me) < 1000);
    if (traffic.length < 17) { const c = spawnTraffic(clock > 1); if (c) traffic.push(c); }
    peds.forEach(p => movePed(p, dt));
    if (!paused) { movePlayer(dt); chase(dt); pickTapes(); }
    cars.forEach(c => { if (c !== me.car && (c.vx || c.vy)) drive(c, dt, 0, 0, true); });
    collide([...cars, ...traffic, ...heat.patrols]);
    if (me.car) { me.x = me.car.x; me.y = me.car.y; }
    sparks = sparks.filter(s => (s.t -= dt) > 0); sparks.forEach(s => { s.x += s.vx * dt; s.y += s.vy * dt; });
    if (cine && (cine.t -= dt) <= 0) { const then = cine.then; cine = null; then(); }
    if (banner && clock > banner.until) banner = null;
    const speed = me.car ? Math.hypot(me.car.vx, me.car.vy) : 0;
    const aim = cine || (panel ? panel.spot : { x: me.x + (me.car?.vx || 0) * .35, y: me.y + (me.car?.vy || 0) * .35 }), k = 1 - Math.exp(-(cine || panel ? 3 : 6) * dt);
    cam.x += (aim.x - cam.x) * k; cam.y += (aim.y - cam.y) * k; cam.s += ((panel ? .8 : 1.12 - .3 * speed / 570) - cam.s) * (1 - Math.exp(-2 * dt));
  }

  // ---------- drawing ----------
  let ground = null;
  function paintGround() {
    ground = document.createElement("canvas"); ground.width = W * T; ground.height = H * T;
    const c = ground.getContext("2d");
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = tile(x, y); c.fillStyle = { road: C.road, walk: C.walk, water: C.water, build: "#17211e", park: C.park }[k]; c.fillRect(x * T, y * T, T, T);
      if (k === "walk") { c.strokeStyle = "#24302c"; c.lineWidth = 2; for (const [dx, dy] of [[0, 0], [48, 0], [0, 48], [48, 48]]) c.strokeRect(x * T + dx, y * T + dy, 48, 48); }
      if (k === "road") { c.fillStyle = "#222c29"; for (let i = 0; i < 9; i++) c.fillRect(x * T + hash(x * 31 + y * 17 + i) * 92, y * T + hash(x * 13 + y * 41 + i) * 92, 3, 2); }
      if (k === "water") { c.strokeStyle = "#123040"; c.lineWidth = 2; for (let i = 0; i < 3; i++) { const wx = x * T + hash(x * 7 + y * 3 + i) * 60, wy = y * T + hash(x + y * 19 + i) * 90; c.beginPath(); c.moveTo(wx, wy); c.lineTo(wx + 30, wy); c.stroke(); } }
      for (const [dx, dy, a] of [[1, 0, 0], [-1, 0, 1], [0, 1, 2], [0, -1, 3]]) if (k === "walk" && tile(x + dx, y + dy) === "road") { c.fillStyle = "#4a5a52"; c.fillRect(x * T + (a === 0 ? T - 5 : 0), y * T + (a === 2 ? T - 5 : 0), a < 2 ? 5 : T, a < 2 ? T : 5); }
    }
    c.strokeStyle = C.line; c.lineWidth = 4; c.setLineDash([34, 30]); c.globalAlpha = .6;
    const dash = (a, b, d, e) => { c.beginPath(); c.moveTo(a * T, b * T); c.lineTo(d * T, e * T); c.stroke(); };
    for (const x of NX) for (let j = 0; j < 2; j++) dash(x, NY[j] + 1.4, x, NY[j + 1] - 1.4);
    for (const y of NY) { dash(4.4, y, 11.6, y); dash(28.4, y, 35.6, y); } dash(14.4, 11, 25.6, 11);
    c.setLineDash([]); c.fillStyle = "#b9b39c"; c.globalAlpha = .3;
    for (const x of NX) for (const y of NY) for (let i = 0; i < 6; i++) for (const s of [-1.28, 1.08]) { c.fillRect((x - .9 + i * .31) * T, (y + s) * T, 15, 20); c.fillRect((x + s) * T, (y - .9 + i * .31) * T, 20, 15); }
    c.globalAlpha = 1; c.fillStyle = "#3a4a43"; c.fillRect(14 * T, 10 * T - 10, 12 * T, 12); c.fillRect(14 * T, 12 * T - 2, 12 * T, 12);
    for (let i = 0; i < 22; i++) { const x = (29.3 + hash(i) * 5.4) * T, y = (13.3 + hash(i + 50) * 3.4) * T; if (Math.hypot(x - 31.5 * T, y - 14.5 * T) < 120) continue; c.fillStyle = "#264634"; c.beginPath(); c.arc(x, y, 24 + hash(i + 9) * 16, 0, TAU); c.fill(); c.fillStyle = "#315a42"; c.beginPath(); c.arc(x - 6, y - 7, 13, 0, TAU); c.fill(); }
    c.globalCompositeOperation = "lighter";
    for (const [x1, y1, x2, y2] of RINGS) for (const [x, y] of [[x1, y1], [x2, y1], [x2, y2], [x1, y2], [(x1 + x2) / 2, y1], [(x1 + x2) / 2, y2]]) glow(c, (x + .5) * T, (y + .5) * T, 240, "255,160,60", .3);
  }
  function glow(c, x, y, r, rgb, a) { const p = c.createRadialGradient(x, y, 0, x, y, r); p.addColorStop(0, `rgba(${rgb},${a})`); p.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = p; c.fillRect(x - r, y - r, r * 2, r * 2); }
  const lift = (x, y, z) => { const k = 1 + z * .15; return [cam.x + (x - cam.x) * k, cam.y + (y - cam.y) * k]; };
  function quad(...p) { g.beginPath(); g.moveTo(...p[0]); for (const q of p.slice(1)) g.lineTo(...q); g.closePath(); }
  function drawBuilding(b) {
    const x2 = b.x + b.w, y2 = b.y + b.h, sides = [];
    if (cam.y > y2) sides.push([b.x, y2, x2, y2, "#22302b"]); if (cam.y < b.y) sides.push([b.x, b.y, x2, b.y, "#1b2723"]);
    if (cam.x > x2) sides.push([x2, b.y, x2, y2, "#1e2b27"]); if (cam.x < b.x) sides.push([b.x, b.y, b.x, y2, "#182320"]);
    for (const [ax, ay, bx, by, shade] of sides) {
      quad(lift(ax, ay, 0), lift(bx, by, 0), lift(bx, by, b.z), lift(ax, ay, b.z)); g.fillStyle = shade; g.fill();
      const n = Math.floor(Math.hypot(bx - ax, by - ay) / 46), rows = Math.round(b.z * 2);
      for (let i = 0; i < n; i++) for (let r = 0; r < rows; r++) {
        const h = hash(b.id * 97 + i * 13 + r * 5 + ax); if (h < .55) continue;
        const u1 = (i + .25) / n, u2 = (i + .72) / n, z1 = b.z * (r + .3) / rows, z2 = b.z * (r + .72) / rows, on = (u, z) => lift(ax + (bx - ax) * u, ay + (by - ay) * u, z);
        quad(on(u1, z1), on(u2, z1), on(u2, z2), on(u1, z2)); g.fillStyle = h > .93 ? "#8fd6c9" : h > .75 ? "#d99a4e" : "#5b4a2f"; g.fill();
      }
    }
    const r = [lift(b.x, b.y, b.z), lift(x2, b.y, b.z), lift(x2, y2, b.z), lift(b.x, y2, b.z)], w = r[1][0] - r[0][0], h = r[2][1] - r[1][1];
    quad(...r); g.fillStyle = "#25332e"; g.fill(); g.strokeStyle = "#3b4e46"; g.lineWidth = 5; g.stroke();
    g.fillStyle = "#1c2824"; for (let i = 0; i < 3; i++) g.fillRect(r[0][0] + w * (.12 + .3 * hash(b.id + i)), r[0][1] + h * (.1 + .7 * hash(b.id * 3 + i)), 26 + 16 * hash(i + b.id), 22);
    if (b.name) {
      const size = Math.min(w / (b.name.length * .46), h * .5, 84), mx = r[0][0] + w / 2, my = r[0][1] + h / 2, on = hash(Math.floor(clock * 9) + b.id * 50) > .02;
      g.font = `700 ${size}px ${SIGN}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = b.hue; g.globalAlpha = on ? 1 : .35; g.shadowColor = b.hue; g.shadowBlur = 26; g.fillText(b.name, mx, my); g.shadowBlur = 0; g.globalAlpha = 1;
    }
  }
  function drawCar(c) {
    g.save(); g.translate(c.x, c.y); g.rotate(c.a);
    g.fillStyle = "#0008"; g.beginPath(); g.roundRect(-28, -12, 60, 32, 9); g.fill();
    g.fillStyle = "#0b0f0e"; for (const [x, y] of [[-19, -16], [11, -16], [-19, 11], [11, 11]]) g.fillRect(x, y, 11, 5);
    g.fillStyle = c.color; g.beginPath(); g.roundRect(-30, -14, 60, 28, 8); g.fill();
    g.fillStyle = "#0008"; g.beginPath(); g.roundRect(-16, -12, 32, 24, 5); g.fill();
    g.fillStyle = c.color; g.globalAlpha = .85; g.fillRect(-9, -10, 16, 20); g.globalAlpha = 1;
    g.fillStyle = "#fff1c9"; g.fillRect(26, -12, 4, 7); g.fillRect(26, 5, 4, 7);
    g.fillStyle = "#ff4a35"; g.fillRect(-30, -12, 4, 6); g.fillRect(-30, 6, 4, 6);
    if (c.patrol) { const f = Math.floor(clock * 7) % 2; g.fillStyle = f ? C.signal : "#38504a"; g.fillRect(-4, -11, 7, 10); g.fillStyle = f ? "#38504a" : "#6fd3ff"; g.fillRect(-4, 1, 7, 10); }
    g.restore();
  }
  function beam(c, len = 230) {
    g.save(); g.translate(c.x, c.y); g.rotate(c.a); const p = g.createLinearGradient(28, 0, len, 0); p.addColorStop(0, "rgba(255,235,180,.3)"); p.addColorStop(1, "rgba(255,235,180,0)"); g.fillStyle = p;
    g.beginPath(); g.moveTo(28, -10); g.lineTo(len, -62); g.lineTo(len, 62); g.lineTo(28, 10); g.fill(); g.restore();
  }
  function drawPerson(p, color) {
    g.save(); g.translate(p.x, p.y); g.rotate(p.a); const s = Math.sin(p.pace || 0) * 5;
    g.fillStyle = "#0007"; g.beginPath(); g.ellipse(2, 3, 11, 13, 0, 0, TAU); g.fill();
    g.fillStyle = "#0d1412"; g.fillRect(-4 + s, -8, 10, 5); g.fillRect(-4 - s, 3, 10, 5);
    g.fillStyle = color; g.beginPath(); g.ellipse(0, 0, 7, 12, 0, 0, TAU); g.fill(); g.fillStyle = "#c9a98a"; g.beginPath(); g.arc(1, 0, 5.5, 0, TAU); g.fill(); g.restore();
  }
  function marker(p, color) {
    const k = calm ? .5 : (clock * .9) % 1; g.strokeStyle = color; g.lineWidth = 4; g.globalAlpha = 1 - k; g.beginPath(); g.arc(p.x, p.y, 26 + k * 40, 0, TAU); g.stroke(); g.globalAlpha = 1;
  }
  function sign(p, color, label) {
    g.font = `700 24px ${SIGN}`; g.textAlign = "center"; g.textBaseline = "middle"; const w = g.measureText(label).width + 18; g.fillStyle = "#0b1210dd"; g.fillRect(p.x - w / 2, p.y - 66, w, 30); g.fillStyle = color; g.fillText(label, p.x, p.y - 50);
  }
  function drawDevices() {
    JOBS.forEach((j, i) => {
      g.fillStyle = "#0b1210"; g.fillRect(j.phone.x - 17, j.phone.y - 17, 34, 34); g.fillStyle = "#2f4b43"; g.fillRect(j.phone.x - 13, j.phone.y - 13, 26, 26); g.fillStyle = C.sodium; g.fillRect(j.phone.x - 8, j.phone.y - 3, 16, 6);
      g.fillStyle = "#0b1210"; g.fillRect(j.device.x - 20, j.device.y - 14, 40, 28); g.fillStyle = "#3d5249"; g.fillRect(j.device.x - 16, j.device.y - 10, 32, 20); g.fillStyle = done(i) ? C.ok : C.signal; g.fillRect(j.device.x + 6, j.device.y - 5, 7, 10);
    });
    const goal = objective(); if (goal?.p) marker(goal.p, C.sodium);
    for (const [k, p] of Object.entries(DOORS)) marker(p, k === "bench" ? C.sodium : C.trace);
    TAPES.forEach((p, i) => { if (data.cassettes.includes(i)) return; g.fillStyle = "#0b1210"; g.fillRect(p.x - 15, p.y - 10, 30, 20); g.fillStyle = C.trace; g.fillRect(p.x - 12, p.y - 7, 24, 14); g.fillStyle = "#0b1210"; for (const d of [-5, 5]) { g.beginPath(); g.arc(p.x + d, p.y, 3, 0, TAU); g.fill(); } });
  }
  function drawGate() {
    const x = 18.5 * T, len = T * (1 - gate.open);
    for (const s of [-1, 1]) { const y = 11 * T + s * T; g.fillStyle = "#0b1210"; g.fillRect(x - 18, y - 16, 36, 32); if (len < 2) continue; const y0 = s < 0 ? y : y - len; g.fillStyle = "#3a2420"; g.fillRect(x - 9, y0, 18, len); g.fillStyle = C.signal; for (let k = 0; k < len; k += 26) g.fillRect(x - 9, y0 + k, 18, Math.min(12, len - k)); }
  }
  function drawLights() {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) for (const from of exits([i, j])) {
      const l = lane(from, [i, j]), go = lights[`${i},${j}`] === l.axis, x = l.end.x + Math.cos(l.a) * 26 - Math.sin(l.a) * 56, y = l.end.y + Math.sin(l.a) * 26 + Math.cos(l.a) * 56;
      if (Math.abs(x - cam.x) > 1100 || Math.abs(y - cam.y) > 800) continue;
      g.fillStyle = "#0b1210"; g.beginPath(); g.arc(x, y, 11, 0, TAU); g.fill(); g.fillStyle = go ? C.ok : C.signal; g.beginPath(); g.arc(x, y, 7, 0, TAU); g.fill();
    }
  }
  function drawDrones() {
    if (gate.open < .9) return;
    for (const d of DRONES) {
      const tame = done(2), [x, y] = lift(d.x, d.y, 1.2), hot = !tame && dist(d, me) < SIGHT;
      g.globalCompositeOperation = "lighter"; glow(g, d.x, d.y, SIGHT, tame ? "120,214,201" : "255,90,70", hot ? .5 : .28); g.globalCompositeOperation = "source-over";
      g.strokeStyle = tame ? "#8fd6c966" : "#ff6a5299"; g.lineWidth = 3; g.beginPath(); g.arc(d.x, d.y, SIGHT - 2, 0, TAU); g.stroke();
      g.strokeStyle = "#0b1210"; g.lineWidth = 7; g.beginPath(); g.moveTo(x - 17, y - 17); g.lineTo(x + 17, y + 17); g.moveTo(x + 17, y - 17); g.lineTo(x - 17, y + 17); g.stroke();
      g.fillStyle = tame ? C.trace : C.signal; g.beginPath(); g.arc(x, y, 8, 0, TAU); g.fill();
    }
  }
  function objective() {
    const i = current();
    if (heat.level) return { text: `Zgub pościg. ${heat.lost > .4 ? `Nie widzą Cię jeszcze ${Math.ceil(need() - heat.lost)} s i odpuszczą.` : "Widzą Cię. Zniknij za budynkami."}` };
    if (i < 0) return { text: "Dzielnica działa na Twoim kodzie. Wpadnij do Warsztatu albo zbierz resztę kaset." };
    return answered ? { p: JOBS[i].device, label: JOBS[i].name, text: `Znajdź: ${JOBS[i].name}.` } : { p: JOBS[i].phone, label: "dzwoni telefon", text: "Dzwoni telefon. Odbierz." };
  }
  function draw() {
    const dpr = Math.min(devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    ground || paintGround();
    const free = panel ? Math.max(280, w - $("c-panel").offsetWidth) : w, s = cam.s * Math.max(w / 1500, h / 900), px = free / 2, py = h / 2;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = "#081218"; g.fillRect(0, 0, w, h);
    g.translate(px, py); g.scale(s, s); g.translate(-cam.x, -cam.y);
    g.drawImage(ground, 0, 0);
    if (!data) return;
    drawGate(); drawDevices();
    peds.forEach(p => drawPerson(p, p.color));
    const all = [...cars, ...traffic, ...heat.patrols];
    g.globalCompositeOperation = "lighter"; for (const c of all) if (c.v > 5 || c.patrol || c === me.car) beam(c, c === me.car ? 300 : 200); g.globalCompositeOperation = "source-over";
    all.forEach(drawCar); if (!me.car) { drawPerson(me, C.sodium); g.strokeStyle = "#ffb04a88"; g.lineWidth = 2; g.beginPath(); g.arc(me.x, me.y, 20, 0, TAU); g.stroke(); }
    g.fillStyle = "#ffd58a"; sparks.forEach(p => g.fillRect(p.x, p.y, 4, 4));
    drawLights();
    if (heat.patrols.length) { g.globalCompositeOperation = "lighter"; heat.patrols.forEach(p => glow(g, p.x, p.y, 170, Math.floor(clock * 7) % 2 ? "255,80,60" : "80,170,255", .35)); g.globalCompositeOperation = "source-over"; }
    const mid = b => Math.hypot(b.x + b.w / 2 - cam.x, b.y + b.h / 2 - cam.y);
    [...buildings].sort((a, b) => mid(b) - mid(a)).forEach(drawBuilding);
    drawDrones(); const goal = objective(); if (goal?.p && !panel) sign(goal.p, C.sodium, goal.label);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!calm) { g.strokeStyle = "#a9c9cf26"; g.lineWidth = 1; g.beginPath(); for (let i = 0; i < 90; i++) { const x = (hash(i) * w * 1.2 - clock * 60 + i * w) % w, y = (hash(i + 200) * h + clock * (700 + 200 * hash(i + 7))) % h; g.moveTo(x, y); g.lineTo(x - 3, y + 17); } g.stroke(); }
    if (!panel && !cine) { arrow(px, py, s, w, h); radar(w, h); }
  }
  function arrow(px, py, s, w, h) {
    const p = objective()?.p; if (!p) return;
    const dx = (p.x - cam.x) * s, dy = (p.y - cam.y) * s; if (Math.abs(dx) < w / 2 - 60 && Math.abs(dy) < h / 2 - 60) return;
    const k = Math.min((w / 2 - 54) / Math.abs(dx || 1), (h / 2 - 54) / Math.abs(dy || 1));
    g.save(); g.translate(px + dx * k, py + dy * k); g.rotate(Math.atan2(dy, dx)); g.fillStyle = C.sodium; g.beginPath(); g.moveTo(24, 0); g.lineTo(-14, -17); g.lineTo(-6, 0); g.lineTo(-14, 17); g.fill(); g.restore();
  }
  function radar(w, h) {
    const k = 5.4, x0 = w - W * k - 18, y0 = h - H * k - 18, dot = (p, c, r = 3.5) => { g.fillStyle = c; g.beginPath(); g.arc(x0 + p.x / T * k, y0 + p.y / T * k, r, 0, TAU); g.fill(); };
    g.fillStyle = "#0b1210e6"; g.fillRect(x0 - 6, y0 - 6, W * k + 12, H * k + 12);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const t = tile(x, y); g.fillStyle = { road: "#52645c", water: "#0e2430", build: "#24332e", park: "#25422f", walk: "#1a2521" }[t]; g.fillRect(x0 + x * k, y0 + y * k, k + .4, k + .4); }
    if (gate.open < .9) { g.fillStyle = C.signal; g.fillRect(x0 + 18 * k, y0 + 10 * k, k, 2 * k); }
    dot(DOORS.bench, C.paper, 2.5); dot(DOORS.hall, C.trace, 2.5); const goal = objective()?.p; if (goal && Math.floor(clock * 3) % 2) dot(goal, C.sodium, 5);
    heat.patrols.forEach(p => dot(p, C.signal)); dot(me, "#fff");
  }

  // ---------- words on the screen ----------
  function shout(text, good = false) { banner = { text, until: clock + 5 }; $("c-banner").classList.toggle("good", good); }
  function put(id, text) { const el = $(id); el.hidden = !text; if (el.textContent !== text) el.textContent = text || ""; }
  function hud() {
    if (!data) return;
    const free = !panel && !talk && !cine;
    put("c-goal", free ? objective().text : ""); put("c-banner", banner && !talk ? banner.text : "");
    put("c-heat", heat.level ? `Pościg ${"■".repeat(heat.level)}${"□".repeat(3 - heat.level)}` : "");
    const o = option(); put("c-prompt", o ? `E: ${o.text}` : free && !moved ? (me.car ? "WASD albo strzałki: jazda. Spacja: hamulec ręczny." : "WASD albo strzałki: ruch.") : "");
  }
  function speak(lines, who, then = null) { talk = { lines, i: 0, who, then }; keys.clear(); drawTalk(); }
  function drawTalk() { $("c-talk").hidden = !talk; if (!talk) return; $("c-who").textContent = talk.who; $("c-line").textContent = talk.lines[talk.i]; $("c-more").focus({ preventScroll: true }); }
  function nextLine() { if (!talk) return; if (++talk.i >= talk.lines.length) { const then = talk.then; talk = null; drawTalk(); canvas.focus({ preventScroll: true }); then?.(); } else drawTalk(); }
  $("c-more").onclick = nextLine;

  // ---------- code panel ----------
  const box = $("c-code"); let wrongLine = null, hints = 0;
  function paint() { $("c-paint").innerHTML = box.value.split("\n").map((l, i) => `<span class="ln${i + 1 === wrongLine ? " err" : ""}">${color(l) || " "}</span>`).join(""); $("c-paint").scrollTop = box.scrollTop; $("c-paint").scrollLeft = box.scrollLeft; }
  function note() { $("c-explain").textContent = explainLine(box.value.split("\n")[box.value.slice(0, box.selectionStart).split("\n").length - 1]) || "Kliknij linię kodu, a powiem, co robi."; }
  box.addEventListener("input", () => { wrongLine = null; paint(); note(); }); box.addEventListener("scroll", paint);
  document.addEventListener("selectionchange", () => { if (document.activeElement === box) note(); });
  editorKeys(box, () => test());
  function tab(name) { document.querySelectorAll("[data-ctab]").forEach(b => b.classList.toggle("on", b.dataset.ctab === name)); $("c-example").textContent = data.hacks[panel.i][name].trim(); }
  document.querySelectorAll("[data-ctab]").forEach(b => { b.onclick = () => tab(b.dataset.ctab); });
  function openPanel(i) {
    const h = data.hacks[i], fresh = $("c-panel").dataset.hack !== h.id; panel = { i, spot: JOBS[i].spot }; keys.clear();
    $("c-title").textContent = h.title; $("c-what").textContent = h.goal; $("c-learned").textContent = `Nowe: ${h.learned}`; $("c-lesson").textContent = h.lesson; tab("example");
    $("c-deploy").hidden = $("c-hint").hidden = h.done; if (fresh) { $("c-panel").dataset.hack = h.id; $("c-cases").replaceChildren(); wrongLine = null; hints = 0; $("c-hint").textContent = "Podpowiedź"; tell(h.done ? "" : "Test pokazuje tylko kilka przypadków. Na produkcji jest ich więcej, a nieudane wdrożenie ściąga pościg."); }
    box.value = h.code; paint(); note(); $("c-panel").hidden = false; box.focus({ preventScroll: true });
  }
  function closePanel() { if (!panel) return; data.hacks[panel.i].code = box.value; panel = false; $("c-panel").hidden = true; canvas.focus({ preventScroll: true }); }
  function tell(text) { $("c-say").hidden = !text; $("c-say").textContent = text; }
  function cases(report) {
    const names = data.hacks[panel.i].bins;
    $("c-cases").replaceChildren(...report.cases.map(c => { const li = document.createElement("li"); li.className = c.ok ? "ok" : "bad"; li.textContent = `${c.label}: ${names[c.bin] || c.note}${c.ok ? "" : `, a powinno być: ${names[c.expected]}`}`; return li; }));
    wrongLine = report.error?.line ?? null; paint(); if (report.printed) { const li = document.createElement("li"); li.textContent = `print: ${report.printed.trim()}`; $("c-cases").append(li); }
  }
  const where = e => `${e.line ? `Linia ${e.line}. ` : ""}${e.text}`;
  function lock(on) { busy = on; $("c-test").disabled = $("c-deploy").disabled = on; }
  async function test() {
    if (busy) return; lock(true);
    try {
      const r = await api("city-test", { hack: data.hacks[panel.i].id, code: box.value }); if (!panel) return; cases(r);
      const left = r.total - r.cases.length;
      tell(r.error ? where(r.error) : r.passed ? `Test zielony. Tych ${left} przypadków z produkcji nie widzisz. Sprawdź, czy kod robi wszystko, co jest w opisie, i wdrażaj.` : "Test czerwony. Tu jest bezpiecznie, próbuj dalej."); Sound.play(r.passed ? "hit" : "wrong");
    } catch (err) { tell(err.message); } finally { lock(false); }
  }
  async function deploy() {
    if (busy) return; lock(true);
    const i = panel.i, h = data.hacks[i];
    try {
      const r = await api("city-deploy", { hack: h.id, code: box.value }); cases(r);
      if (r.error) { tell(`${where(r.error)} Kod nie ruszył, więc nic nie poszło na produkcję.`); Sound.play("wrong"); return; }
      if (!r.passed) {
        const bad = r.cases.find(c => !c.ok), text = `Produkcja padła na: ${bad.label}.`; h.fails = (h.fails || 0) + 1;
        tell(`${text} Cała lista jest niżej.`); closePanel(); startChase(h.fails); shout(`${text} Jadą po Ciebie.`); return;
      }
      closePanel(); Sound.play("win"); const before = parkMine().name; data = await api("city"); answered = false; cine = { ...JOBS[i].spot, t: 3.2, then: () => { countTo(data.coins); speak([r.log, reward(r.coins, before)], "Dziennik K."); } };
    } catch (err) { tell(err.message); } finally { lock(false); }
  }
  function reward(coins, before) {
    const now = parkMine().name, i = current();
    return `${coins ? `Zyskujesz ${coins} kWh. ` : ""}${now !== before ? `Pod Warsztatem stoi nowe auto: ${now}. ` : ""}${i < 0 ? "Brama, światła i drony słuchają Twojego kodu. Reszta miasta jeszcze nie." : "Gdzieś dzwoni kolejny telefon."}`;
  }
  $("c-test").onclick = test; $("c-deploy").onclick = deploy; $("c-close").onclick = closePanel;
  $("c-hint").onclick = async () => {
    try { const r = await api("city-hint", { hack: data.hacks[panel.i].id, number: hints }); if (r.hint) { hints++; tell(r.hint); $("c-hint").textContent = hints < 2 ? "Jeszcze jedna" : "Rozwiązanie (połowa nagrody)"; } else tell(`Przepisz ręcznie:\n${r.solution.trim()}`); } catch (err) { tell(err.message); }
  };

  // ---------- engine sound ----------
  const noise = {
    nodes: null,
    set() {
      const live = shown() && Sound.on && Sound.ctx && !document.hidden; if (!live && !this.nodes) return;
      if (!this.nodes) { const make = type => { const o = Sound.ctx.createOscillator(), v = Sound.ctx.createGain(), f = Sound.ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 420; o.type = type; v.gain.value = 0; o.connect(f).connect(v).connect(Sound.ctx.destination); o.start(); return { o, v }; }; this.nodes = { engine: make("sawtooth"), siren: make("triangle") }; }
      const t = Sound.ctx.currentTime, run = live && me.car && !panel && !talk && !cine, { engine, siren } = this.nodes;
      engine.v.gain.setTargetAtTime(run ? .035 : 0, t, .08); engine.o.frequency.setTargetAtTime(42 + Math.abs(me.car?.f || 0) * .26, t, .06);
      siren.v.gain.setTargetAtTime(live && heat.level && !panel ? .04 : 0, t, .1); siren.o.frequency.setTargetAtTime(Math.floor(clock * 1.6) % 2 ? 660 : 520, t, .05);
    },
  };

  // ---------- running ----------
  const shown = () => !$("city").hidden;
  function frame(now) {
    if (!shown()) { looping = false; noise.set(); return; }
    step(Math.min((now - last) / 1000, .05)); last = now; draw(); hud(); noise.set(); requestAnimationFrame(frame);
  }
  const typing = () => ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName) || document.querySelector("dialog:modal");
  addEventListener("keydown", e => {
    if (!shown() || document.querySelector("dialog:modal")) return;
    if (e.code === "Escape" && panel) { closePanel(); return; }
    if (typing() || panel || e.metaKey || e.ctrlKey || e.altKey) return;
    if (talk) { if (["KeyE", "Enter", "Space"].includes(e.code) && !e.repeat) { e.preventDefault(); nextLine(); } return; }
    if (e.code === "KeyE") { if (!e.repeat) { e.preventDefault(); option()?.act(); } return; }
    if (/^(Arrow|Key[WASD]$|Space)/.test(e.code)) { e.preventDefault(); keys.add(e.code); }
  });
  addEventListener("keyup", e => keys.delete(e.code)); addEventListener("blur", () => keys.clear());

  async function show() {
    if (shown() && data) return;
    await showPlace("city");
    $("line").replaceChildren();
    try { data = await api("city"); } catch (err) { shout(err.message); return; }
    countTo(data.coins); gate.open = done(0) ? 1 : 0; parkMine();
    if (!peds.length) { peds = Array.from({ length: 22 }, (_, i) => { const ring = i % 8, [x, y] = RINGS[ring]; return { ring, i: i % 4, dir: i % 3 ? 1 : -1, x: (x + .5) * T, y: (y + .5 + hash(i) * 4) * T, a: 0, pace: i, color: PAINT[i % 6] }; }); switchLights(); while (traffic.length < 17) { const c = spawnTraffic(); if (!c) break; traffic.push(c); } }
    canvas.focus({ preventScroll: true });
    if (!looping) { looping = true; last = performance.now(); requestAnimationFrame(frame); }
  }
  leavePlace.city = () => { closePanel(); talk = null; drawTalk(); keys.clear(); };  // a chase waits: hiding in a menu is no escape
  $("go-city").onclick = show;
  // For tests: run the simulation without waiting for frames.
  const debug = { me, cam, heat, gate, keys, JOBS, TAPES, solid, lights, get cars() { return cars; }, get traffic() { return traffic; }, get data() { return data; }, get panel() { return panel; }, get talk() { return talk; }, enter, startChase, option, box,
    run(seconds) { for (let t = 0; t < seconds; t += 1 / 60) step(1 / 60); draw(); hud(); } };
  return { show, get shown() { return shown(); }, debug };
})();
