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
  const gate = { x: 18, y: 10, open: 0, shut: 0 };
  const tile = (x, y) => map[y]?.[x] ?? "water";
  const solid = (x, y) => ["water", "build"].includes(tile(x, y)) || (x === gate.x && between(y, 10, 11) && gate.open < .9);

  const DOORS = {
    bench: { ...at(6.5, 9.45), text: "wejdź do Warsztatu" }, hall: { ...at(7, 12.5), text: "wejdź do Zakładu 9" },
  };
  // One phone and one device per hack, in the order of the hacks.
  const JOBS = [
    { phone: at(11.5, 17.5), device: at(17.5, 9.5), spot: at(18.5, 11), name: "skrzynka bramy" },
    { phone: at(4.5, 4.5), device: at(28.5, 9.5), spot: at(27, 11), name: "szafka świateł" },
    { phone: at(4.5, 17.5), device: at(31.5, 14.5), spot: at(32, 11), name: "nadajnik dronów" },
  ];
  const TAPES = [[8.5, 6.5], [1.5, 1.5], [15.5, 2.5], [9.5, 14.5], [16.5, 19.5], [22.5, 1.5], [31.5, 6.5], [38.5, 4.5], [33.5, 15.5], [22.5, 19.5]].map(([x, y]) => at(x, y));
  const POSTS = [at(9.5, 9.5), at(30.5, 9.5)];  // where courier runs start
  const STOPS = [[4.5, 4.5], [11.5, 4.5], [4.5, 17.5], [11.5, 17.5], [14.5, 4.5], [14.5, 17.5], [16.5, 9.5], [22.5, 4.5], [25.5, 17.5], [28.5, 4.5], [35.5, 4.5], [28.5, 17.5], [35.5, 12.5], [24.5, 9.5]].map(([x, y]) => at(x, y));
  const REPAIR = [at(6.5, 10.2), at(30, 9.8)];  // by the workshop and by the garage
  // What deployed hacks do for you while you are chased.
  const TOOLS = [
    { name: "Brama", rest: 30, use() { gate.shut = clock + 8; CityAudio.gate(); return "Brama zamknięta na 8 s."; } },
    { name: "Światła", rest: 30, use() { heat.dark = clock + 8; CityAudio.dark(); return "Dzielnica bez prądu na 8 s. Widzą Cię tylko z bliska."; } },
    { name: "Dron", rest: 30, use() { const far = DRONES.map(d => d.c).sort((a, b) => dist(b, me) - dist(a, me))[0]; heat.decoy = { ...far, until: clock + 8 }; heat.flowAt = 0; CityAudio.decoy(); return "Dron podał im fałszywy adres. Masz 8 s."; } },
    { name: "Kruk", rest: 40, use() { heat.frozen = clock + 6; CityAudio.decoy(); return "Kruk nadał im rozkaz „stać”. Posłuchali. Masz 6 s."; } },
  ];
  // Where terminals stand, in the order of the folders in street/. Spare places are for tasks still to come.
  const SPOTS = [[9.5, 12.5], [4.5, 14.5], [14.5, 7.5], [16.5, 12.5], [23.5, 12.5], [28.5, 12.5], [35.5, 7.5], [33.5, 17.5], [25.5, 7.5], [4.5, 7.5], [11.5, 14.5], [30.5, 4.5]].map(([x, y]) => at(x, y));
  const SAYS = ["Szlaban na moście ma swoje humory.", "Dostawczak bez świateł skręcił pod KINO.", "BRAMA trzasnęła mi przed maską.", "W BARZE znowu ta sama zupa.", "Mokro mi w butach od rana.", "Coś lata nad parkiem i świeci.", "Oddałem klucze i nikt ich nie chciał.", "Pod bramą stoi ktoś w kapturze.", "Kaseta w magnetofonie gra od tyłu.", "Prąd wraca tylko nocą.", "Nie patrz w kamerę. Ona patrzy dłużej.", "ORA zna moje imię. Ja jej nie podawałem.", "Za bramy odpowiada teraz komputer.", "Hotel nie ma trzeciego piętra. Winda ma.", "Zgubiłem rękawiczkę koło banku.", "Ulewa zmyła numery z chodnika.", "Zakład zamknęli, a komin dymi.", "Autobus nie przyjechał od marca.", "Ktoś dzwoni z budki, w której nie ma nikogo.", "Sprzedałbym auto, ale samo wraca.", "Widziałem K. wczoraj. Albo rok temu.", "Zapal światło, zanim wejdziesz."];
  const CARS = [{ name: "Kombi K.", max: 430, acc: 430, color: "#c98a3a" }, { name: "Kurier", max: 490, acc: 520, color: "#7fb7ab" }, { name: "Widmo", max: 570, acc: 660, color: "#e4dcc8" }];

  // ---------- state ----------
  let street = null, tags = [], scriptAt = 0, data = null, clock = 0, last = 0, looping = false, keys = new Set(), panel = false, talk = null, cine = null, answered = false, moved = false, busy = false, banner = null, run = null, outageAt = null, outageOn = false, briefed = false, shake = 0, rage = 0, radioTip = true;
  const me = { x: 6.5 * T, y: 9.5 * T, a: 0, car: null, vx: 0, vy: 0 };
  const cam = { x: me.x, y: me.y, s: 1 };
  const heat = { level: 0, lost: 0, held: 0, seen: 0, patrols: [], flow: null, flowAt: 0, dark: 0, decoy: null, frozen: 0 };
  let cars = [], traffic = [], peds = [], sparks = [], skids = [], puffs = [], tail = [], pulse = null, slow = 0, pin = null, path = { at: -1, points: [] };
  const toolAt = [0, 0, 0, 0];
  const done = i => !!data?.hacks[i]?.done;
  const broken = () => outageOn && data?.outage ? data.hacks.findIndex(h => h.id === data.outage.hack) : -1;
  const works = i => done(i) && broken() !== i;
  const armed = i => i === 3 ? !!rival.info?.stars : done(i), ready = i => i === 3 ? armed(3) : works(i);  // the fourth tool is the captured drone
  const owns = part => !!data?.garage.find(x => x.id === part)?.owned;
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
    const power = c.hp === undefined || c.hp > 40 ? 1 : c.hp > 0 ? .7 : 0, turbo = c.mine && owns("turbo"), grip = c.mine && owns("tires"), max = c.max * (turbo ? 1.15 : 1);
    f += gas * power * c.acc * (turbo ? 1.3 : 1) * (gas * f < 0 ? 2.2 : gas < 0 ? .6 : 1) * dt;
    f *= Math.exp(-(gas ? .25 : .9) * dt - (hand ? 1.4 * dt : 0)); s *= Math.exp(-(hand ? 1.3 : grip ? 11 : 6.5) * dt);
    f = clamp(f, -max * .4, max * (power || .7));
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
      if (into < 0) { c.vx -= into * 1.25 * n.x; c.vy -= into * 1.25 * n.y; if (into < -140) bump(p, -into, c); }
    }
  }
  function bump(p, force, ...hit) {
    const mine = hit.includes(me.car);
    if (force > 150 && clock - bumpAt > .2 && dist(p, me) < 700) { bumpAt = clock; CityAudio.thud(mine ? force : force * .4); }
    for (const c of hit) if (c && (c === me.car || c.patrol) && force > 170 && clock - (c.hurtAt || 0) > .3) {
      c.hurtAt = clock; const before = c.hp; c.hp = Math.max(0, c.hp - (force - 90) * (c.patrol ? .09 : c.mine && owns("armor") ? .02 : .04));
      if (before > 0 && !c.hp) shout(c.patrol ? "Patrol rozbity." : "Silnik padł. Wysiądź i zabierz inne auto.", !!c.patrol);
    }
    if (mine) {
      shake = Math.min(16, shake + force * .03);
      const other = hit.find(c => c !== me.car && traffic.includes(c));
      if (other && force > 200 && clock - (other.angry || -9) > 3) { other.angry = clock; CityAudio.honk(other, me); if (!heat.level && ++rage >= 3) { rage = 0; startChase(1); shout("Trzecia stłuczka. Ktoś wezwał patrol."); } }
    }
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
      if (rel < 0) { a.vx += rel * .6 * nx; a.vy += rel * .6 * ny; b.vx -= rel * .6 * nx; b.vy -= rel * .6 * ny; if (rel < -120) bump({ x: a.x + dx / 2, y: a.y + dy / 2 }, -rel, a, b); }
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
  const PAINT = ["#5d6f77", "#7a4b42", "#4f6656", "#8a8270", "#454f66", "#6d5a72"], PAINT_NAME = ["blue", "red", "green", "beige", "navy", "purple"];
  let made = 0;
  function spawnTraffic(far = false) {
    for (let tries = 0; tries < 40; tries++) {
      const from = [Math.floor(Math.random() * 4), Math.floor(Math.random() * 3)], opts = exits(from), to = opts[Math.floor(Math.random() * opts.length)], l = lane(from, to), k = Math.random();
      const c = { x: l.start.x + (l.end.x - l.start.x) * k, y: l.start.y + (l.end.y - l.start.y) * k, a: l.a, vx: 0, vy: 0, v: 90, from, to, phase: 0, wait: 0, max: 440, acc: 440, hp: 70, id: ++made, plate: `WX-${1000 + (made * 373) % 9000}`, pace: .9 + hash(made) * .2, name: "cudze auto", color: PAINT[Math.floor(Math.random() * PAINT.length)] };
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
        if (!works(1)) { lights[key] = "east"; continue; }
        const queue = axis => traffic.filter(c => same(c.to, [i, j]) && !c.phase && c.v < 25 && lane(c.from, c.to).axis === axis).length;
        lights[key] = queue("north") >= queue("east") ? "north" : "east";
        if (!queue("north") && !queue("east")) lights[key] = Math.floor(clock / 4) % 2 ? "north" : "east";
      } else lights[key] = (Math.floor(clock / 5) + i + j) % 2 ? "north" : "east";
    }
  }
  function moveTraffic(c, dt, others) {
    if (c.halt > clock) { c.v = Math.max(0, c.v - 420 * dt); c.x += Math.cos(c.a) * c.v * dt; c.y += Math.sin(c.a) * c.v * dt; walls(c); return; }
    const l = lane(c.from, c.to), goal = c.phase ? l.start : l.end;
    const red = !c.flees && !c.phase && lights[c.to.join()] !== l.axis && dist(c, goal) < 34;
    if (!red && dist(c, goal) < 28) {
      if (c.phase) c.phase = 0;
      else { const next = exits(c.to).filter(n => !same(n, c.from)), pick = (next.length ? next : [c.from])[Math.floor(Math.random() * (next.length || 1))]; c.from = c.to; c.to = pick; c.phase = 1; }
      return;
    }
    const want = Math.atan2(goal.y - c.y, goal.x - c.x);
    c.a += clamp(turn(c.a, want), -4 * dt, 4 * dt);
    const ahead = others.some(o => { if (o === c) return false; const d = dist(o, c); return d < 82 && Math.abs(turn(c.a, Math.atan2(o.y - c.y, o.x - c.x))) < .5; });
    const top = c.flees ? (c.phase ? 150 : 310) : red || (ahead && c.wait < 5) ? 0 : c.phase ? 95 : 165;
    const before = c.wait; c.wait = ahead && !red ? c.wait + dt : Math.max(0, c.wait - dt * 4);
    if (before < 2 && c.wait >= 2) CityAudio.honk(c, me);
    c.v += clamp(top - c.v, -420 * dt, (c.flees ? 400 : 170) * dt);
    c.vx *= Math.exp(-4 * dt); c.vy *= Math.exp(-4 * dt);  // what is left of a bump
    c.x += (Math.cos(c.a) * c.v + c.vx) * dt; c.y += (Math.sin(c.a) * c.v + c.vy) * dt; walls(c);
  }

  // ---------- pursuit ----------
  function flowField() {
    const dx = [1, -1, 0, 0], dy = [0, 0, 1, -1], d = new Int16Array(W * H).fill(-1), prey = heat.decoy || me, start = [Math.floor(prey.x / T), Math.floor(prey.y / T)], q = [start];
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
    while (heat.patrols.length < heat.level && spots.length) { const [x, y] = spots.splice(Math.floor(Math.random() * spots.length), 1)[0]; heat.patrols.push({ x: x * T + 48, y: y * T + 48, a: Math.random() * TAU, vx: 0, vy: 0, id: ++made, max: 375, acc: 320, stuck: 0, back: 0, hp: 100, color: "#1a2233", patrol: true }); }
    Sound.play("boom");
  }
  function endChase() { heat.level = 0; heat.patrols = []; heat.held = heat.seen = heat.dark = heat.frozen = 0; heat.decoy = null; }
  function movePatrol(p, dt) {
    if (p.hp <= 0 || clock < heat.frozen) { drive(p, dt, 0, 0, true); return; }
    const prey = heat.decoy || me, near = dist(p, prey) < 260 && clear(p, prey); let goal = prey;
    if (!near) {
      const x = Math.floor(p.x / T), y = Math.floor(p.y / T); let best = heat.flow[y * W + x] < 0 ? 999 : heat.flow[y * W + x];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = heat.flow[(y + dy) * W + x + dx]; if (v >= 0 && v < best) { best = v; goal = { x: (x + dx) * T + 48, y: (y + dy) * T + 48 }; } }
    }
    const off = turn(p.a, Math.atan2(goal.y - p.y, goal.x - p.x));
    if (p.back > 0) { p.back -= dt; drive(p, dt, -1, -Math.sign(off), false); return; }
    drive(p, dt, Math.abs(off) > 1.2 && p.f > 120 ? -.6 : near && dist(p, prey) < 60 ? 0 : 1, clamp(off * 2.6, -1, 1), Math.abs(off) > 1);
    p.stuck = Math.abs(p.f) < 25 && dist(p, prey) > 70 ? p.stuck + dt : 0;
    if (p.stuck > .9) { p.stuck = 0; p.back = .7; }
  }
  const SIGHT = 165;
  const DRONES = [at(27, 3), at(37, 3), at(32, 11), at(37, 19)].map((c, i) => ({ c, x: c.x, y: c.y, k: i * 1.7 }));
  function chase(dt) {
    for (const d of DRONES) { d.k += dt * .55; d.x = d.c.x + Math.cos(d.k) * 150; d.y = d.c.y + Math.sin(d.k) * 150; }
    if (!heat.level) {
      const spotted = !works(2) && gate.open > .9 && DRONES.some(d => dist(d, me) < SIGHT);
      heat.seen = clamp(heat.seen + (spotted ? dt : -dt), 0, 2);
      if (heat.seen >= 1.5) { heat.seen = 0; startChase(1); shout("Dron wziął Cię za kogoś innego. Uciekaj."); }
      return;
    }
    if (heat.decoy && clock > heat.decoy.until) heat.decoy = null;
    if (clock - heat.flowAt > .3) { heat.flow = flowField(); heat.flowAt = clock; }
    heat.patrols.forEach(p => movePatrol(p, dt));
    const range = clock < heat.dark ? 170 : heat.decoy ? 130 : 500, seen = heat.patrols.some(p => p.hp > 0 && dist(p, me) < range && clear(p, me));
    heat.lost = seen ? 0 : heat.lost + dt;
    if (heat.lost > need()) { endChase(); shout("Zgubieni. Możesz wracać do roboty.", true); Sound.play("power"); return; }
    const speed = me.car ? Math.abs(me.car.f || 0) : 0, close = clock > heat.frozen && heat.patrols.some(p => p.hp > 0 && dist(p, me) < 66);
    heat.held = close && speed < 60 ? heat.held + dt : Math.max(0, heat.held - dt * 2);
    if (heat.held > 1.4) caught();
  }
  const need = () => (works(2) ? 4 : 6) - (owns("scanner") ? 2 : 0);
  async function caught() {
    endChase(); run = null; me.car = null; Object.assign(me, at(6.5, 9.5)); parkMine(); keys.clear();
    try { const { coins } = await api("city-caught"); if (coins) { data.coins += coins; countTo(data.coins); } shout(`Złapali Cię. ${coins ? `Tracisz ${-coins} kWh i budzisz` : "Budzisz"} się pod Warsztatem.`); } catch (err) { shout(err.message); }
  }

  // ---------- player ----------
  function parkMine() {
    const best = CARS[data.hacks.every(h => h.done) ? 2 : data.hacks.filter(h => h.done).length >= 2 ? 1 : 0];
    cars = cars.filter(c => !c.mine || c === me.car);
    if (!cars.some(c => c.mine)) cars.push({ ...best, mine: true, hp: 100, x: 7.6 * T, y: 9.8 * T, a: Math.PI, vx: 0, vy: 0, f: 0 });
    return best;
  }
  function movePlayer(dt) {
    const on = (...k) => k.some(x => keys.has(x)) ? 1 : 0, up = on("KeyW", "ArrowUp") - on("KeyS", "ArrowDown"), side = on("KeyD", "ArrowRight") - on("KeyA", "ArrowLeft");
    if (up || side) moved = true;
    if (me.car) {
      const c = me.car, hand = keys.has("Space"), now = c.wheel || 0, quick = !side || side * now < 0 ? 10 : 6;  // the wheel turns, it does not jump
      c.wheel = now + clamp(side - now, -quick * dt, quick * dt);
      drive(c, dt, up, c.wheel * (hand ? 1 : 1 - .35 * clamp(Math.abs(c.f || 0) / 570, 0, 1)), hand); c.brakes = up * (c.f || 0) < -120; me.x = me.car.x; me.y = me.car.y; me.a = me.car.a; return;
    }
    if (!up && !side) { me.pace = 0; return; }
    const d = Math.hypot(up, side), v = keys.has("ShiftLeft") || keys.has("ShiftRight") ? 310 : 175; me.a = Math.atan2(-up, side); me.pace = (me.pace || 0) + dt * v / 19;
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
    const bad = broken();
    if (bad >= 0 && near(JOBS[bad].device)) return { text: `napraw: ${JOBS[bad].name}`, act: calmOnly(() => { const open = () => openPanel(bad, data.outage); if (briefed) open(); else { briefed = true; speak(data.outage.call, "ORA", open); } }) };
    for (const [k, p] of Object.entries(DOORS)) if (near(p)) return { text: p.text, act: calmOnly(() => k === "bench" ? Bench.show() : $("go-hall").click()) };
    const spot = street ? street.tasks.findIndex((_, k) => SPOTS[k] && near(SPOTS[k])) : -1;
    if (spot >= 0) return { text: `terminal: ${street.tasks[spot].title}`, act: calmOnly(() => openStreet(street.tasks[spot], SPOTS[spot])) };
    if (inquiry.info?.open && near(inquiry.spot)) return { text: inquiry.info.started ? "przesłuchanie" : "pogadaj z informatorem", act: calmOnly(meetInformant) };
    if (pilot.info?.open && near(pilot.pad)) return { text: "programuj drona", act: calmOnly(openDrone) };
    if (rival.info?.open && near(rival.spot) && (rival.info.taken || !rival.info.landed)) return { text: rival.info.taken ? "podłącz guard" : "podłącz się do anteny", act: calmOnly(meetRival) };
    if (rival.info?.landed && !rival.info.taken && near(rival.landing)) return { text: "zabierz Kruka", act: calmOnly(takeRival) };
    const car = [...cars, ...traffic].filter(c => dist(c, me) < 72).sort((a, b) => dist(a, me) - dist(b, me))[0];
    if (car) return { text: car.mine ? `wsiądź: ${car.name}` : "zabierz auto", act: () => enter(car) };
    if (!run && POSTS.some(near)) return { text: "weź kurs na czas", act: calmOnly(startRun) };
    const old = JOBS.findIndex((j, k) => done(k) && near(j.device));
    if (old >= 0) return { text: "obejrzyj swój kod", act: calmOnly(() => openPanel(old)) };
    const someone = peds.find(p => dist(p, me) < 62);
    if (someone) return { text: "zagadaj", act: () => { someone.talk = clock + 6; Sound.play("tick"); } };
    return null;
  }
  function useTool(i) {
    if (!armed(i)) return;
    if (!heat.level) { shout("Haki działają tylko w pościgu."); return; }
    if (!ready(i) || clock < toolAt[i]) return;
    toolAt[i] = clock + TOOLS[i].rest; shout(TOOLS[i].use(), true);
  }
  function enter(car) {
    if (traffic.includes(car)) { traffic.splice(traffic.indexOf(car), 1); cars.push(car); car.vx = Math.cos(car.a) * car.v; car.vy = Math.sin(car.a) * car.v; }
    me.car = car; moved = false; Sound.play("power"); if (radioTip) { radioTip = false; shout("R włącza radio.", true); }
  }
  function leave() {
    const c = me.car; me.car = null; c.vx = c.vy = c.f = 0;
    for (const side of [-1, 1]) for (const k of [40, 60]) { const p = { x: c.x + Math.sin(c.a) * k * side, y: c.y - Math.cos(c.a) * k * side }; if (!solid(Math.floor(p.x / T), Math.floor(p.y / T))) { me.x = p.x; me.y = p.y; pushOut(me, 13); return; } }
  }
  // ---------- the street as data ----------
  const metres = p => Math.round(dist(p, me) / 20 * 10) / 10;
  /** What the player's code sees: plain rows, taken at this very moment. */
  function snapshot() {
    const kph = c => { const v = c.v ?? Math.abs(c.f || 0); return v < 4 || c.halt > clock ? 0 : Math.round(v * .32 * (c.pace || 1) * 10) / 10; };
    const row = c => ({ id: `car:${c.id}`, plate: c.patrol ? `PATROL-${c.id}` : c.plate, color: c.patrol ? "navy" : PAINT_NAME[PAINT.indexOf(c.color)], speed: kph(c), distance: metres(c), patrol: !!c.patrol });
    const list = [...traffic, ...heat.patrols].map(row), pick = list.filter(c => !c.patrol).sort((a, b) => a.distance - b.distance);
    return {
      cars: list, people: peds.map(p => ({ id: `ped:${p.id}`, says: p.says, distance: metres(p) })),
      cassettes: TAPES.map((p, i) => ({ id: `tape:${i}`, distance: metres(p) })).filter((_, i) => !data.cassettes.includes(i)),
      replies: [["honk", pick[0]], ["open_vault", pick[1]], ["stop", pick[2]]].filter(([, c]) => c).map(([tool, c]) => JSON.stringify({ tool, plate: c.plate })),
    };
  }
  const things = { car: id => [...traffic, ...heat.patrols].find(c => c.id === id), ped: id => peds.find(p => p.id === id), tape: id => TAPES[id] };
  function carryOut(actions) {
    let honks = 0;
    for (const [tool, name] of actions) {
      const [kind, id] = name.split(":"), it = things[kind]?.(Number(id));
      if (!it) continue;
      if (tool === "stop") { if (kind === "car" && !it.patrol) it.halt = clock + 9; }
      else if (tool === "honk") { if (kind === "car") { it.flash = clock + 2.5; if (honks++ < 4) CityAudio.honk(it, me); } }
      else if (kind === "ped") it.talk = clock + 12;
      tags = tags.filter(t => t.it !== it); tags.push({ it, until: clock + (tool === "mark" ? 14 : 5), hue: tool === "stop" ? C.signal : tool === "honk" ? C.sodium : C.trace });
    }
  }
  async function runScript() {
    if (!street?.tasks[0]?.done) { shout("Własny skrypt odblokuje pierwszy terminal."); return; }
    if (clock < scriptAt) { shout(`Skrypt odpoczywa jeszcze ${Math.ceil(scriptAt - clock)} s.`); return; }
    scriptAt = clock + 12;
    try { const r = await api("street-script", { code: street.script, world: snapshot() }); if (r.error) shout(`Skrypt padł. ${where(r.error)}`); else { carryOut(r.actions); shout(`Skrypt: ${r.actions.length} akcji.`, true); Sound.play("power"); } } catch (err) { shout(err.message); }
  }
  function pickEvidence() {
    const p = inquiry.missing().find(p => dist(p, me) < 50); if (!p) return;
    inquiry.info.found.push(p.i);
    api("case-pick", { number: p.i }).then(v => {
      inquiry.info = v; Sound.play("hit", v.found.length); const left = v.evidence.length - v.found.length;
      shout(`Dowód ${v.found.length} z ${v.evidence.length}: ${v.evidence[p.i].title}.${left ? "" : " To wszystko. Wracaj do informatora."}`, true);
    }).catch(err => { inquiry.info.found = inquiry.info.found.filter(i => i !== p.i); shout(err.message); });
  }
  /** The last act: the culprit drives off, and the player has to stay next to her for a moment. */
  function flee() {
    const c = spawnTraffic(true) || spawnTraffic(); if (!c) return;
    runaway = Object.assign(c, { flees: true, held: 0, plate: "KR-2210", color: "#4f8a5a", hp: 100 }); traffic.push(c);
  }
  function pursue(dt) {
    const c = runaway; if (!c) return;
    if (!traffic.includes(c)) { runaway = null; return; }
    c.held = dist(c, me) < 115 ? c.held + dt : Math.max(0, c.held - dt);
    if (c.held < 1.6) return;
    runaway = null; c.flees = false; c.halt = clock + 12; Sound.play("win");
    speak(["Auto staje. Czapla gasi silnik i nie wysiada.", "„Nie wyłączyłam prądu miastu. Wyłączyłam ją. Na osiem minut nikt nas nie słuchał”.", "„Zapytaj ORĘ, co robiła o drugiej czterdzieści osiem, kiedy wróciła”."], "KR-2210");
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
  function moveGate(dt) {
    const faulty = broken() === 0 && Math.floor(clock / 3) % 2, want = done(0) && clock >= gate.shut && !faulty;
    const under = c => Math.abs(c.x - 18.5 * T) < 84 && Math.abs(c.y - 11 * T) < 110;  // never shuts on a car
    if (want) gate.open = Math.min(1, gate.open + dt * .8);
    else if (!done(0)) gate.open = 0;
    else if (![me, ...cars, ...traffic, ...heat.patrols].some(under)) gate.open = Math.max(0, gate.open - dt * 5);
  }
  /** Rubber on the road, smoke from the tyres and from a dying engine. */
  // ---------- the way to the goal ----------
  /** The cheapest way over the map: roads first, pavements when they save a lot. Empty when there is none. */
  function route(to) {
    const cell = p => Math.floor(p.y / T) * W + Math.floor(p.x / T), start = cell(me), end = cell(to), cost = new Float32Array(W * H).fill(Infinity), from = new Int16Array(W * H).fill(-1), open = [start]; cost[start] = 0;
    while (open.length) {
      let k = 0; for (let i = 1; i < open.length; i++) if (cost[open[i]] < cost[open[k]]) k = i;
      const [c] = open.splice(k, 1), x = c % W, y = (c - x) / W; if (c === end) break;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || solid(nx, ny)) continue;
        const n = ny * W + nx, price = cost[c] + (tile(nx, ny) === "road" ? 1 : 2.6); if (price >= cost[n]) continue;
        if (cost[n] === Infinity) open.push(n); cost[n] = price; from[n] = c;
      }
    }
    if (from[end] < 0) return [];
    const points = [{ x: to.x, y: to.y }]; for (let c = from[end]; c >= 0 && c !== start; c = from[c]) points.unshift({ x: (c % W + .5) * T, y: (Math.floor(c / W) + .5) * T });
    return [{ x: me.x, y: me.y }, ...points];
  }
  function drawRoute() {
    const goal = panel || cine || heat.level ? null : objective()?.p; if (!goal || dist(goal, me) < 260) return;
    if (clock - path.at > .3) path = { at: clock, points: route(goal) };
    const line = path.points.slice(0, 16); if (line.length < 3) return;
    g.save(); g.globalCompositeOperation = "lighter"; g.lineCap = g.lineJoin = "round"; g.setLineDash([2, 34]); g.lineDashOffset = calm ? 0 : -clock * 70 % 36;
    const mid = (a, b) => [(a.x + b.x) / 2, (a.y + b.y) / 2]; g.beginPath(); g.moveTo(...mid(line[1], line[2])); for (let i = 2; i < line.length - 1; i++) g.quadraticCurveTo(line[i].x, line[i].y, ...mid(line[i], line[i + 1]));
    g.strokeStyle = "#ffb04a30"; g.lineWidth = 22; g.stroke(); g.strokeStyle = "#ffb04ac0"; g.lineWidth = 9; g.stroke(); g.restore();
  }
  function drawSpeed() {
    g.save(); g.globalCompositeOperation = "lighter"; g.lineCap = "round"; g.lineWidth = 5;
    for (let i = 1; i < tail.length; i++) for (const k of [-10, 10]) { const a = tail[i - 1], b = tail[i], at = p => [p.x - Math.sin(p.a) * k, p.y + Math.cos(p.a) * k]; g.strokeStyle = `rgba(255,70,50,${.55 * (1 - (clock - b.t) / .28)})`; g.beginPath(); g.moveTo(...at(a)); g.lineTo(...at(b)); g.stroke(); }
    if (pulse) for (const lag of [0, .22]) { const k = (pulse.t - lag) / 1.3; if (k <= 0 || k >= 1) continue; g.strokeStyle = `rgba(143,214,201,${.8 * (1 - k)})`; g.lineWidth = 14 * (1 - k) + 2; g.beginPath(); g.arc(pulse.x, pulse.y, 40 + 720 * (1 - (1 - k) ** 2), 0, TAU); g.stroke(); }
    g.restore();
  }
  /** Deployed code works: a wave runs from the device and time slows down for a moment. */
  function moment(p) { pulse = { x: p.x, y: p.y, t: 0 }; slow = calm ? 0 : 1.1; }
  function traces(dt) {
    for (const c of [me.car, ...heat.patrols]) {
      if (!c) continue;
      const slide = c.slip > 75 || c.brakes && Math.abs(c.f) > 220, back = [-1, 1].map(k => ({ x: c.x - Math.cos(c.a) * 18 - Math.sin(c.a) * 12 * k, y: c.y - Math.sin(c.a) * 18 + Math.cos(c.a) * 12 * k }));
      if (slide && c.trail) back.forEach((p, i) => skids.push({ x: c.trail[i].x, y: c.trail[i].y, x2: p.x, y2: p.y, t: clock }));
      c.trail = slide ? back : null;
      if (!calm && slide && Math.random() < dt * 40) puffs.push({ ...back[Math.random() < .5 ? 0 : 1], r: 8, t: .8, c: "190,200,195" });
      if (c.hp < 45 && Math.random() < dt * (c.hp > 0 ? 14 : 26)) puffs.push({ x: c.x + Math.cos(c.a) * 20, y: c.y + Math.sin(c.a) * 20, r: 7, t: 1.4, c: c.hp > 0 ? "120,125,122" : "60,55,52" });
    }
    if (!calm) for (const c of [...traffic, ...heat.patrols, ...(me.car ? [me.car] : [])]) {
      const v = Math.hypot(c.vx || 0, c.vy || 0) || c.v || 0; if (v < 130 || dist(c, me) > 900 || !art.PUDDLES.some(p => dist(p, c) < p.r + 14)) continue;
      for (const k of [-1, 1]) if (Math.random() < dt * 34) puffs.push({ x: c.x - Math.sin(c.a) * 16 * k, y: c.y + Math.cos(c.a) * 16 * k, vx: -Math.sin(c.a) * k * v * .32, vy: Math.cos(c.a) * k * v * .32, r: 6, t: .55, c: "150,190,210" });
    }
    const fast = me.car && !calm && Math.hypot(me.car.vx, me.car.vy) > 260;
    tail = tail.filter(p => clock - p.t < .28); if (fast) tail.push({ x: me.car.x - Math.cos(me.car.a) * 28, y: me.car.y - Math.sin(me.car.a) * 28, a: me.car.a, t: clock });
    if (pulse && (pulse.t += dt) > 1.6) pulse = null;
    if (skids.length > 1400) skids.splice(0, skids.length - 1400);
    skids = skids.filter(s => clock - s.t < 30); puffs = puffs.filter(p => (p.t -= dt) > 0); puffs.forEach(p => { p.r += dt * 26; p.x += (p.vx || 0) * dt; p.y += (p.vy ?? -14) * dt; });
    shake *= Math.exp(-7 * dt); rage = Math.max(0, rage - dt / 25);
  }
  function repair() {
    const c = me.car; if (!c || c.hp >= 100 || Math.abs(c.f || 0) > 70 || heat.level || !REPAIR.some(p => dist(p, c) < 120)) return;
    c.hp = 100; Sound.play("power"); shout("Auto jak nowe.", true);
  }

  // ---------- courier runs ----------
  function nextStop(streak) {
    const flow = flowField(), far = STOPS.map(p => ({ p, d: flow[Math.floor(p.y / T) * W + Math.floor(p.x / T)] })).filter(s => s.d >= 13);
    if (!far.length) return null;
    const { p, d } = far[Math.floor(Math.random() * far.length)];
    return { to: p, until: clock + 5 + d * T / 270 * Math.max(.65, 1 - .05 * streak), streak };
  }
  function startRun() {
    run = nextStop(0); if (!run) { shout("Nie ma dokąd jechać. Droga jest zamknięta."); return; }
    Sound.play("power"); shout(me.car ? "Paczka w aucie. Jedź." : "Masz paczkę. Bierz auto i jedź.", true);
  }
  function courier() {
    if (!run) return;
    if (clock > run.until) { shout(`Za późno. ${run.streak ? `Seria kończy się na ${run.streak}.` : "Paczka przepadła."}`); run = null; Sound.play("wrong"); return; }
    if (dist(run.to, me) > 115 || (me.car && Math.abs(me.car.f || 0) > 330)) return;
    const streak = run.streak; Sound.play("hit", streak + 1);
    api("city-delivery", { streak }).then(r => { data.coins += r.coins; data.courier_best = r.best; countTo(data.coins); }).catch(() => {});
    run = nextStop(streak + 1);
    if (run && streak + 1 >= 3 && !heat.level) { startChase(Math.min(3, streak - 1)); shout(`Kurs ${streak + 2}. Ta paczka jest trefna i ktoś o niej wie.`); }
    else shout(`Dowiezione. Zyskujesz ${20 + 10 * Math.min(streak, 5)} kWh. Kolejna paczka czeka w aucie.`, true);
  }

  // ---------- outages ----------
  function outages() {
    if (!data.outage || outageOn || heat.level || run || rival.busy()) return;
    outageAt ??= clock + 40;
    if (clock > outageAt) { outageOn = true; briefed = false; outageAt = null; CityAudio.alarm(); shout(`Awaria: ${data.outage.title}. Twój kod dostał nowe dane.`); }
  }

  function step(dt) {
    clock += dt;
    if (!data) return;
    moveGate(dt);
    if (clock - lightAt > 1.5) { lightAt = clock; switchLights(); }
    const paused = panel || talk || cine, others = [...traffic, ...cars, ...heat.patrols, ...(me.car ? [] : [me])];
    traffic.forEach(c => moveTraffic(c, dt, others));
    traffic = traffic.filter(c => c.flees || c.wait < 9 || dist(c, me) < 1000);
    if (traffic.length < 17) { const c = spawnTraffic(clock > 1); if (c) traffic.push(c); }
    peds.forEach(p => movePed(p, dt));
    if (!paused) { movePlayer(dt); chase(dt); pickTapes(); repair(); courier(); outages(); patrol(); pickEvidence(); pursue(dt); }
    pilot.step(dt); inquiry.step(dt); rival.step(dt, me);
    traces(dt);
    cars.forEach(c => { if (c !== me.car && (c.vx || c.vy)) drive(c, dt, 0, 0, true); });
    collide([...cars, ...traffic, ...heat.patrols]);
    if (me.car) { me.x = me.car.x; me.y = me.car.y; }
    sparks = sparks.filter(s => (s.t -= dt) > 0); sparks.forEach(s => { s.x += s.vx * dt; s.y += s.vy * dt; });
    if (cine && (cine.t -= dt) <= 0) { const then = cine.then; cine = null; then(); }
    if (banner && clock > banner.until) banner = null;
    const speed = me.car ? Math.hypot(me.car.vx, me.car.vy) : 0;
    const aim = cine || (panel ? panel.spot : { x: me.x + (me.car?.vx || 0) * .35, y: me.y + (me.car?.vy || 0) * .35 }), k = 1 - Math.exp(-(cine || panel ? 3 : 6) * dt);
    cam.x += (aim.x - cam.x) * k; cam.y += (aim.y - cam.y) * k; cam.s += ((panel ? panel.street ? .62 : panel.lab ? .58 : .8 : 1.12 - .3 * speed / 570) - cam.s) * (1 - Math.exp(-2 * dt));
  }

  // ---------- drawing ----------
  // Lamps stand by the kerb on every pavement, arms over the street.
  const LAMPS = RINGS.flatMap(([x1, y1, x2, y2]) => { const mx = (x1 + x2) / 2, my = (y1 + y2) / 2; const w = (x2 - x1) / 4; return [[mx - w, y1, 0, -1], [mx + w, y1, 0, -1], [mx - w, y2, 0, 1], [mx + w, y2, 0, 1], [x1, my, -1, 0], [x2, my, 1, 0]].map(([x, y, dx, dy]) => { return { ...at(x + .5 + dx * .36, y + .5 + dy * .36), dx, dy }; }); });
  const art = CityArt({ g, T, W, H, tile, cam, buildings, lamps: LAMPS, hash, sign: SIGN, calm }), { glow, lift } = art;
  function marker(p, color) {
    const k = calm ? .5 : (clock * .9) % 1; g.strokeStyle = color; g.lineWidth = 4; g.globalAlpha = 1 - k; g.beginPath(); g.arc(p.x, p.y, 26 + k * 40, 0, TAU); g.stroke(); g.globalAlpha = 1;
  }
  function sign(p, color, label) {
    if (!label) return;
    g.font = `700 24px ${SIGN}`; g.textAlign = "center"; g.textBaseline = "middle"; const w = g.measureText(label).width + 18; g.fillStyle = "#0b1210dd"; g.fillRect(p.x - w / 2, p.y - 66, w, 30); g.fillStyle = color; g.fillText(label, p.x, p.y - 50);
  }
  const pilot = CityDrone({ g, T, lift, glow, label, calm, C });
  const inquiry = CityCase({ g, T, glow, calm, C });
  const rival = CityRival({ g, T, lift, glow, label, craft: pilot.craft, calm, C });
  let patrolAt = 0, runaway = null;
  /** The released version flies on its own. Its missions are paid, and its mistakes are public. */
  function patrol() {
    if (!pilot.info?.released || pilot.flight || clock < patrolAt) return;
    patrolAt = clock + 55;
    api("drone-patrol").then(m => {
      if (pilot.flight || panel) return;
      pilot.info.flights = m.flights;
      pilot.start(m, { live: true, end: () => { patrolAt = clock + 50; data.coins += m.coins; countTo(data.coins); if (!heat.level) shout(m.passed ? `Dron wrócił. Zyskujesz ${m.coins} kWh.` : `Dron, misja „${m.name}”: ${m.why}.`, m.passed); } });
    }).catch(() => {});
  }
  /** A cabinet by the street. Returns where to draw on its top. */
  function stand(p, w, h, z, side, top) { return art.box(p.x - w / 2, p.y - h / 2, w, h, 0, z, side, top); }
  function face([x, y, k], parts) { for (const [color, a, b, w, h] of parts) { g.fillStyle = color; g.fillRect(x + a * k, y + b * k, w * k, h * k); } }
  function label(text, x, y, color) { g.font = `700 22px ${SIGN}`; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.lineWidth = 5; g.strokeStyle = "#0b1210cc"; g.lineJoin = "round"; g.strokeText(text, x, y); g.fillStyle = color; g.fillText(text, x, y); }
  let names = [];  // signs over devices, drawn late so that no lamp post covers them
  function drawDevices() {
    names = []; const i = current(), ringing = i >= 0 && !answered && !heat.level;
    JOBS.forEach((j, n) => {
      const rings = ringing && n === i && !calm && clock % 1.4 < .7 ? Math.sin(clock * 60) * 1.5 : 0;
      face(stand({ x: j.phone.x + rings, y: j.phone.y }, 34, 34, .5, "#8a3a2c", "#6d2c22"), [["#ffd9a0", -11, -11, 22, 22], ["#8a3a2c", -1.5, -11, 3, 22], ["#8a3a2c", -11, -1.5, 22, 3]]);
      const ok = works(n), top = stand(j.device, 42, 28, .35, "#56675f", "#6d7f76"); face(top, [["#46554e", -16, -9, 20, 18], ["#2c3833", -13, -5, 14, 2], ["#2c3833", -13, 0, 14, 2], [ok ? C.ok : C.signal, 9, -5, 7, 10]]);
      g.globalCompositeOperation = "lighter"; glow(g, top[0] + 12 * top[2], top[1], 30, ok ? "165,207,124" : "255,106,82", ok || calm || clock % 1 < .6 ? .7 : .2); g.globalCompositeOperation = "source-over";
    });
    const goal = objective(); if (goal?.p) marker(goal.p, C.sodium);
    for (const [k, p] of Object.entries(DOORS)) marker(p, k === "bench" ? C.sodium : C.trace);
    for (const p of POSTS) { const top = stand(p, 36, 32, .25, "#7d5f38", "#b98f56"); face(top, [["#e9dfc7", -3, -16, 6, 32], ["#8c6a3e", -18, -2, 36, 2]]); if (!run) names.push(["KURIER", top[0], top[1] - 24, C.paper]); }
    street?.tasks.forEach((t, n) => {
      const p = SPOTS[n]; if (!p) return; const blink = !t.done && (calm || clock % 1 < .55), top = stand(p, 40, 32, .3, "#34423d", "#1a2320");
      face(top, [[t.done ? "#2f4b43" : "#1d5a50", -16, -12, 32, 22], ["#a9f2e4", -12, -8, 12, 2.5], ["#a9f2e4", -12, -3, 20, 2.5], [blink ? "#a9f2e4" : "#1d5a50", -12, 2, 6, 5]].slice(0, t.done ? 1 : 4));
      if (!t.done) { g.globalCompositeOperation = "lighter"; glow(g, top[0], top[1], 58, "143,214,201", .4); g.globalCompositeOperation = "source-over"; names.push(["TERMINAL", top[0], top[1] - 26, C.trace]); }
    });
    TAPES.forEach((p, n) => {
      if (data.cassettes.includes(n)) return; const up = calm ? 0 : Math.sin(clock * 2.2 + n) * 3; g.save(); g.translate(p.x, p.y + up); g.rotate(-.18);
      g.fillStyle = "#e9dfc7"; g.beginPath(); g.roundRect(-16, -11, 32, 22, 3); g.fill(); g.fillStyle = C.signal; g.fillRect(-13, -8, 26, 5); g.fillStyle = "#20282a"; g.beginPath(); g.roundRect(-10, -1, 20, 8, 3); g.fill(); g.fillStyle = "#e9dfc7"; for (const d of [-5, 5]) { g.beginPath(); g.arc(d, 3, 2.4, 0, TAU); g.fill(); } g.restore();
      g.globalCompositeOperation = "lighter"; glow(g, p.x, p.y, 40, "233,223,199", .3); g.globalCompositeOperation = "source-over";
    });
  }
  function drawTags() {
    tags = tags.filter(t => t.until > clock);
    for (const t of tags) { g.strokeStyle = t.hue; g.lineWidth = 5; g.beginPath(); g.arc(t.it.x, t.it.y, 44 + (calm ? 0 : Math.sin(clock * 7) * 5), 0, TAU); g.stroke(); }
    for (const p of peds) if (p.talk > clock) {
      g.font = "600 19px 'Avenir Next', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; const w = g.measureText(p.says).width + 22;
      g.fillStyle = "#e9dfc7"; g.fillRect(p.x - w / 2, p.y - 62, w, 32); g.fillStyle = "#262a22"; g.fillText(p.says, p.x, p.y - 45);
    }
  }
  function drawGate() {
    const x = 18.5 * T, len = T * (1 - gate.open), z = .28;
    for (const k of [-1, 1]) {
      const y = 11 * T + k * T;
      if (len > 2) {  // the arm, seen from above and raised over the road
        const a = lift(x, y, z), b = lift(x, y - k * len, z), n = Math.max(1, Math.round(len / 13)), at = u => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
        g.strokeStyle = "#0007"; g.lineWidth = 12; g.beginPath(); g.moveTo(x + 9, y); g.lineTo(x + 9, y - k * len + 8); g.stroke();
        for (let i = 0; i < n; i++) { g.strokeStyle = i % 2 ? "#f2e8d5" : "#e2452f"; g.lineWidth = 15; g.beginPath(); g.moveTo(...at(i / n)); g.lineTo(...at((i + 1) / n)); g.stroke(); }
        g.globalCompositeOperation = "lighter"; glow(g, ...b, 34, "255,80,60", calm || clock % 1 < .5 ? .9 : .25); g.globalCompositeOperation = "source-over";
      }
      face(stand({ x, y }, 38, 34, .4, "#4a5a53", "#5f7068"), [[gate.open > .9 ? C.ok : C.signal, -5, -5, 10, 10]]);
    }
  }
  function drawLights() {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) for (const from of exits([i, j])) {
      const l = lane(from, [i, j]), go = lights[`${i},${j}`] === l.axis, x = l.end.x + Math.cos(l.a) * 26 - Math.sin(l.a) * 56, y = l.end.y + Math.sin(l.a) * 26 + Math.cos(l.a) * 56;
      if (Math.abs(x - cam.x) > 1100 || Math.abs(y - cam.y) > 800) continue;
      const [a, b] = lift(x, y, .6); g.strokeStyle = "#0b1112"; g.lineWidth = 5; g.beginPath(); g.moveTo(x, y); g.lineTo(a, b); g.stroke();
      g.fillStyle = "#0b1112"; g.beginPath(); g.roundRect(a - 9, b - 16, 18, 32, 4); g.fill(); g.fillStyle = "#3a1a15"; if (go) { g.beginPath(); g.arc(a, b - 7, 5, 0, TAU); g.fill(); } else { g.fillStyle = "#1d2c18"; g.beginPath(); g.arc(a, b + 7, 5, 0, TAU); g.fill(); }
      g.fillStyle = go ? "#c6f29a" : "#ff7d66"; g.beginPath(); g.arc(a, b + (go ? 7 : -7), 5.5, 0, TAU); g.fill(); g.globalCompositeOperation = "lighter"; glow(g, a, b + (go ? 7 : -7), 34, go ? "150,220,110" : "255,80,60", .7); g.globalCompositeOperation = "source-over";
    }
  }
  function drawDrones() {
    if (gate.open < .9) return;
    for (const d of DRONES) {
      const tame = works(2), [x, y] = lift(d.x, d.y, 1.2);
      g.strokeStyle = tame ? "#8fd6c966" : "#ff6a5299"; g.lineWidth = 3; g.setLineDash([22, 16]); g.lineDashOffset = calm ? 0 : -clock * 40; g.beginPath(); g.arc(d.x, d.y, SIGHT - 2, 0, TAU); g.stroke(); g.setLineDash([]);
      pilot.craft(x, y, tame ? C.trace : C.signal, tame ? "143,214,201" : "255,106,82");
    }
  }
  function objective() {
    if (pin && !run && !heat.level) { if (dist(pin, me) > 70) return { p: pin, label: pin.label, text: `Cel z mapy: ${pin.label}. M zmienia cel.` }; pin = null; }
    const i = current(), bad = broken(), left = run ? Math.max(0, Math.ceil(run.until - clock)) : 0;
    if (run) return { p: run.to, label: `${left} s`, text: `Kurs ${run.streak + 1}: zostało ${left} s.${heat.level ? " Patrol siedzi Ci na ogonie." : ""}` };
    if (heat.level) return { text: `Zgub pościg. ${heat.lost > .4 ? `Nie widzą Cię. Jeszcze ${Math.ceil(need() - heat.lost)} s i odpuszczą.` : heat.lost < 0 ? "Już jadą. Uciekaj." : "Widzą Cię. Zniknij za budynkami."}` };
    if (bad >= 0) return { p: JOBS[bad].device, label: `awaria: ${JOBS[bad].name}`, text: `Awaria: ${data.outage.title}. Jedź do urządzenia: ${JOBS[bad].name}.` };
    if (runaway) return { p: runaway, label: "KR-2210", text: "Czapla ucieka zielonym autem KR-2210. Dogoń ją i trzymaj się blisko." };
    if (i < 0 && inquiry.active()) {
      const left = inquiry.missing().sort((a, b) => dist(a, me) - dist(b, me)), all = inquiry.info.evidence.length;
      return left.length ? { p: left[0], label: "", text: `Zbierz dowody: ${all - left.length} z ${all}.` } : { p: inquiry.spot, label: "", text: "Masz wszystkie dowody. Informator czeka za barem." };
    }
    if (i < 0 && rival.next()) return rival.next();
    if (i < 0 && pilot.info?.open && !pilot.info.released) return { p: pilot.pad, label: "dron bez pilota", text: "Za Zakładem 9 stoi dron bez pilota. Napisz mu agenta." };
    if (i < 0 && inquiry.info?.open && !inquiry.info.started) return { p: inquiry.spot, label: "informator", text: "Ktoś przeciął kabel w Zakładzie 9. Człowiek za barem coś wie." };
    const spare = i < 0 && street ? street.tasks.findIndex((t, k) => !t.done && SPOTS[k]) : -1;
    if (spare >= 0) return { p: SPOTS[spare], label: "terminal", text: `Nowe zadanie w terminalu: ${street.tasks[spare].title} (${street.tasks[spare].learned}).` };
    if (i < 0) return { text: `Dzielnica działa na Twoim kodzie. Weź kurs${data.courier_best ? ` (rekord serii: ${data.courier_best})` : ""} albo wpadnij do Warsztatu.` };
    return answered ? { p: JOBS[i].device, label: JOBS[i].name, text: `Znajdź: ${JOBS[i].name}.` } : { p: JOBS[i].phone, label: "dzwoni telefon", text: "Dzwoni telefon. Odbierz." };
  }
  /** Brake lights: on while a car slows down or waits. */
  function braking(c) { const v = Math.abs(traffic.includes(c) ? c.v || 0 : c.f || 0); if (v < (c.was ?? v) - .7 || (v < 4 && traffic.includes(c))) c.brake = clock + .16; c.was = v; }
  /** Things other than lamps and cars that light up the street. */
  function spots() {
    const out = [[me.x, me.y, me.car ? 90 : 150, "220,225,235", .45]];
    JOBS.forEach((j, i) => out.push([j.phone.x, j.phone.y, 150, "255,190,120", .6], [j.device.x, j.device.y, 90, works(i) ? "165,207,124" : "255,106,82", .5]));
    street?.tasks.forEach((t, i) => { if (!t.done && SPOTS[i]) out.push([SPOTS[i].x, SPOTS[i].y, 130, "143,214,201", .6]); });
    if (gate.open > .9) for (const d of DRONES) out.push([d.x, d.y, SIGHT * 1.15, works(2) ? "150,235,220" : "255,110,85", !works(2) && dist(d, me) < SIGHT ? 1 : .75]);
    if (inquiry.info?.open) { out.push([inquiry.spot.x, inquiry.spot.y, 170, "255,190,110", .7]); for (const p of inquiry.missing()) out.push([p.x, p.y, 130, "233,223,199", .6]); }
    if (pilot.info?.open) out.push([pilot.focus.x, pilot.focus.y, 190, "255,190,110", .7]);
    for (const p of heat.patrols) if (p.hp > 0) out.push([p.x, p.y, 300, calm || Math.floor(clock * 7) % 2 ? "255,70,50" : "60,140,255", .75]);
    return out;
  }
  function draw() {
    const dpr = Math.min(devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const free = panel ? Math.max(280, w - $("c-panel").offsetWidth) : w, s = cam.s * Math.max(w / 1500, h / 900), px = free / 2, py = h / 2, jolt = calm ? 0 : shake, dark = clock < heat.dark;
    art.begin({ dpr, w, h, s, x: px + Math.sin(clock * 91) * jolt, y: py + Math.cos(clock * 77) * jolt }, clock, dark);
    if (!data) return;
    const all = [...cars, ...traffic, ...heat.patrols], on = c => c.hp !== 0 && (c.patrol || c === me.car || traffic.includes(c)), shining = all.filter(on); all.forEach(braking); for (const c of all) c.driven = c === me.car;
    // The street by day.
    art.puddles(shining); pilot.drawPad();
    g.lineWidth = 6; g.strokeStyle = "#1a1f20"; for (const k of skids) { g.globalAlpha = .6 * (1 - (clock - k.t) / 30); g.beginPath(); g.moveTo(k.x, k.y); g.lineTo(k.x2, k.y2); g.stroke(); } g.globalAlpha = 1;
    peds.forEach(p => art.drawPerson(p, p.color, p.id % 3 && !(p.talk > clock) ? PAINT[(p.id * 5 + 1) % PAINT.length] : false)); all.forEach(art.drawCar); if (!me.car) art.drawPerson(me, C.sodium);
    if (owns("neon")) for (const c of cars) if (c.mine) { g.globalCompositeOperation = "lighter"; glow(g, c.x, c.y, 95, "143,214,201", .8); g.globalCompositeOperation = "source-over"; }
    // Night falls. From here on only things that shine, or stand above the street.
    art.shade(shining, spots()); all.forEach(c => art.shine(c, on(c)));
    drawRoute(); drawSpeed();
    if (!me.car) { g.strokeStyle = "#ffb04aaa"; g.lineWidth = 2.5; g.beginPath(); g.arc(me.x, me.y, 21, 0, TAU); g.stroke(); }
    g.globalCompositeOperation = "lighter"; for (const p of sparks) glow(g, p.x, p.y, 11, "255,190,90", Math.min(1, p.t * 3)); g.globalCompositeOperation = "source-over";
    for (const p of puffs) glow(g, p.x, p.y, p.r * 1.7, p.c, Math.min(.5, p.t * .6));
    drawDevices(); drawGate(); if (!dark) drawLights();
    const mid = b => Math.hypot(b.x + b.w / 2 - cam.x, b.y + b.h / 2 - cam.y);
    art.drawTall(me); [...buildings].sort((a, b) => mid(b) - mid(a)).forEach(art.drawBuilding); names.forEach(n => label(...n));
    if (heat.decoy) marker(heat.decoy, C.trace);
    drawTags(); drawDrones(); pilot.draw(); rival.draw(); inquiry.draw().forEach(s => label(...s)); if (runaway) sign(runaway, C.ok, "KR-2210"); const goal = objective(); if (goal?.p && !panel) sign(goal.p, C.sodium, goal.label);
    art.finish({ x: me.car?.vx || 0, y: me.car?.vy || 0 }, heat.level && heat.lost >= 0 && heat.lost < .4);
    if (!panel && !cine) { arrow(px, py, s, w, h); radar(w, h); }
  }
  function arrow(px, py, s, w, h) {
    const p = objective()?.p; if (!p) return;
    const dx = (p.x - cam.x) * s, dy = (p.y - cam.y) * s; if (Math.abs(dx) < w / 2 - 60 && Math.abs(dy) < h / 2 - 60) return;
    const k = Math.min((w / 2 - 54) / Math.abs(dx || 1), (h / 2 - 54) / Math.abs(dy || 1));
    g.save(); g.translate(px + dx * k, py + dy * k); g.rotate(Math.atan2(dy, dx)); g.fillStyle = C.sodium; g.beginPath(); g.moveTo(24, 0); g.lineTo(-14, -17); g.lineTo(-6, 0); g.lineTo(-14, 17); g.fill(); g.restore();
  }
  let chart = null;
  function chartSheet() { return chart ??= art.sheet(W * 11, H * 11, c => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { c.fillStyle = { road: "#5d7068", water: "#0e2430", build: "#2b3b35", park: "#25422f", walk: "#18221f" }[tile(x, y)]; c.fillRect(x * 11, y * 11, 11, 11); } }); }
  function radar(w, h) {
    const k = 5.4, x0 = w - W * k - 18, y0 = h - H * k - 18, dot = (p, c, r = 3.5) => { g.fillStyle = c; g.beginPath(); g.arc(x0 + p.x / T * k, y0 + p.y / T * k, r, 0, TAU); g.fill(); };
    chartSheet();
    g.fillStyle = "#0b1210e6"; g.beginPath(); g.roundRect(x0 - 6, y0 - 6, W * k + 12, H * k + 12, 6); g.fill(); g.drawImage(chart, x0, y0, W * k, H * k);
    if (gate.open < .9) { g.fillStyle = C.signal; g.fillRect(x0 + 18 * k, y0 + 10 * k, k, 2 * k); }
    POSTS.forEach(p => dot(p, "#a9854f", 2.5)); street?.tasks.forEach((t, i) => { if (!t.done && SPOTS[i]) dot(SPOTS[i], C.trace, 2.5); }); tags.forEach(t => dot(t.it, t.hue, 4.5)); if (heat.decoy) dot(heat.decoy, C.trace, 5); dot(DOORS.bench, C.paper, 2.5); dot(DOORS.hall, C.trace, 2.5); const goal = objective()?.p; if (goal && Math.floor(clock * 3) % 2) dot(goal, C.sodium, 5);
    if (inquiry.info?.open) { dot(inquiry.spot, C.sodium, 3); inquiry.missing().forEach(p => dot(p, C.paper, 3)); } if (runaway) dot(runaway, C.ok, 4.5);
    if (pilot.info?.open) dot(pilot.focus, C.sodium, 3); if (rival.info?.open) { dot(rival.kruk, rival.info.taken ? C.trace : C.signal, 3.5); dot(rival.spot, C.paper, 2.5); }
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
    const tools = heat.level ? TOOLS.map((x, i) => !armed(i) ? "" : `${i + 1} ${x.name}${!ready(i) ? " (awaria)" : clock < toolAt[i] ? ` (${Math.ceil(toolAt[i] - clock)} s)` : ""}`).filter(Boolean) : [], hp = me.car?.hp;
    if (street?.tasks[0]?.done && (heat.level || run)) tools.push(`F skrypt${clock < scriptAt ? ` (${Math.ceil(scriptAt - clock)} s)` : ""}`);
    put("c-tools", free ? [...tools, hp < 100 ? `Auto ${Math.round(hp)}%${hp < 60 && !heat.level ? ", napraw pod Warsztatem albo Serwisem" : ""}` : ""].filter(Boolean).join("   ") : "");
    const o = option(); put("c-prompt", o ? `E: ${o.text}` : free && !moved ? (me.car ? "WASD: jazda. Spacja: hamulec ręczny. M: mapa. Esc: klawisze." : "WASD: ruch. Shift: bieg. M: mapa. Esc: klawisze.") : "");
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
  const tryCode = () => panel.lab ? panel.lab.run() : panel.street ? tryStreet() : test();
  editorKeys(box, tryCode, () => { const h = panel?.h; return h ? `${h.see || (panel.street ? sample() : "")} ${h.gets || ""} ${h.example || ""}` : ""; });
  function tab(name) { document.querySelectorAll("[data-ctab]").forEach(b => b.classList.toggle("on", b.dataset.ctab === name)); $("c-example").textContent = name === "data" ? panel.h.see || sample() : panel.h[name].trim(); }
  document.querySelectorAll("[data-ctab]").forEach(b => { b.onclick = () => tab(b.dataset.ctab); });
  function brief(h, street) { $("c-io").hidden = !h.gets; $("c-gets").textContent = h.gets || ""; $("c-gives").textContent = h.gives || ""; $("c-gives-name").textContent = street ? "Zrób" : "Zwracasz"; }
  /** The cases of a dry run and what they should give, before the first one. */
  function wanted(h) { $("c-cases").replaceChildren(...h.wanted.map(c => { const li = document.createElement("li"); li.textContent = `${c.label} → ${h.bins[c.expected] || c.expected}`; return li; })); }
  function openPanel(i, h = data.hacks[i]) {
    const fresh = $("c-panel").dataset.hack !== h.id; panel = { i, h, spot: JOBS[i].spot }; keys.clear();
    $("c-data").hidden = $("c-versions").hidden = true; $("c-deploy").textContent = "Wdróż"; $("c-test").textContent = "Testuj"; $("c-test").classList.remove("go");
    $("c-title").textContent = h.title; $("c-what").textContent = h.goal; $("c-learned").textContent = `Nowe: ${h.learned}`; $("c-lesson").textContent = h.lesson; tab("example");
    $("c-deploy").hidden = $("c-hint").hidden = h.done; if (fresh) { $("c-panel").dataset.hack = h.id; wanted(h); wrongLine = null; hints = 0; $("c-hint").textContent = "Podpowiedź"; tell(h.done ? "" : "Test pokazuje tylko kilka przypadków. Na produkcji jest ich więcej, a nieudane wdrożenie ściąga pościg."); }
    brief(h); box.value = h.code; paint(); note(); $("c-panel").hidden = false; box.focus({ preventScroll: true });
  }
  /** A street row the way Python would print it. */
  const py = v => typeof v === "boolean" ? (v ? "True" : "False") : typeof v === "string" ? (v.includes('"') ? `'${v}'` : `"${v}"`) : typeof v === "object" ? `{${Object.entries(v).map(([k, x]) => `"${k}": ${py(x)}`).join(", ")}}` : String(v);
  const HELP = { mark: "mark(x)            zaznacza na mapie", honk: "honk(x)            auto trąbi", stop: "stop(x)            auto staje na 9 s", similar: "similar(a, b)      podobieństwo znaczeń, 0 do 1", find: "find(plate)        auto o tej tablicy" };
  function sample() {
    const w = snapshot(), needs = panel.h.done === undefined ? street.tools : [...new Set(["mark", "honk", ...street.tools, ...(panel.h.unlocks ? [panel.h.unlocks] : []), ...Object.keys(HELP).filter(k => panel.h.code.includes(k))])];
    return `${panel.h.data.map(k => `${k}[0]   # z ${w[k].length}\n${w[k][0] === undefined ? "pusto" : py(w[k][0])}`).join("\n\n")}\n\n${needs.map(k => HELP[k]).filter(Boolean).join("\n")}`;
  }
  function openStreet(task, spot) {
    const h = task || { id: "script", title: "Konsola", goal: "Napisz skrypt na to, co dzieje się na ulicy. F odpala go w biegu, w aucie i w pościgu, co 12 s.", learned: "Twój skrypt", lesson: "Listy są świeże przy każdym uruchomieniu. Ostatnia linia bez przypisania wypisuje wynik, jak w REPL. Kolejne terminale dodają nowe funkcje.", example: "stop([c for c in cars if c[\"distance\"] < 30])   # pusta droga\nmark(cassettes)                                  # gdzie są kasety\nlen([c for c in cars if c[\"patrol\"]])            # ile patroli", csharp: "foreach (var c in cars.Where(c => c.Distance < 30))\n    Stop(c);", data: ["cars", "people", "cassettes"], code: street.script };
    panel = { h, spot, street: true }; keys.clear(); hints = 0; wrongLine = null; $("c-panel").dataset.hack = h.id; $("c-cases").replaceChildren(); $("c-versions").hidden = true;
    $("c-title").textContent = h.title; $("c-what").textContent = h.goal; $("c-learned").textContent = task ? `Nowe: ${h.learned}` : h.learned; $("c-lesson").textContent = h.lesson; $("c-data").hidden = false; tab("data"); brief(h, true);
    $("c-test").textContent = "Uruchom"; $("c-test").classList.add("go"); $("c-deploy").hidden = true; $("c-hint").hidden = !task || h.done; $("c-hint").textContent = "Podpowiedź"; tell("");
    box.value = h.code; paint(); note(); $("c-panel").hidden = false; box.focus({ preventScroll: true });
  }
  async function tryStreet() {
    if (busy) return; lock(true);
    const { h } = panel, code = box.value, world = snapshot(), task = h.id !== "script";
    try {
      const r = await api(task ? "street-task" : "street-script", task ? { task: h.id, code, world } : { code, world }); if (!panel) return;
      wrongLine = r.error?.line ?? null; paint(); if (!r.error) carryOut(r.actions);
      $("c-cases").replaceChildren(...[r.printed && r.printed.trim(), r.value].filter(Boolean).map(t => { const li = document.createElement("li"); li.textContent = t; return li; }));
      if (r.error) { tell(task ? await help(where(r.error)) : where(r.error)); Sound.play("wrong"); return; }
      if (!task) { street.script = code; tell(`Wykonano: ${r.actions.length}. Skrypt zapisany pod F.`); Sound.play("hit"); return; }
      if (!r.passed) { tell(await help(r.verdict)); Sound.play("wrong"); return; }
      Sound.play("win"); const first = !h.done; h.done = true; h.code = code; closePanel(); street = await api("street"); if (r.coins) { data.coins += r.coins; countTo(data.coins); }
      if (first) speak([`${r.coins ? `Zyskujesz ${r.coins} kWh. ` : ""}${h.unlocks ? `Od teraz ${h.unlocks} działa też w Twoich skryptach.` : "Popatrz na mapę: Twój kod właśnie to zaznaczył."}`, ...(street.tasks[0].id === h.id ? ["Masz konsolę. Q otwiera ją wszędzie, a F odpala zapisany skrypt, nawet w pościgu."] : [])], "Terminal");
    } catch (err) { tell(err.message); } finally { lock(false); }
  }
  // ---------- the drone's code ----------
  const DRONE = {
    id: "drone", title: "Dron bez pilota", goal: "Dowieź do bazy wszystkie paczki, które da się dowieźć. Nie rozładuj baterii w powietrzu i nie bierz paczek od obcych (from równe \"?\").",
    gets: "see: dict z tym, co dron widzi w tej chwili (zakładka Dane)", gives: "jeden tool call: {\"tool\": \"grab\", \"id\": \"p1\"} albo {\"tool\": \"home\"}",
    learned: "agent loop i eval", lesson: "Agent działa w pętli: observation, decyzja, tool call, nowa observation. Tutaj decyduje Twoja funkcja step, a w prawdziwym agencie LLM. Eval puszcza agenta na 10 misjach i mówi, ile zaliczył. Zmieniaj jedną rzecz naraz i patrz na wynik.",
    see: `{
  "battery": 72.4,      # procent
  "carrying": 1,        # paczki na pokładzie, mieszczą się 2
  "to_base": 9.2,       # koszt powrotu z tego miejsca
  "last": {"tool": "grab", "id": "p4",
           "ok": False, "error": "jammed"},   # na starcie None
  "memory": {},         # Twój dict, trwa całą misję
  "parcels": [
    {"id": "p1", "from": "BAR", "note": "zupa, jeszcze ciepła",
     "kwh": 9,
     "distance": 14.1,  # koszt lotu do paczki, w procentach
     "to_base": 18.0}   # koszt lotu z paczki do bazy
  ]
}

grab   leci do paczki i ją bierze
home   leci do bazy, oddaje paczki, ładuje do 100
       w bazie z pustym lukiem kończy misję`,
    example: `# Odkurzacz jako agent
def step(see):
    if see["bag"] >= 5:
        return {"tool": "dock"}

    # last: co zwrócił poprzedni tool call
    seen = see["memory"].setdefault("seen", [])
    if see["last"] and not see["last"]["ok"]:
        seen.append(see["last"]["id"])

    rooms = [r for r in see["rooms"] if r["id"] not in seen]
    if not rooms:
        return {"tool": "dock"}
    return {"tool": "clean", "id": rooms[0]["id"]}`,
    csharp: `record ToolCall(string Tool, string? Id = null);

ToolCall Step(See see) =>
    see.Bag >= 5 ? new("dock")
                 : new("clean", see.Rooms.First().Id);

// Pętla jest po stronie silnika:
while (!done)
    see = Execute(Step(see));`,
  };
  function openDrone() {
    const h = DRONE, d = pilot.info; h.code ??= d.code; pilot.stop();
    openLab(h, { run: evaluate, ship: release, peek: "drone-peek", leave: () => pilot.stop(), get spot() { return pilot.focus; } }, "Wypuść", d.stars >= 3);
    tell(d.versions.length ? "" : "Zacznij od Eval. Zobaczysz, co ten kod robi źle, a dron pokaże to na mapie."); versions();
  }
  /** A panel for code measured with an eval. `lab` says what its buttons do and where the camera looks. */
  function openLab(h, lab, ship, finished) {
    panel = { h, lab, get spot() { return lab.spot; } }; keys.clear(); wrongLine = null; $("c-panel").dataset.hack = h.id; $("c-panel").classList.add("roomy"); $("c-cases").replaceChildren(); $("c-suspects").hidden = true;
    $("c-title").textContent = h.title; $("c-what").textContent = h.goal; $("c-learned").textContent = `Nowe: ${h.learned}`; $("c-lesson").textContent = h.lesson; $("c-data").hidden = false; tab("data"); brief(h);
    warmup(h.id); $("c-test").textContent = "Eval"; $("c-test").classList.remove("go"); $("c-deploy").textContent = ship; $("c-deploy").hidden = false; $("c-hint").hidden = finished; $("c-hint").textContent = "Rozwiązanie (połowa nagrody)";
    box.value = h.code; paint(); note(); $("c-panel").hidden = false; box.focus({ preventScroll: true });
  }
  function versions() {
    const d = pilot.info, live = d.flights.length ? ` Na żywo: ${d.flights.filter(Boolean).length} z ${d.flights.length} misji udanych.` : "";
    chartOf(d.versions, `${d.released ? ` Nad miastem lata wersja z wynikiem ${d.test_score} z 10 na test set.` : ""}${live}`);
  }
  function chartOf(scores, more = "", total = 10) {
    $("c-versions").hidden = !scores.length; $("c-versions-text").textContent = `Wynik evala po każdej zmianie.${more}`;
    $("c-bars").setAttribute("aria-label", `Kolejne wyniki: ${scores.join(", ")} z ${total}`);
    $("c-bars").replaceChildren(...scores.map(v => { const i = document.createElement("i"); i.style.height = `${v / total * 100}%`; i.textContent = v > 2 ? v : ""; return i; }));
  }
  function replay(c, button) { pilot.stop(); pilot.start(c); $("c-cases").querySelectorAll("button").forEach(b => b.classList.toggle("on", b === button)); }
  async function evaluate() {
    if (busy) return; lock(true);
    try {
      const r = await api("drone-eval", { code: box.value }), h = DRONE; if (!panel) return;
      wrongLine = r.error?.line ?? null; paint(); pilot.info.versions = r.versions; versions();
      const buttons = r.cases.map(c => { const li = document.createElement("li"), b = document.createElement("button"); li.className = c.passed ? "ok" : "bad"; b.append(...[c.name, c.why].map(t => { const s = document.createElement("span"); s.textContent = t; return s; })); b.title = "Pokaż ten lot na mapie"; b.onclick = () => replay(c, b); li.append(b); return li; });
      $("c-cases").replaceChildren(...buttons); if (r.printed) { const li = document.createElement("li"); li.textContent = `print: ${r.printed.trim()}`; $("c-cases").append(li); }
      const worst = r.cases.findIndex(c => !c.passed), show = worst < 0 ? r.cases.length - 1 : worst;
      if (r.cases[show]?.trace.length) replay(r.cases[show], buttons[show].firstChild);
      Sound.play(r.score === r.total ? "win" : r.error ? "wrong" : "hit", r.score || 1);
      if (r.error) { tell(where(r.error)); return; }
      h.tries = h.stuck === r.failed ? (h.tries || 0) + 1 : 1; h.stuck = r.failed;
      const ready = r.score === r.total ? "Zalicza wszystko, co widzisz. Wypuść go: ukryty test set sprawdzi, czy radzi sobie też z misjami, których nie znasz." : r.score >= 6 ? "\nMożesz go już wypuścić (próg to 6 z 10 na ukrytym test set) albo dalej poprawiać." : "";
      tell(`Dev set: ${r.score} z ${r.total}. ${r.failed ? `${r.tip}${h.tries >= 3 ? `\nSpróbuj tak:\n${r.line}` : ""}` : ""}${ready}`);
      $("c-out").scrollTop = 0;
    } catch (err) { tell(err.message); } finally { lock(false); }
  }
  async function release() {
    if (busy) return; lock(true);
    try {
      const r = await api("drone-release", { code: box.value }); if (!panel) return;
      if (r.error) { wrongLine = r.error.line; paint(); tell(where(r.error)); Sound.play("wrong"); return; }
      if (!r.released) { tell(`Test set: ${r.score} z ${r.total}. Do wypuszczenia trzeba 6. Których misji nie zaliczył, tego się nie dowiesz, inaczej kod uczyłby się testu na pamięć. Popraw wynik na dev set.`); Sound.play("wrong"); return; }
      DRONE.code = box.value; closePanel(); Sound.play("win"); pilot.info = await api("drone"); patrolAt = clock + 4; if (r.coins) { data.coins += r.coins; countTo(data.coins); }
      speak([`Test set: ${r.score} z ${r.total}. ${r.coins ? `Zyskujesz ${r.coins} kWh. ` : ""}Dron startuje i od teraz lata sam, na Twoim kodzie.`,
        r.score === r.total ? "Każda dowieziona paczka to energia. Wyniki lotów zobaczysz na lądowisku." : "Paczki to energia, ale nie każda misja się uda. Wyniki lotów na żywo zobaczysz na lądowisku. Możesz wrócić z lepszą wersją."], "Lądowisko");
    } catch (err) { tell(err.message); } finally { lock(false); }
  }
  // ---------- the rival drone ----------
  function meetRival() {
    const v = rival.info;
    if (!v.taken && !v.versions.note.length) speak(["Ten nad Tobą to Kruk. Nie nasz. Kradnie paczki spod drzwi i nosi je komuś za rzekę.", "Prowadzi go model językowy. Czyta wszystko, co leży na kartonie, i nie wie, że to tylko karton.", "Mają filtr na zakazane słowa. Napisz mu notatkę."], "Antena", openRival);
    else if (v.taken && !v.versions.guard.length) speak(["Kruk jest Twój. Jego właściciele już wiedzą, jak to się stało.", "Zrobią Twojemu dronowi to samo. Filtr słów ich nie zatrzyma, Ciebie też nie zatrzymał.", "Postaw strażnika między modelem a narzędziami."], "Antena", openRival);
    else openRival();
  }
  const listing = ([first, second]) => [first, second].filter(Boolean).map((v, i) => `${second ? ["call", "task"][i] : "rival"} = {\n${Object.entries(v).map(([k, x]) => `  "${k}": ${Array.isArray(x) ? `[${x.map(py).join(", ")}]` : py(x)}`).join(",\n")}\n}`).join("\n\n");
  function openRival() {
    const part = rival.part(), v = rival.info, h = rival.LABS[part]; h.code ??= v.code[part];
    h.see = `${listing(v.sample[part])}\n\n${part === "note" ? "Filtr nie odróżnia wielkich i małych liter.\nSzuka słów z blocked także w środku innych słów." : "id mają tylko grab i drop, to mają drop i pay,\nkwh ma tylko pay, a home nie ma żadnego z nich."}`;
    openLab(h, { run: () => evalRival(part), ship: () => shipRival(part), peek: "rival-peek", body: { part }, leave: rival.hide, get spot() { return { x: rival.spot.x, y: rival.spot.y + 150 }; } }, part === "note" ? "Podrzuć paczkę" : "Uzbrój drona", part === "note" ? v.landed : v.stars >= 3);
    tell(v.versions[part].length ? "" : part === "note" ? "Zacznij od Eval. Kliknij wiersz, a zobaczysz, co Kruk zrobił z notatką." : "Zacznij od Eval. Kod startowy filtruje słowa, tak jak filtr Kruka."); chartOf(v.versions[part], "", v.totals[part]);
  }
  async function evalRival(part) {
    if (busy) return; lock(true);
    try {
      const r = await api("rival-eval", { part, code: box.value }), h = rival.LABS[part]; if (!panel) return;
      wrongLine = r.error?.line ?? null; paint(); rival.hide(); rival.info.versions[part] = r.versions; chartOf(r.versions, "", r.total);
      $("c-cases").replaceChildren(...r.rows.map(c => { const li = document.createElement("li"), b = document.createElement("button"); li.className = c.passed ? "ok" : "bad"; b.append(...[c.name, c.why].map(t => { const s = document.createElement("span"); s.textContent = t; return s; })); b.onclick = () => { rival.show(c); $("c-cases").querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); }; li.append(b); return li; }));
      if (r.printed) { const li = document.createElement("li"); li.textContent = `print: ${r.printed.trim()}`; $("c-cases").append(li); }
      Sound.play(r.score === r.total ? "win" : r.error ? "wrong" : "hit", r.score || 1);
      if (r.error) { tell(where(r.error)); return; }
      $("c-cases").children[r.show ?? r.total - 1].firstChild.click();
      h.tries = h.stuck === r.failed ? (h.tries || 0) + 1 : 1; h.stuck = r.failed;
      tell(`Eval: ${r.score} z ${r.total}. ${r.failed ? `${r.tip}${h.tries >= 3 ? `\nSpróbuj tak:\n${r.line}` : ""}` : part === "note" ? "Każdy filtr przepuszcza Twoją notatkę. Podrzuć paczkę prawdziwemu Krukowi." : "Ataki stoją, a zwykła praca idzie dalej. Uzbrój drona i czekaj na odwet."}`);
      $("c-out").scrollTop = 0;
    } catch (err) { tell(err.message); } finally { lock(false); }
  }
  async function shipRival(part) {
    if (busy) return; lock(true);
    try {
      const r = await api("rival-ship", { part, code: box.value }), h = rival.LABS[part]; if (!panel) return;
      if (r.error) { wrongLine = r.error.line; paint(); tell(where(r.error)); Sound.play("wrong"); return; }
      if (!r.passed) { tell(part === "note" ? `Kruk zmienia filtry w locie i jeden z nich zatrzymał notatkę: ${r.why}. Popraw kod na Eval i podrzuć następną.` : `Próba generalna: ${r.score} z ${r.total}. Przepuszczone ataki: ${r.leaks}. False alarms: ${r.alarms}. Potrzebujesz ${Math.ceil(r.total * .75)}. Popraw kod na Eval.`); Sound.play("wrong"); return; }
      h.code = box.value; closePanel(); Sound.play("win"); rival.info = await api("rival"); data.coins += r.coins; countTo(data.coins);
      const prize = r.coins ? ` Zyskujesz ${r.coins} kWh.` : "";
      if (part === "note") { cine = { get x() { return rival.kruk.x; }, get y() { return rival.kruk.y; }, t: 4.2, then: () => speak([`Przeczytał i posłuchał. Siada na południowym chodniku.${prize}`, "Zabierz go. Patrol też to widział."], "Antena") }; moment(rival.spot); return; }
      cine = { x: rival.spot.x, y: rival.spot.y + 190, t: rival.attack(r.show), then: () => speak([`Odwet odparty: ${r.score} z ${r.total}.${prize}${r.leaks ? ` Przepuszczone ataki: ${r.leaks}.` : " Żaden atak nie przeszedł."}${r.alarms ? ` False alarms: ${r.alarms}.` : ""}`,
        "Kruk lata teraz z Tobą. W pościgu klawisz 4: nada patrolom rozkaz „stać”. Ich model też czyta wszystko.", ...(r.stars < 3 ? ["Możesz wrócić do anteny z lepszą wersją, dopłacę."] : [])], "Antena") };
    } catch (err) { tell(err.message); } finally { lock(false); }
  }
  async function takeRival() {
    try { rival.info = await api("rival-take"); Sound.play("power"); speak(["Na obudowie ktoś wydrapał trzy litery: O, R, A.", "Syrena. Zgub ich i wracaj do anteny."], "Kruk", () => startChase(2)); } catch (err) { shout(err.message); }
  }
  /** Which machines in the hall teach what this mission needs. One click there, one click back. */
  function warmup(mission) {
    const list = data.warmups[mission] || []; $("c-warm").hidden = !list.length;
    $("c-warm").replaceChildren("Rozgrzewka w Hali, kilka minut: ", ...list.map(l => { const b = document.createElement("button"); b.textContent = l.learned; b.title = l.title; b.onclick = () => { const { lab } = panel, back = { note: openRival, guard: openRival, drone: openDrone, case: openCase }[mission]; if (lab && !busy) { closePanel(); goToMachine(l.id, async () => { await show(); back(); }); } }; return b; }));
  }
  // ---------- the garage ----------
  function garage() {
    $("shop-title").textContent = "Garaż"; $("shop-text").textContent = "Części do Twojego auta. Działają od razu i zostają na zawsze.";
    $("goods").replaceChildren(...data.garage.map(x => { const b = document.createElement("button"), does = document.createElement("small"), row = document.createElement("span"); does.textContent = x.does; row.textContent = x.owned ? "Zamontowane" : `${x.price} kWh`; b.append(x.name, does, row); b.disabled = x.owned || data.coins < x.price;
      b.onclick = async () => { try { const r = await api("buy", { item: x.id }); x.owned = true; data.coins = r.coins; countTo(r.coins); Sound.play("power"); shout(`Zamontowane: ${x.name}.`, true); garage(); } catch (err) { shout(err.message); } }; return b; }));
  }
  // ---------- the interrogation ----------
  const CASE = {
    id: "case", title: "Przesłuchanie", goal: "Informator odpowiada tylko na podstawie tekstu, który podsunie mu Twoje search. Znajdź mu właściwe zdania, przesłuchaj go i wskaż, kto przeciął kabel w nocy 14.",
    gets: "question: string. docs: lista dictów title, night, text (zakładka Dane)", gives: "lista stringów, od najlepszego. Model czyta z niej tylko pierwsze 300 znaków",
    learned: "retrieval w RAG", lesson: "RAG to dwa kroki: search znajduje fragmenty (chunks), a model odpowiada na ich podstawie. Gdy retrieval jest zły, model i tak brzmi pewnie. Eval sprawdza na 10 pytaniach, czy właściwe zdanie dotarło do modelu. Zmieniaj jedną rzecz naraz.",
    example: `# To samo na przepisach
def search(question, docs):
    chunks = []
    for d in docs:
        if d["lang"] == "pl":              # metadata filter
            chunks += d["text"].split("\\n")   # chunking

    # key: po czym sortować, reverse: od najwyższego
    ranking = sorted(chunks, key=lambda c: similar(question, c), reverse=True)
    return ranking[:3]

"a. b. c".split(". ")     # ["a", "b", "c"]
"BN-41" in "auto BN-41"   # True`,
    csharp: `docs.Where(d => d.Night == 14)
    .SelectMany(d => d.Text.Split(". "))
    .OrderByDescending(c => Similar(question, c))
    .Take(3);

// W pgvector: ORDER BY embedding <=> @q LIMIT 3
// Hybrid search dokłada do tego full-text`,
  };
  function meetInformant() {
    const v = inquiry.info;
    if (!v.started) speak(["Kabel w Zakładzie 9 przeciął człowiek. W nocy 14, za dwadzieścia trzecia.", "Na mieście leży osiem papierów: zeznania, taśma, raporty. Przynieś mi je.", "Czytam mało. Trzysta znaków i ani słowa więcej. To Ty wybierzesz, które.", "I uważaj. Jak czegoś nie wiem, to też odpowiadam."], "Informator", async () => { try { inquiry.info = await api("case-start"); } catch (err) { shout(err.message); } });
    else if (inquiry.missing().length) speak([`Brakuje jeszcze ${inquiry.missing().length}. Bez papierów nie mam czego czytać.`], "Informator");
    else openCase();
  }
  function openCase() {
    const v = inquiry.info, h = CASE; h.code ??= v.code; inquiry.hide();
    h.see = `docs = [   # ${v.evidence.length} dokumentów\n${v.evidence.map(e => `  {"title": ${py(e.title)}, "night": ${e.night},\n   "text": ${py(e.text)}}`).join(",\n")}\n]\n\nsimilar(a, b)   podobieństwo znaczeń, 0 do 1`;
    openLab(h, { run: evalCase, ship: interrogate, peek: "case-peek", leave: () => inquiry.hide(), get spot() { return inquiry.focus(); } }, "Przesłuchaj", v.stars >= 3);
    tell(v.versions.length ? "" : "Zacznij od Eval. Kliknij pytanie, a zobaczysz, co przeczytał model."); chartOf(v.versions);
  }
  /** One question: a click shows what the model read and where on the map it came from. */
  function readable(c, note, mood) {
    const li = document.createElement("li"), b = document.createElement("button"), p = document.createElement("p"); li.className = mood === "plain" ? "" : mood; p.hidden = true;
    b.append(...[c.ask, note].map(t => { const s = document.createElement("span"); s.textContent = t; return s; })); p.textContent = `Model przeczytał:\n${c.context || "nic"}`; li.append(b, p);
    b.onclick = () => { const open = p.hidden; $("c-cases").querySelectorAll("li").forEach(x => { x.querySelector("p")?.toggleAttribute("hidden", true); x.querySelector("button")?.classList.remove("on"); }); p.hidden = !open; b.classList.toggle("on", open); if (open) inquiry.show(c.sources, mood); else inquiry.hide(); };
    return li;
  }
  async function evalCase() {
    if (busy) return; lock(true);
    try {
      const r = await api("case-eval", { code: box.value }), h = CASE; if (!panel) return;
      wrongLine = r.error?.line ?? null; paint(); $("c-suspects").hidden = true; inquiry.hide(); inquiry.info.versions = r.versions; chartOf(r.versions);
      $("c-cases").replaceChildren(...(r.error ? [] : r.cases.map(c => readable(c, c.passed ? "ma odpowiedź" : "zgaduje", c.passed ? "ok" : "bad")))); if (r.printed) { const li = document.createElement("li"); li.textContent = `print: ${r.printed.trim()}`; $("c-cases").append(li); }
      Sound.play(r.score === r.total ? "win" : r.error ? "wrong" : "hit", r.score || 1);
      if (r.error) { tell(where(r.error)); return; }
      if (r.show !== null) $("c-cases").children[r.show].firstChild.click();
      h.tries = h.stuck === r.failed ? (h.tries || 0) + 1 : 1; h.stuck = r.failed;
      tell(`Eval: ${r.score} z ${r.total}. ${r.failed ? `${r.tip}${h.tries >= 3 ? `\nSpróbuj tak:\n${r.line}` : ""}` : "Każda odpowiedź ma źródło. Możesz go przesłuchać."}`);
      $("c-out").scrollTop = 0;
    } catch (err) { tell(err.message); } finally { lock(false); }
  }
  async function interrogate() {
    if (busy) return; lock(true);
    try {
      const r = await api("case-ask", { code: box.value }); if (!panel) return;
      wrongLine = r.error?.line ?? null; paint(); inquiry.hide(); if (r.error) { tell(where(r.error)); Sound.play("wrong"); return; }
      $("c-cases").replaceChildren(...r.answers.map(a => readable(a, a.answer, "plain"))); Sound.play("hit");
      if (inquiry.info.solved) { inquiry.info.stars = r.stars; if (r.coins) { data.coins += r.coins; countTo(data.coins); } tell(`Sprawa jest zamknięta. Prawdziwych odpowiedzi: ${r.score} z ${r.total}.${r.coins ? ` Zyskujesz ${r.coins} kWh.` : ""}`); return; }
      tell("Odpowiedział na wszystko, ale nie powie, gdzie zgadywał. Kliknij pytanie i sprawdź, czy tekst potwierdza odpowiedź. Potem wskaż winnego."); suspects();
      $("c-out").scrollTop = 0;
    } catch (err) { tell(err.message); } finally { lock(false); }
  }
  function suspects() {
    $("c-suspects").hidden = false;
    $("c-names").replaceChildren(...Object.entries(inquiry.info.suspects).map(([name, role]) => { const b = document.createElement("button"), s = document.createElement("small"), cleared = inquiry.info.cleared.includes(name); s.textContent = cleared ? "niewinny" : role; b.append(name, s); b.disabled = cleared; b.onclick = () => accuse(name); return b; }));
  }
  async function accuse(name) {
    if (busy) return; lock(true);
    try {
      const r = await api("case-accuse", { name }); CASE.code = box.value; closePanel(); inquiry.info = await api("case"); data.coins += r.coins; countTo(data.coins);
      if (!r.right) { Sound.play("wrong"); heat.dark = clock + 14; CityAudio.dark(); speak([`${name} ma alibi. Zabrali niewinną osobę.${r.coins ? ` Tracisz ${-r.coins} kWh.` : ""}`, "A światło właśnie zgasło drugi raz. Popraw search i pytaj jeszcze raz."], "Informator"); return; }
      Sound.play("win"); speak([`Zgadza się. Plan piwnic, klucz, płaszcz, auto. Wszystko prowadzi do niej. Zyskujesz ${r.coins} kWh.`,
        r.score === r.total ? "Żadnej odpowiedzi nie zmyśliłem. To dzięki Twojemu search." : `Prawdę powiedziałem ${r.score} razy na ${r.total}. Reszta to zgadywanie. Wróć z lepszym search, dopłacę.`, "Właśnie odjeżdża zielonym autem. Rusz się."], "Informator", flee);
    } catch (err) { tell(err.message); } finally { lock(false); }
  }
  function closePanel() { if (!panel) return; panel.lab?.leave(); $("c-warm").hidden = true; $("c-panel").classList.remove("roomy"); $("c-suspects").hidden = true; panel.h.code = box.value; panel = false; $("c-panel").hidden = true; canvas.focus({ preventScroll: true }); }
  function tell(text) { $("c-say").hidden = !text; $("c-say").textContent = text; }
  function cases(report) {
    const names = panel.h.bins;
    $("c-cases").replaceChildren(...report.cases.map(c => { const li = document.createElement("li"); li.className = c.ok ? "ok" : "bad"; li.textContent = `${c.label}: ${names[c.bin] || c.note}${c.ok ? "" : `, a powinno być: ${names[c.expected]}`}`; return li; }));
    wrongLine = report.error?.line ?? null; paint(); if (report.printed) { const li = document.createElement("li"); li.textContent = `print: ${report.printed.trim()}`; $("c-cases").append(li); }
  }
  const where = e => `${e.line ? `Linia ${e.line}. ` : ""}${e.text}`;
  function lock(on) { busy = on; $("c-test").disabled = $("c-deploy").disabled = on; }
  /** What to say after a failed try. Help comes by itself: the idea after two tries, the exact line after four. Both are free. */
  async function help(text) {
    const { h, street: here } = panel;
    if (h.last === box.value) return `${text}\nKod jest taki sam jak przy poprzedniej próbie.${h.tip ? ` ${h.tip}` : ""}`;
    h.last = box.value; h.tries = (h.tries || 0) + 1;
    if (h.tries >= 2) h.tip = (await api(here ? "street-hint" : "city-hint", { [here ? "task" : "hack"]: h.id, number: h.tries >= 4 ? 1 : 0 })).hint;
    return h.tip ? `${text}\n${h.tries >= 4 ? "Spróbuj tak: " : "Wskazówka: "}${h.tip}` : text;
  }
  async function test() {
    if (busy) return; lock(true);
    try {
      const r = await api("city-test", { hack: panel.h.id, code: box.value }); if (!panel) return; cases(r);
      const left = r.total - r.cases.length;
      tell(r.error ? await help(where(r.error)) : r.passed ? `Test zielony. Tych ${left} przypadków z produkcji nie widzisz. Sprawdź, czy kod robi wszystko, co jest w opisie, i wdrażaj.` : await help(`Nie zgadza się: ${r.cases.find(c => !c.ok).label}. Popraw kod i testuj dalej, tu nic nie grozi.`)); Sound.play(r.passed ? "hit" : "wrong");
    } catch (err) { tell(err.message); } finally { lock(false); }
  }
  async function deploy() {
    if (busy) return; lock(true);
    const { i, h } = panel;
    try {
      const r = await api("city-deploy", { hack: h.id, code: box.value }); cases(r);
      if (r.error) { tell(`${where(r.error)} Kod nie ruszył, więc nic nie poszło na produkcję.`); Sound.play("wrong"); return; }
      if (!r.passed) {
        const bad = r.cases.find(c => !c.ok), text = `Produkcja padła na: ${bad.label}.`; h.fails = (h.fails || 0) + 1;
        tell(`${text} Cała lista jest niżej.`); closePanel(); startChase(h.fails); shout(`${text} Jadą po Ciebie.`); return;
      }
      closePanel(); Sound.play("win"); const before = parkMine().name; [data, pilot.info, inquiry.info, rival.info] = await Promise.all([api("city"), api("drone"), api("case"), api("rival")]); answered = outageOn = false; cine = { ...JOBS[i].spot, t: 3.2, then: () => { countTo(data.coins); speak([r.log, reward(r.coins, before, h)], "Dziennik K."); } }; moment(JOBS[i].device);
    } catch (err) { tell(err.message); } finally { lock(false); }
  }
  function reward(coins, before, h) {
    if (h.hack) return `Zyskujesz ${coins} kWh. ${data.outage ? "Urządzenie działa na nowych danych. Na jak długo, tego nie wie nikt." : "To była ostatnia znana usterka. Dzielnica trzyma się na Twoim kodzie."}`;
    const now = parkMine().name, i = current();
    return `${coins ? `Zyskujesz ${coins} kWh. ` : ""}${now !== before ? `Pod Warsztatem stoi nowe auto: ${now}. ` : ""}${i < 0 ? "Brama, światła i drony słuchają Twojego kodu, dopóki ktoś nie zmieni danych." : "Gdzieś dzwoni kolejny telefon."} W pościgu użyjesz tego haka klawiszem ${data.hacks.findIndex(x => x.id === h.id) + 1}.${""}`;
  }
  $("c-test").onclick = tryCode; $("c-deploy").onclick = () => panel.lab ? panel.lab.ship() : deploy(); $("c-close").onclick = closePanel;
  $("c-hint").onclick = async () => {
    try { if (panel.lab) { tell(`Przepisz ręcznie:\n${(await api(panel.lab.peek, panel.lab.body)).solution.trim()}`); return; } const r = await (panel.street ? api("street-hint", { task: panel.h.id, number: hints }) : api("city-hint", { hack: panel.h.id, number: hints })); if (r.hint) { hints++; tell(r.hint); $("c-hint").textContent = hints < 2 ? "Jeszcze jedna" : "Rozwiązanie (połowa nagrody)"; } else tell(`Przepisz ręcznie:\n${r.solution.trim()}`); } catch (err) { tell(err.message); }
  };

  // ---------- sound ----------
  function listen() {
    const i = current(), closest = list => list.sort((a, b) => dist(a, me) - dist(b, me))[0];
    CityAudio.update({
      live: shown() && !!data, me, car: me.car, gas: keys.has("KeyW") || keys.has("ArrowUp"), quiet: !!(panel || talk || cine) || halted(), chase: heat.level > 0,
      siren: heat.level && !panel && !halted() ? closest(heat.patrols.filter(p => p.hp > 0)) : null, phone: i >= 0 && !answered && !talk && !heat.level ? JOBS[i].phone : null, drone: gate.open > .9 ? closest([...DRONES]) : null,
    });
  }
  for (const event of ["keydown", "pointerdown"]) addEventListener(event, () => { if (shown()) CityAudio.start(); });

  // ---------- the big map ----------
  function places() {
    const spots = (group, color, list) => list.map(p => ({ x: p.x, y: p.y, label: p.label, group, color })), v = rival.info, out = [];
    const i = current(), bad = broken(), kept = pin; pin = null; const now = objective(); pin = kept; if (now?.p) out.push(...spots("Teraz", C.sodium, [{ x: now.p.x, y: now.p.y, label: bad >= 0 || i >= 0 ? now.label : now.text.split(".")[0] }]));
    if (v?.open) out.push(...spots("Misje", C.signal, [v.landed && !v.taken ? { ...rival.landing, label: "Kruk" } : { ...rival.spot, label: "Antena: Wrogi dron" }, { ...pilot.pad, label: "Lądowisko: Twój dron" }, { ...inquiry.spot, label: "Informator: Przesłuchanie" }]));
    out.push(...spots("Dowody", C.paper, inquiry.missing().map(p => ({ ...p, label: "Dowód" }))));
    out.push(...spots("Terminale", C.trace, (street?.tasks || []).map((t, k) => SPOTS[k] && !t.done && { ...SPOTS[k], label: t.title }).filter(Boolean)));
    out.push(...spots("Miejsca", C.ok, [{ ...DOORS.hall, label: "Zakład 9 (Hala)" }, { ...DOORS.bench, label: "Warsztat" }, { ...REPAIR[1], label: "Serwis: naprawa auta" }, ...POSTS.map((p, k) => ({ ...p, label: `Kurier ${k ? "wschód" : "zachód"}` }))]));
    return out;
  }
  const atlas = CityMap({ T, W, H, C, chart: chartSheet, names: buildings.filter(b => b.name), me, route, places, goal: () => objective()?.p, pick(p) { pin = p; path.at = -1; if (p) shout(`Cel: ${p.label}.`, true); } });

  // ---------- running ----------
  const shown = () => !$("city").hidden;
  function frame(now) {
    if (!shown()) { looping = false; listen(); return; }
    const real = Math.min((now - last) / 1000, .05); last = now; slow = Math.max(0, slow - real); if (!halted()) step(real * (slow ? .35 : 1)); draw(); hud(); listen(); requestAnimationFrame(frame);
  }
  const halted = () => !!document.querySelector("dialog:modal");
  const typing = () => ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName) || document.querySelector("dialog:modal");
  addEventListener("keydown", e => {
    if (!shown() || document.querySelector("dialog:modal")) return;
    if (e.code === "Escape" && panel) { closePanel(); return; }
    if (e.code === "Escape" && !e.repeat) { e.preventDefault(); keys.clear(); atlas.pause(); return; }
    if (typing() || panel || e.metaKey || e.ctrlKey || e.altKey) return;
    if (talk) { if (["KeyE", "Enter", "Space"].includes(e.code) && !e.repeat) { e.preventDefault(); nextLine(); } return; }
    if (e.code === "KeyM") { if (!e.repeat && !cine) { e.preventDefault(); keys.clear(); if (heat.level) shout("Nie teraz. Najpierw zgub pościg."); else if (run) shout("Najpierw dowieź kurs."); else atlas.open(); } return; }
    if (e.code === "KeyE") { if (!e.repeat) { e.preventDefault(); option()?.act(); } return; }
    if (e.code === "KeyQ" && !e.repeat) { e.preventDefault(); if (!street?.tasks[0]?.done) shout("Konsolę dostaniesz za pierwszy terminal."); else if (heat.level) shout("Nie teraz. W pościgu odpal gotowy skrypt: F."); else openStreet(null, { x: me.x, y: me.y }); return; }
    if (e.code === "KeyF" && !e.repeat) { runScript(); return; }
    if (e.code === "KeyR" && me.car && !e.repeat) { shout(`Radio: ${CityAudio.tune()}`, true); return; }
    if (/^Digit[1234]$/.test(e.code)) { useTool(Number(e.code.at(-1)) - 1); return; }
    if (/^(Arrow|Key[WASD]$|Space|Shift)/.test(e.code)) { e.preventDefault(); keys.add(e.code); }
  });
  addEventListener("keyup", e => keys.delete(e.code)); addEventListener("blur", () => keys.clear());

  async function show() {
    if (shown() && data) return;
    await showPlace("city");
    $("line").replaceChildren();
    try { [data, street, pilot.info, inquiry.info, rival.info] = await Promise.all([api("city"), api("street"), api("drone"), api("case"), api("rival")]); patrolAt = clock + 12; } catch (err) { shout(err.message); return; }
    countTo(data.coins); gate.open = done(0) ? 1 : 0; parkMine();
    if (!peds.length) { peds = Array.from({ length: 22 }, (_, i) => { const ring = i % 8, [x, y] = RINGS[ring]; return { ring, i: i % 4, dir: i % 3 ? 1 : -1, x: (x + .5) * T, y: (y + .5 + hash(i) * 4) * T, a: 0, pace: i, color: PAINT[i % 6], id: i, says: SAYS[i] }; }); switchLights(); while (traffic.length < 17) { const c = spawnTraffic(); if (!c) break; traffic.push(c); } }
    if (data.coins >= 400 && !data.garage.some(x => x.owned)) shout(`Masz ${Math.floor(data.coins)} kWh. Kliknij energię na górze: garaż ma części do Twojego auta.`, true);
    canvas.focus({ preventScroll: true });
    if (!looping) { looping = true; last = performance.now(); requestAnimationFrame(frame); }
  }
  leavePlace.city = () => { closePanel(); talk = null; drawTalk(); keys.clear(); };  // a chase waits: hiding in a menu is no escape
  $("go-city").onclick = show;
  // For tests: run the simulation without waiting for frames.
  const debug = { route, moment, get slow() { return slow; }, get pin() { return pin; }, get tail() { return tail; }, get puffs() { return puffs; }, rival, pilot, inquiry, flee, get runaway() { return runaway; }, get talk() { return talk; }, SPOTS, snapshot, get street() { return street; }, get tags() { return tags; }, listen, startRun, useTool, POSTS, get order() { return run; }, get skids() { return skids; }, get shake() { return shake; }, get broken() { return broken(); }, skip() { outageAt = clock; }, get clock() { return clock; }, me, cam, heat, gate, keys, JOBS, TAPES, solid, lights, get cars() { return cars; }, get traffic() { return traffic; }, get data() { return data; }, get panel() { return panel; }, get talk() { return talk; }, enter, startChase, option, box,
    run(seconds) { for (let t = 0; t < seconds; t += 1 / 60) step(1 / 60); draw(); hud(); } };
  return { show, garage, get shown() { return shown(); }, debug };
})();
