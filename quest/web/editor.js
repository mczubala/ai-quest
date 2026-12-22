"use strict";
// Typing help for every code box: indenting, pairs, comments, and names the code can use.
const PAIRS = { "(": ")", "[": "]", "{": "}", '"': '"', "'": "'" };
const PYTHON = ["return", "continue", "break", "append", "len", "sorted", "range", "enumerate", "print", "True", "False", "None", "lambda", "isinstance", "strip", "lower", "upper", "split", "replace", "startswith", "items", "join", "reverse", "import", "async", "await", "except"];

function insert(text) { document.execCommand("insertText", false, text); }  // keeps undo working
/** The quote that is open at the end of the line, "#" in a comment, or "". */
function openQuote(line) {
  let open = "";
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (open) { if (c === "\\") i++; else if (c === open) open = ""; }
    else if (c === "#") return "#";
    else if (c === '"' || c === "'") open = c;
  }
  return open;
}
/** What fits at the caret: keys of known dicts after [" or .get(", otherwise names. `data` shows what the code receives. */
function completions(before, code, data) {
  const line = before.split("\n").pop(), key = line.match(/(?:\[|\.get\()\s*["']([\w-]*)$/), word = line.match(/(?:^|[^\w"'])([A-Za-z_]\w+)$/), found = (text, at) => [...text.matchAll(at)].map(m => m[1]);
  if (!key && (!word || openQuote(line))) return { typed: "", list: [] };
  const typed = (key || word)[1], keys = [...found(data, /["']([\w-]+)["']\s*:/g), ...found(code, /(?:\[|\.get\()\s*["']([\w-]+)["']/g)];
  const plain = code.replace(/#.*|"[^"\n]*"|'[^'\n]*'/g, ""), names = key ? keys : [...found(plain, /\b([A-Za-z_]\w+)\b/g), ...found(data, /\b([a-z_]\w+)\(/g), ...PYTHON];
  const list = [...new Set(names)].filter(n => n.startsWith(typed) && n !== typed);
  return { typed, list: list.slice(0, 6) };
}

/** `data()` returns the text that describes the input, or null in a file that is not Python. */
function editorKeys(box, onRun, data = () => "") {
  const menu = document.createElement("ul"); menu.className = "suggest"; menu.hidden = true; box.after(menu);
  let picked = 0, moved = false, typed = "";
  const hide = () => { menu.hidden = true; };
  const mark = () => [...menu.children].forEach((li, i) => li.classList.toggle("on", i === picked));
  const accept = i => { const word = menu.children[i].textContent; hide(); box.focus({ preventScroll: true }); insert(word.slice(typed.length)); hide(); };
  const line = () => box.value.slice(0, box.selectionStart).split("\n").pop();

  function suggest() {
    const known = data(); if (known === null || box.selectionStart !== box.selectionEnd || document.activeElement !== box || /^\w/.test(box.value.slice(box.selectionStart))) { hide(); return; }
    const got = completions(box.value.slice(0, box.selectionStart), box.value, known); typed = got.typed; picked = 0; moved = false;
    menu.replaceChildren(...got.list.map((n, i) => { const li = document.createElement("li"); li.textContent = n; li.onpointerdown = e => { e.preventDefault(); accept(i); }; return li; })); mark();
    menu.hidden = !got.list.length; if (!menu.hidden) place();
  }
  /** Under the caret, measured on the coloured copy of the code that lies below the text box. */
  function place() {
    const row = box.value.slice(0, box.selectionStart).split("\n"), copy = box.parentElement.querySelector(".ln").parentElement.children[row.length - 1], frame = box.parentElement.getBoundingClientRect();
    let left = row.at(-1).length, at = copy.getBoundingClientRect();
    const walk = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT), range = document.createRange();
    for (let n; (n = walk.nextNode());) { if (left <= n.length) { range.setStart(n, left); range.collapse(true); const r = range.getBoundingClientRect(); if (r.height) at = r; break; } left -= n.length; }
    const y = at.bottom - frame.top + 4, x = at.left - frame.left;
    menu.style.left = `${Math.max(4, Math.min(x, frame.width - menu.offsetWidth - 6))}px`; menu.style.top = `${y + menu.offsetHeight > frame.height ? Math.max(2, at.top - frame.top - menu.offsetHeight - 4) : y}px`;
  }
  /** Rewrites the selected lines and keeps them selected. */
  function lines(change) {
    const from = box.value.lastIndexOf("\n", box.selectionStart - 1) + 1, single = box.selectionStart === box.selectionEnd, caret = box.selectionStart, last = box.value.indexOf("\n", Math.max(from, box.selectionEnd - (single ? 0 : 1))), to = last < 0 ? box.value.length : last;
    const old = box.value.slice(from, to), text = change(old.split("\n")).join("\n"); if (text === old) return;
    box.setSelectionRange(from, to); if (text) insert(text); else document.execCommand("delete");
    if (single) { const at = Math.max(from, caret + text.length - old.length); box.setSelectionRange(at, at); } else box.setSelectionRange(from, from + text.length);
  }
  const dedent = rows => rows.map(r => r.replace(/^ {1,4}/, ""));
  const comment = rows => { const busy = rows.filter(r => r.trim()), off = busy.length && busy.every(r => /^\s*#/.test(r)); return rows.map(r => !r.trim() ? r : off ? r.replace(/^(\s*)# ?/, "$1") : r.replace(/^(\s*)/, "$1# ")); };

  box.addEventListener("keydown", e => {
    const run = e.key === "Enter" && (e.metaKey || e.ctrlKey), stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (!menu.hidden && !run && !e.isComposing) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { stop(); picked = (picked + (e.key === "ArrowDown" ? 1 : -1) + menu.children.length) % menu.children.length; moved = true; mark(); return; }
      if (e.key === "Tab" && !e.shiftKey || e.key === "Enter" && moved) { stop(); accept(picked); return; }
      if (e.key === "Escape") { stop(); hide(); return; }
    }
    const single = box.selectionStart === box.selectionEnd, before = line(), next = box.value[box.selectionStart] || "", quote = openQuote(before);
    if (run) { e.preventDefault(); hide(); onRun(); }
    else if (e.key === "/" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); lines(comment); }
    else if (e.metaKey || e.ctrlKey || e.altKey && !PAIRS[e.key] && !Object.values(PAIRS).includes(e.key)) return;
    else if (e.key === "Tab" && e.shiftKey) { if (!single || /^ /.test(box.value.slice(box.value.lastIndexOf("\n", box.selectionStart - 1) + 1))) { e.preventDefault(); lines(dedent); } }
    else if (e.key === "Tab") { e.preventDefault(); if (single) insert("    "); else lines(rows => rows.map(r => r && `    ${r}`)); }
    else if (e.key === "Enter") { e.preventDefault(); insert("\n" + before.match(/^ */)[0] + (before.trimEnd().endsWith(":") ? "    " : "")); }
    else if (e.key === "Backspace" && single && before && !before.trim() && before.length % 4 === 0) { e.preventDefault(); box.setSelectionRange(box.selectionStart - 4, box.selectionStart); document.execCommand("delete"); }
    else if (e.key === "Backspace" && single && PAIRS[before.at(-1)] === next && next) { e.preventDefault(); box.setSelectionRange(box.selectionStart - 1, box.selectionStart + 1); document.execCommand("delete"); }
    else if (single && next === e.key && Object.values(PAIRS).includes(e.key) && (!/["']/.test(e.key) || quote === e.key)) { e.preventDefault(); box.setSelectionRange(box.selectionStart + 1, box.selectionStart + 1); hide(); }
    else if (PAIRS[e.key] && !single) { e.preventDefault(); const from = box.selectionStart, text = box.value.slice(from, box.selectionEnd); insert(e.key + text + PAIRS[e.key]); box.setSelectionRange(from + 1, from + 1 + text.length); }
    else if (PAIRS[e.key] && !quote && /^$|[\s)\]},:]/.test(next) && !before.endsWith(e.key + e.key) && !(/["']/.test(e.key) && /\w$/.test(before) && !/(^|\W)[fr]$/i.test(before))) { e.preventDefault(); insert(e.key + PAIRS[e.key]); box.setSelectionRange(box.selectionStart - 1, box.selectionStart - 1); suggest(); }
  });
  box.addEventListener("input", () => setTimeout(suggest)); box.addEventListener("blur", hide); box.addEventListener("scroll", hide); box.addEventListener("pointerdown", hide);
  box.addEventListener("keyup", e => { if (/^(Arrow(Left|Right)|Home|End)$/.test(e.key)) hide(); });
}
