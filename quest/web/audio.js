"use strict";
// Everything the city plays is synthesised here: rain, engine, tyres, sirens, the phone and the car radio. No files.
const CityAudio = (() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const GEARS = [0, 110, 200, 310, 430, 620];
  const STATIONS = [
    { name: "wyłączone" },  // the radio waits until the player wants it
    { name: "Nocna fala", bpm: 88, roots: [0, -4, 3, -2], bass: "sawtooth", kick: [0, 8], snare: [4, 12], hat: [2, 6, 10, 14], line: [0, 3, 6, 8, 11, 14] },
    { name: "Podziemie", bpm: 116, roots: [0, 0, 1, -2], bass: "square", kick: [0, 4, 8, 12], snare: [12], hat: [2, 6, 10, 14, 15], line: [0, 2, 3, 7, 10, 11, 14] },
  ];
  const SCALE = [0, 3, 5, 7, 10, 12, 15];
  let ctx = null, n = null, station = 0, beat = 0, next = 0, tempo = 1;

  const amp = (to, v = 0) => { const a = ctx.createGain(); a.gain.value = v; a.connect(to); return a; };
  const filter = (to, type, hz, q = .7) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; f.connect(to); return f; };
  const osc = (to, type, hz) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = hz; o.connect(to); o.start(); return o; };
  const hiss = (to, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = n.noise; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(); return s; };
  const aim = (param, v, t = .08) => param.setTargetAtTime(v, ctx.currentTime, t);

  function start() {
    if (n || !Sound.on) return;
    ctx = Sound.ctx ??= new AudioContext(); if (ctx.state === "suspended") ctx.resume();
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    n = { noise };
    const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -14; limit.ratio.value = 6; limit.attack.value = .001; limit.connect(amp(ctx.destination, .72));
    n.out = amp(limit); n.world = filter(n.out, "lowpass", 16000);
    n.rain = amp(n.world); hiss(filter(filter(n.rain, "lowpass", 2200), "highpass", 350));
    n.hum = amp(n.world); hiss(filter(n.hum, "lowpass", 220), .5);
    n.engine = amp(n.out); n.tone = filter(n.engine, "lowpass", 600, 1.2);
    n.pistons = [["sawtooth", 1, .5], ["square", .5, .32], ["sawtooth", 2.01, .3]].map(([type, k, v]) => ({ k, o: osc(amp(n.tone, v), type, 50 * k) }));
    n.tyres = amp(n.out); hiss(filter(n.tyres, "bandpass", 1700, 2.5)); n.squeal = osc(amp(n.tyres, .12), "triangle", 820);
    const placed = () => { const p = ctx.createStereoPanner(); p.connect(n.world); return { pan: p.pan, v: amp(p) }; };
    n.siren = placed(); n.wail = osc(filter(n.siren.v, "lowpass", 1700), "square", 600);
    n.phone = placed(); osc(n.phone.v, "triangle", 1180); osc(n.phone.v, "sine", 1475);
    n.drone = placed(); osc(n.drone.v, "sawtooth", 172); osc(n.drone.v, "sawtooth", 179);
    n.radio = filter(amp(n.out, 1), "lowpass", 5200); n.set = amp(n.radio);
  }

  /** One short sound that ends by itself. */
  function blip(to, type, hz, at, len, vol, slide = hz) {
    const v = amp(to), o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(hz, at); o.frequency.exponentialRampToValueAtTime(slide, at + len);
    v.gain.setValueAtTime(vol, at); v.gain.exponentialRampToValueAtTime(.0008, at + len); o.connect(v); o.start(at); o.stop(at + len); o.onended = () => v.disconnect();
  }
  function burst(to, type, hz, at, len, vol) {
    const v = amp(to), s = ctx.createBufferSource(); s.buffer = n.noise; s.connect(filter(v, type, hz));
    v.gain.setValueAtTime(vol, at); v.gain.exponentialRampToValueAtTime(.0008, at + len); s.start(at, Math.random()); s.stop(at + len); s.onended = () => v.disconnect();
  }

  function sequence(chase) {
    const s = STATIONS[station], now = ctx.currentTime;
    if (!s.bpm) return;
    if (next < now) next = now + .05;
    tempo += ((chase ? 1.28 : 1) - tempo) * .02;
    while (next < now + .22) {
      const step = beat % 16, bar = Math.floor(beat / 16), root = 55 * 2 ** (s.roots[bar % 4] / 12), len = 15 / (s.bpm * tempo), to = n.set;
      if (s.kick.includes(step) || (chase && step % 4 === 0)) blip(to, "sine", 130, next, .22, .34, 42);
      if (s.snare.includes(step)) burst(to, "bandpass", 1600, next, .16, .3);
      if (s.hat.includes(step) || chase) burst(to, "highpass", 7000, next, .04, .1);
      if (s.line.includes(step) || (chase && step % 2 === 0)) blip(to, s.bass, root * (step % 8 === 6 ? 2 : 1), next, len * 1.7, .16);
      if (step === 0) for (const k of [0, 3, 7]) blip(to, "triangle", root * 4 * 2 ** (k / 12), next, len * 15, .07);
      if ((chase || bar % 4 > 1) && Math.random() < (chase ? .6 : .3)) blip(to, "triangle", root * 8 * 2 ** (SCALE[Math.floor(Math.random() * SCALE.length)] / 12), next, len * 3, .08);
      next += len; beat++;
    }
  }

  /** Where a sound is: louder when near, on the side it comes from. */
  function place(node, from, me, reach, loud) {
    if (!from) { aim(node.v.gain, 0); return; }
    const near = clamp(1 - Math.hypot(from.x - me.x, from.y - me.y) / reach, 0, 1);
    aim(node.v.gain, near * near * loud); aim(node.pan, clamp((from.x - me.x) / 600, -.9, .9));
  }

  /** Called every frame with what is happening around the player. */
  function update(s) {
    if (!n) return;
    const live = s.live && Sound.on && !document.hidden;
    aim(n.out.gain, live ? 1 : 0, .15); if (!live) return;
    const t = ctx.currentTime, car = s.car, v = car ? Math.abs(car.f || 0) : 0, gear = Math.max(1, GEARS.findIndex(top => v < top)), low = GEARS[gear - 1] * .6;
    const rpm = car ? clamp((v - low) / (GEARS[gear] - low), 0, 1) : 0, hz = 46 + rpm * 88 + (gear > 1 ? 12 : 0);
    aim(n.world.frequency, s.quiet ? 700 : car ? 5200 : 16000, .2);
    const full = Sound.mode === "on", gust = .5 + .5 * Math.sin(t / 7) * Math.sin(t / 3.1);  // rain comes and goes
    aim(n.rain.gain, full ? .008 + .018 * gust : 0, .8); aim(n.hum.gain, full ? .05 : 0, .5);
    aim(n.engine.gain, car && !s.quiet && car.hp > 0 ? .035 + (s.gas ? .055 : 0) : 0);
    aim(n.tone.frequency, 380 + rpm * 800 + (s.gas ? 400 : 0)); n.pistons.forEach(p => aim(p.o.frequency, hz * p.k, .04));
    aim(n.tyres.gain, car && !s.quiet ? clamp((car.slip - 60) / 260, 0, 1) * .34 : 0, .05); aim(n.squeal.frequency, 700 + v * .5);
    place(n.siren, s.siren, s.me, 1500, .1); aim(n.wail.frequency, 720 + Math.sin(t * 3.2) * 260, .03);
    const ring = t % 5; place(n.phone, ring < .45 || (ring > .65 && ring < 1.1) ? s.phone : null, s.me, 1700, .2);
    place(n.drone, s.drone, s.me, 400, .025);
    aim(n.set.gain, car && full && !s.quiet ? 1 : 0, .2); if (car && full) sequence(s.chase);
  }

  const when = f => (...a) => { if (n && Sound.on) f(ctx.currentTime, ...a); };
  return {
    start, update,
    thud: when((t, force) => { const k = clamp(force / 420, .25, 1); burst(n.out, "lowpass", 900, t, .28, .75 * k); blip(n.out, "sine", 110, t, .25, .6 * k, 38); if (k > .6) burst(n.out, "highpass", 3800, t + .03, .35, .2 * k); }),
    honk: when((t, from, me) => { const k = clamp(1 - Math.hypot(from.x - me.x, from.y - me.y) / 700, 0, 1) * .09; if (k) for (const hz of [370, 466]) blip(n.world, "sawtooth", hz, t, .4, k); }),
    gate: when(t => { for (const at of [0, .12, .24]) blip(n.out, "sawtooth", 90, t + at, .2, .22, 45); burst(n.out, "lowpass", 1400, t + .34, .3, .6); }),
    dark: when(t => { blip(n.out, "sawtooth", 240, t, .9, .2, 28); }),
    decoy: when(t => { for (let i = 0; i < 5; i++) blip(n.out, "square", 900 + i * 180, t + i * .07, .06, .07); }),
    alarm: when(t => { for (const at of [0, .3, .6]) blip(n.out, "square", 620, t + at, .2, .09, 480); }),
    tune() { station = (station + 1) % STATIONS.length; beat = 0; if (n && Sound.on) burst(n.set, "bandpass", 2600, ctx.currentTime, .3, .4); return STATIONS[station].name; },
  };
})();
