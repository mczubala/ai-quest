"use strict";
// The big map (M) and the pause screen (Esc). Both are modal, and the city stands still while one is open.
const CityMap = ({ T, W, H, C, chart, names, me, route, places, goal, pick }) => {
  const canvas = $("m-canvas"), g = canvas.getContext("2d"), K = 24;
  let list = [], over = null;
  const spot = p => [p.x / T * K, p.y / T * K];
  function draw() {
    canvas.width = W * K; canvas.height = H * K; g.drawImage(chart(), 0, 0, W * K, H * K);
    g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
    const write = (text, x, y, color, size) => { g.font = `700 ${size}px "DIN Condensed","Avenir Next Condensed",sans-serif`; x = Math.max(g.measureText(text).width / 2 + 6, Math.min(W * K - g.measureText(text).width / 2 - 6, x)); g.lineWidth = 5; g.strokeStyle = "#0b1210"; g.strokeText(text, x, y); g.fillStyle = color; g.fillText(text, x, y); };
    for (const b of names) write(b.name, ...spot({ x: b.x + b.w / 2, y: b.y + b.h / 2 }), "#a9b5aa", 21);
    const aim = over || goal(), path = aim ? route(aim) : [];
    if (path.length) { g.strokeStyle = C.sodium; g.lineWidth = 5; g.beginPath(); path.forEach((p, i) => g[i ? "lineTo" : "moveTo"](...spot(p))); g.stroke(); }
    for (const p of list) { const [x, y] = spot(p); g.fillStyle = "#0b1210"; g.beginPath(); g.arc(x, y, p === over ? 12 : 9, 0, Math.PI * 2); g.fill(); g.fillStyle = p.color; g.beginPath(); g.arc(x, y, p === over ? 9 : 6, 0, Math.PI * 2); g.fill(); }
    if (over) write(over.label, spot(over)[0], spot(over)[1] < 40 ? spot(over)[1] + 26 : spot(over)[1] - 24, C.paper, 24);
    const [x, y] = spot(me); g.save(); g.translate(x, y); g.rotate(me.a); g.fillStyle = "#fff"; g.strokeStyle = "#0b1210"; g.lineWidth = 3; g.beginPath(); g.moveTo(14, 0); g.lineTo(-9, -9); g.lineTo(-4, 0); g.lineTo(-9, 9); g.closePath(); g.stroke(); g.fill(); g.restore();
  }
  const choose = p => { pick(p); $("map").close(); };
  function open() {
    list = places(); over = null; const groups = Map.groupBy ? Map.groupBy(list, p => p.group) : list.reduce((m, p) => m.set(p.group, [...(m.get(p.group) || []), p]), new Map());
    $("m-list").replaceChildren(...[...groups].flatMap(([name, all]) => { const h = document.createElement("h3"); h.textContent = name; return [h, ...all.map(p => { const b = document.createElement("button"), i = document.createElement("i"); i.style.background = p.color; b.append(i, p.label); b.onclick = () => choose(p); b.onpointerenter = b.onfocus = () => { over = p; draw(); }; return b; })]; }));
    $("map").showModal(); $("m-main").focus(); over = null; draw();
  }
  const under = e => { const r = canvas.getBoundingClientRect(), p = { x: (e.clientX - r.left) / r.width * W * T, y: (e.clientY - r.top) / r.height * H * T }; return { p, near: list.map(q => [Math.hypot(q.x - p.x, q.y - p.y), q]).filter(([d]) => d < T * 1.1).sort((a, b) => a[0] - b[0])[0]?.[1] }; };
  canvas.onpointermove = e => { const { near } = under(e); if ((near || null) !== over) { over = near || null; draw(); } canvas.style.cursor = near ? "pointer" : "crosshair"; };
  canvas.onclick = e => { const { p, near } = under(e); choose(near || { ...p, label: "Twój punkt" }); };
  $("m-main").onclick = () => choose(null); $("m-close").onclick = () => $("map").close();
  $("map").addEventListener("keydown", e => { if (e.code === "KeyM") { e.preventDefault(); e.stopPropagation(); $("map").close(); } });
  $("p-resume").onclick = () => $("pause").close(); $("p-map").onclick = () => { $("pause").close(); open(); };
  for (const id of ["map", "pause"]) $(id).addEventListener("close", () => $("streets").focus({ preventScroll: true }));
  return { open, pause: () => $("pause").showModal() };
};
