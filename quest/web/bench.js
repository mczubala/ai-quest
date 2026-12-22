"use strict";
// The workshop: files, a terminal and CI for one growing Python project. The server owns the truth; files live in player/ora.
const Bench = (() => {
  let data = null, job = null, file = null, aim = null, dirty = false, saving = null, busy = false, hints = 0, past = [], at = 0;
  const box = $("b-code");

  // ---------- files ----------
  function paint() {
    $("b-paint").innerHTML = box.value.split("\n").map((line, i) => `<span class="ln${i + 1 === aim ? " aim" : ""}">${color(line) || " "}</span>`).join("");
    $("b-paint").scrollTop = box.scrollTop; $("b-paint").scrollLeft = box.scrollLeft;
  }
  function note() {
    const line = box.value.split("\n")[box.value.slice(0, box.selectionStart).split("\n").length - 1];
    $("b-explain").textContent = (file.endsWith(".py") && explainLine(line)) || (file.endsWith(".py") ? "Kliknij linię kodu, a powiem, co robi." : "");
  }
  function drawFiles() {
    const top = Object.keys(data.files).filter(n => !n.includes("/")), deep = Object.keys(data.files).filter(n => n.includes("/"));
    let folder = "";
    $("b-files").replaceChildren(...[...deep, ...top].flatMap(name => {
      const b = document.createElement("button"), at = name.lastIndexOf("/") + 1, into = name.slice(0, at), head = document.createElement("span");
      const opens = into && into !== folder; folder = into; head.textContent = into;
      b.textContent = name.slice(at); b.title = name; if (into) b.dataset.deep = ""; b.className = name === file ? "on" : ""; b.setAttribute("role", "tab"); b.setAttribute("aria-selected", name === file);
      b.onclick = () => openFile(name);
      return opens ? [head, b] : [b];
    }));
  }
  function openFile(name, line = null) {
    if (dirty) save();
    file = name in data.files ? name : Object.keys(data.files)[0]; aim = line;
    box.value = data.files[file]; drawFiles(); paint(); note();
    if (line) {
      const start = box.value.split("\n").slice(0, line - 1).join("\n").length + (line > 1 ? 1 : 0);
      box.focus(); box.setSelectionRange(start, start);
      box.scrollTop = Math.max(0, (line - 5) * 24); paint(); note();
    }
  }
  function save() {
    dirty = false; data.files[file] = box.value;
    const sent = { file, text: box.value };
    saving = (saving || Promise.resolve()).then(() => api("save", sent)).catch(err => tell(err.message));
    return saving;
  }
  async function flush() { if (dirty) save(); await saving; }
  function takeFiles(files) {  // the terminal, or another editor, may have changed them
    data.files = files;
    if (dirty) return;
    if (!(file in files)) openFile(job.file);
    else if (files[file] !== box.value) { const pos = box.selectionStart; box.value = files[file]; box.setSelectionRange(pos, pos); paint(); }
    drawFiles();
  }
  let timer;
  box.addEventListener("input", () => { dirty = true; aim = null; data.files[file] = box.value; paint(); note(); clearTimeout(timer); timer = setTimeout(() => { if (dirty) save(); }, 500); });
  box.addEventListener("scroll", paint);
  document.addEventListener("selectionchange", () => { if (document.activeElement === box) note(); });
  editorKeys(box, () => command(past.at(-1) || job.commands[0]));
  window.addEventListener("focus", async () => { if (shown() && !busy && !dirty) try { takeFiles((await api("terminal", { line: "" })).files); } catch { /* the next action reports it */ } });

  // ---------- terminal ----------
  const PLACE = /File "([^"]+)", line (\d+)|^([\w./-]+\.py):(\d+)/;
  function row(text) {
    const div = document.createElement("div"), m = text.match(PLACE), name = m && (m[1] || m[3]).replace(/^\.\//, "");
    if (m && name in data.files) {
      const spot = document.createElement("button"); spot.textContent = m[0]; spot.title = "Pokaż to miejsce w edytorze";
      spot.onclick = () => openFile(name, +(m[2] || m[4]));
      div.append(text.slice(0, m.index), spot, text.slice(m.index + m[0].length));
    } else div.textContent = text;
    if (/^(E  |FAILED|ERROR)|^[\w.]*(Error|Exception|Exit)\b|: error:|^Found \d+ error|\d+ failed|^command not found/.test(text)) div.className = "err";
    else if (/^Success|\d+ passed/.test(text)) div.className = "good";
    else if (m && !(name in data.files)) div.className = "far";
    return div;
  }
  function print(text, cls) {
    if (!text) return;
    const rows = text.split("\n").map(row); if (cls) rows.forEach(r => { r.className = cls; });
    $("b-out").append(...rows); $("b-term").scrollTop = $("b-term").scrollHeight;
  }
  async function command(line) {
    line = line.trim(); if (busy || !line) return;
    if (past.at(-1) !== line) past.push(line); at = past.length;
    if (line === "clear") { $("b-out").replaceChildren(); return; }
    print(`ora $ ${line}`, "cmd"); lock(true);
    try {
      await flush();
      const res = await api("terminal", { line });
      takeFiles(res.files); print(res.output); if (!res.output) print(res.code ? `(kod wyjścia ${res.code})` : "(bez wyniku, kod wyjścia 0)", "far");
      Sound.play(res.code ? "wrong" : "hit");
    } catch (err) { print(err.message, "err"); }
    lock(false); $("b-line").focus(); $("b-term").scrollTop = $("b-term").scrollHeight;
  }
  $("b-form").onsubmit = e => { e.preventDefault(); const line = $("b-line").value; $("b-line").value = ""; command(line); };
  $("b-line").onkeydown = e => { const step = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (step) { e.preventDefault(); at = Math.max(0, Math.min(past.length, at + step)); $("b-line").value = past[at] || ""; } };
  $("b-term").onclick = e => { if (e.target.tagName !== "BUTTON" && !getSelection().toString()) $("b-line").focus(); };

  // ---------- job ----------
  function lock(on) { busy = on; for (const id of ["b-submit", "b-reset", "b-line"]) $(id).disabled = on; }
  function tell(text) { $("b-say").hidden = !text; $("b-say").textContent = text; }
  function tab(name) { document.querySelectorAll("[data-btab]").forEach(b => b.classList.toggle("on", b.dataset.btab === name)); $("b-example").textContent = job[name].trim(); }
  document.querySelectorAll("[data-btab]").forEach(b => { b.onclick = () => tab(b.dataset.btab); });
  function drawNav() {
    $("line").replaceChildren(...data.jobs.map((j, i) => {
      const b = document.createElement("button");
      b.innerHTML = `${i + 1}<small>${j.done ? "■" : ""}</small>`; b.disabled = !j.open; b.className = j.id === job.id ? "now" : "";
      b.title = j.open ? j.title : "Zamknij najpierw poprzednie zlecenie"; b.onclick = () => { if (!busy) showJob(j.id); };
      return b;
    }));
  }
  // A closed job can be read again, but the project always stays at the current one.
  function showJob(id) {
    job = data.jobs.find(j => j.id === id); hints = 0;
    const live = id === data.current && !job.done;
    $("b-win").hidden = true; $("b-job").hidden = false; $("b-actions").hidden = !live; $("b-ci").hidden = true;
    $("b-title").textContent = job.title; $("b-ticket").textContent = job.ticket; $("b-learned").textContent = `Nowe: ${job.learned}`; $("b-lesson").textContent = job.lesson;
    $("b-hint").textContent = "Podpowiedź"; tab("example"); tell(job.done ? `To zlecenie jest zamknięte. K. zostawił przy nim notatkę: ${job.log}` : "");
    $("b-chips").replaceChildren(...job.commands.map(c => { const b = document.createElement("button"); b.textContent = b.title = c; b.onclick = () => command(c); return b; }));
    drawNav();
  }
  async function load() { data = await api("jobs"); showJob(data.current); openFile(job.file); }

  function drawSteps(steps) {
    $("b-ci").hidden = false;
    $("b-ci").replaceChildren(...steps.map(s => {
      const li = document.createElement("li"), long = s.output.includes("\n");
      li.className = s.ok === true ? "ok" : s.ok === false ? "bad" : ""; li.textContent = `${s.name}: ${s.ok === true ? "OK" : s.ok === false ? "stop" : "nie doszło"}`;
      if (s.output) { const p = document.createElement("p"); p.textContent = long ? "Szczegóły są w terminalu." : s.output; li.append(p); if (long) print(s.output); }
      return li;
    }));
  }
  async function submit() {
    if (busy) return;
    lock(true); tell("CI sprawdza czystą kopię projektu..."); $("b-ci").hidden = true;
    try {
      await flush();
      const res = await api("submit"), id = job.id;
      tell(""); drawSteps(res.steps);
      if (!res.passed) Sound.play("wrong");
      else {
        await wait(900); Sound.play("win");
        data = await api("jobs"); countTo(data.coins);
        const next = data.jobs.find(j => j.id === data.current && !j.done);
        job = data.jobs.find(j => j.id === id); drawNav();
        $("b-job").hidden = $("b-actions").hidden = true; $("b-win").hidden = false;
        $("b-prize").textContent = `Umiesz już: ${job.learned}. ${res.coins ? `Dostajesz ${res.coins} kWh.` : ""}${next ? "" : " To było ostatnie zlecenie na dziś."}`;
        $("b-log").replaceChildren(res.log, Object.assign(document.createElement("footer"), { textContent: "K., poprzednia zmiana" }));
        $("b-next").hidden = !next; $("b-next").onclick = () => { showJob(data.current); openFile(job.file); $("b-out").replaceChildren(); };
        document.querySelectorAll("[data-brate]").forEach(b => { b.classList.remove("on"); b.disabled = false; b.onclick = () => { api("job-rate", { job: id, rating: b.dataset.brate }); document.querySelectorAll("[data-brate]").forEach(x => { x.disabled = true; }); b.classList.add("on"); }; });
        takeFiles(data.files); if (next) $("b-next").focus();
      }
    } catch (err) { tell(err.message); }
    lock(false);
  }
  $("b-submit").onclick = submit;
  $("b-hint").onclick = async () => {
    try {
      const res = await api("job-hint", { number: hints });
      if (res.hint) { hints++; tell(res.hint); $("b-hint").textContent = hints < job.hints ? "Jeszcze jedna" : "Rozwiązanie (połowa nagrody)"; }
      else { tell("Rozwiązanie jest w terminalu. Przepisz je ręcznie, wtedy zostanie w głowie."); for (const [name, text] of Object.entries(res.solution)) { print(`# ${name}`, "cmd"); print(text.trimEnd()); } }
    } catch (err) { tell(err.message); }
  };
  $("b-reset").onclick = async () => {
    if (busy || !confirm("Projekt wróci do początku tego zlecenia. Twoja obecna wersja zostanie w folderze player/ora-kopia.")) return;
    try { await flush(); data.files = (await api("job-reset")).files; openFile(job.file); tell("Projekt wrócił do początku zlecenia."); } catch (err) { tell(err.message); }
  };
  $("b-editor").onclick = async () => { try { await flush(); await api("editor"); } catch (err) { tell(err.message); } };

  const shown = () => !$("bench").hidden;
  function swap(on) { $("bench").hidden = !on; $("hall").hidden = on; $("go-bench").classList.toggle("on", on); $("go-hall").classList.toggle("on", !on); history.replaceState(null, "", on ? "#warsztat" : "/"); }
  async function show() {
    if (shown()) return;
    endHard();
    swap(true);
    try { await load(); if (!$("b-out").childElementCount) print("To prawdziwy projekt w folderze player/ora. Polecenia działają naprawdę, bez dostępu do sieci.", "far"); }
    catch (err) { tell(err.message); }
  }
  async function hide() { if (dirty) save(); swap(false); }
  $("go-bench").onclick = () => show();
  return { get shown() { return shown(); }, show, hide };
})();
