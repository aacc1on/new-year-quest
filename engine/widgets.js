// New puzzle widgets: wordoku (with ring sets), memory, logic grid, sliding picture, terminal.
(() => {
  "use strict";
  const { load, save, norm, decrypt, celebrate } = KQ;
  const W = KQ.WIDGETS;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ---------- Wordoku: data-letters, data-puzzle, data-rings='{"hazel":[..],"dark":[..]}' ----------
  W.wordoku = (el, n) => {
    const L = el.dataset.letters.replace(/\s/g, ""), P = el.dataset.puzzle, R = JSON.parse(el.dataset.rings || "{}");
    const k = "w" + n, st = load(k, {});
    const g = document.createElement("div");
    g.className = "wordoku";
    const cells = [...P].map((ch, i) => {
      const cell = document.createElement("div");
      cell.className = "wcell";
      for (const [name, idx] of Object.entries(R)) if (idx.includes(i)) cell.classList.add("ring-" + name);
      const inp = document.createElement("input");
      inp.maxLength = 1; inp.setAttribute("aria-label", `row ${Math.floor(i / 9) + 1} column ${i % 9 + 1}`);
      if (ch !== ".") { inp.value = ch; inp.readOnly = true; cell.classList.add("given"); inp.tabIndex = -1; }
      else inp.value = st[i] || "";
      inp.addEventListener("input", () => {
        const v = inp.value.toUpperCase().slice(-1);
        inp.value = L.includes(v) ? v : "";
        st[i] = inp.value; save(k, st); check();
        if (inp.value) cells.slice(i + 1).find((c) => !c.readOnly && !c.value)?.focus();
      });
      inp.addEventListener("keydown", (e) => {
        const mv = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -9, ArrowDown: 9 }[e.key];
        if (mv) { e.preventDefault(); cells[(i + mv + 81) % 81].focus(); }
        if (e.key === "Backspace" && !inp.readOnly) { inp.value = ""; st[i] = ""; save(k, st); check(); }
      });
      cell.appendChild(inp); g.appendChild(cell); return inp;
    });
    function check() { // mark letters that repeat in a row, column or box (never reveals the solution)
      cells.forEach((c) => c.parentElement.classList.remove("clash"));
      const groups = [];
      for (let a = 0; a < 9; a++) groups.push(
        [...Array(9)].map((_, j) => a * 9 + j), [...Array(9)].map((_, j) => j * 9 + a),
        [...Array(9)].map((_, j) => (Math.floor(a / 3) * 3 + Math.floor(j / 3)) * 9 + (a % 3) * 3 + (j % 3)));
      for (const grp of groups) {
        const seen = {};
        grp.forEach((i) => { const v = cells[i].value; if (v) (seen[v] ||= []).push(i); });
        Object.values(seen).forEach((ix) => ix.length > 1 && ix.forEach((i) => !cells[i].readOnly && cells[i].parentElement.classList.add("clash")));
      }
      const done = cells.every((c) => c.value) && !g.querySelector(".clash");
      g.classList.toggle("solved", done);
    }
    el.replaceWith(g); check();
  };

  // ---------- Memory: data-word="WHISKERS" data-faces='["😺",...]' ----------
  W.memory = (el, n) => {
    const word = el.dataset.word, faces = JSON.parse(el.dataset.faces);
    const k = "m" + n, st = load(k, { order: null, found: [], tries: 0 });
    if (!st.order) { st.order = shuffle([...word].flatMap((_, i) => [i, i])); save(k, st); }
    const box = document.createElement("div");
    box.innerHTML = `<div class="slots">${[...word].map((_, i) => `<span data-i="${i}"></span>`).join("")}</div>
      <div class="memory">${st.order.map((p, i) => `<button type="button" class="mcard" data-i="${i}" data-p="${p}">
        <span class="back">♥</span><span class="front">${faces[p]}<small>${word[p]}</small></span></button>`).join("")}</div>
      <p class="tries"></p>`;
    const cards = [...box.querySelectorAll(".mcard")];
    let open = [], busy = false;
    function paint() {
      cards.forEach((c) => c.classList.toggle("found", st.found.includes(+c.dataset.p)));
      box.querySelectorAll(".slots span").forEach((s) => { const i = +s.dataset.i; s.textContent = st.found.includes(i) ? word[i] : ""; s.classList.toggle("on", st.found.includes(i)); });
      box.querySelector(".tries").textContent = st.found.length === word.length
        ? `All pairs found in ${st.tries} tries. The cats spelled a word for you.` : `Pairs found: ${st.found.length} / ${word.length}`;
    }
    box.addEventListener("click", (e) => {
      const c = e.target.closest(".mcard");
      if (!c || busy || c.classList.contains("open") || c.classList.contains("found")) return;
      c.classList.add("open"); open.push(c);
      if (open.length < 2) return;
      st.tries++;
      const [a, b] = open; open = [];
      if (a.dataset.p === b.dataset.p) {
        st.found.push(+a.dataset.p); save(k, st);
        setTimeout(() => { a.classList.remove("open"); b.classList.remove("open"); paint(); }, 350);
      } else {
        busy = true; save(k, st);
        setTimeout(() => { a.classList.remove("open"); b.classList.remove("open"); busy = false; paint(); }, 900);
      }
    });
    el.replaceWith(box); paint();
  };

  // ---------- Logic grid: data-rows='["Mochi",..]' data-groups='[["Cushion",["rose",..]],["Toy",[..]]]' ----------
  W.logic = (el, n) => {
    const rows = JSON.parse(el.dataset.rows), groups = JSON.parse(el.dataset.groups);
    const k = "l" + n, st = load(k, {});
    const cols = groups.flatMap(([g, items]) => items.map((it, j) => ({ g, it, first: j === 0 })));
    const t = document.createElement("table");
    t.className = "logic";
    t.innerHTML = `<thead><tr><th></th>${groups.map(([g, items]) => `<th colspan="${items.length}" class="grp">${esc(g)}</th>`).join("")}</tr>
      <tr><th></th>${cols.map((c) => `<th class="${c.first ? "gs" : ""}"><span>${esc(c.it)}</span></th>`).join("")}</tr></thead>
      <tbody>${rows.map((r, y) => `<tr><th class="rn">${esc(r)}</th>${cols.map((c, x) => `<td class="${c.first ? "gs" : ""}" data-k="${y}-${x}"></td>`).join("")}</tr>`).join("")}</tbody>`;
    const SYM = ["", "✗", "♥"];
    const paint = () => t.querySelectorAll("td").forEach((td) => { const v = st[td.dataset.k] || 0; td.textContent = SYM[v]; td.className = (td.className.replace(/\bv\d\b/g, "").trim() + " v" + v).trim(); });
    t.addEventListener("click", (e) => { const td = e.target.closest("td"); if (!td) return; st[td.dataset.k] = ((st[td.dataset.k] || 0) + 1) % 3; save(k, st); paint(); });
    const wrap = document.createElement("div"); wrap.className = "logic-wrap"; wrap.append(t);
    const note = document.createElement("p"); note.className = "rules small"; note.textContent = "Tap a cell once for ✗ (no), twice for ♥ (yes), three times to clear.";
    el.replaceWith(wrap); wrap.after(note); paint();
  };

  // ---------- Sliding picture: <div data-widget="sliding" data-size="3"><template>SVG</template><div class="reward">…</div></div> ----------
  W.sliding = (el, n) => {
    const N = +(el.dataset.size || 3), svg = el.querySelector("template").innerHTML.trim();
    const reward = el.querySelector(".reward");
    const img = `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
    const k = "s" + n;
    let st = load(k, null);
    const solvedArr = [...Array(N * N).keys()]; // value N*N-1 is the blank
    if (!st) {
      st = [...solvedArr]; let blank = N * N - 1, prev = -1;
      for (let m = 0; m < 160; m++) {
        const nb = neighbors(blank).filter((x) => x !== prev);
        const pick = nb[Math.floor(Math.random() * nb.length)];
        [st[blank], st[pick]] = [st[pick], st[blank]]; prev = blank; blank = pick;
      }
      save(k, st);
    }
    function neighbors(i) { const r = Math.floor(i / N), c = i % N, o = []; if (r) o.push(i - N); if (r < N - 1) o.push(i + N); if (c) o.push(i - 1); if (c < N - 1) o.push(i + 1); return o; }
    const wrap = document.createElement("div"); wrap.className = "slide-wrap";
    const board = document.createElement("div"); board.className = "slide"; board.style.setProperty("--n", N);
    const moves = document.createElement("p"); moves.className = "rules small center";
    wrap.append(board, moves);
    reward.hidden = true;
    function paint() {
      board.innerHTML = "";
      st.forEach((v, i) => {
        const t = document.createElement("button"); t.type = "button"; t.className = "tile";
        if (v === N * N - 1) t.classList.add("blank");
        else {
          t.style.backgroundImage = img;
          t.style.backgroundSize = `${N * 100}% ${N * 100}%`;
          t.style.backgroundPosition = `${(v % N) / (N - 1) * 100}% ${Math.floor(v / N) / (N - 1) * 100}%`;
          t.innerHTML = `<small>${v + 1}</small>`;
        }
        t.onclick = () => {
          const b = st.indexOf(N * N - 1);
          if (!neighbors(b).includes(i)) return;
          [st[b], st[i]] = [st[i], st[b]]; save(k, st); paint();
        };
        board.appendChild(t);
      });
      const done = st.every((v, i) => v === i);
      board.classList.toggle("done", done);
      if (done) {
        board.innerHTML = ""; board.style.backgroundImage = img; board.classList.add("whole");
        moves.textContent = "";
        if (reward.hidden) { reward.hidden = false; celebrate(); }
      } else moves.textContent = "Tap a tile next to the empty space to slide it. The small numbers show where each piece belongs.";
    }
    el.replaceWith(wrap); wrap.after(reward); paint();
  };

  // ---------- Terminal: <div data-widget="terminal"><script type="application/json">{motd, root}</script></div> ----------
  // Directories are objects with names ending in "/". A locked directory is {"__lock": {s,i,c}}.
  W.terminal = (el, n) => {
    const spec = JSON.parse(el.querySelector("script").textContent);
    const k = "t" + n, keys = load(k, {}); // path -> password that opened it
    const root = spec.root;
    let cwd = [];
    const hist = []; let hi = 0;
    const term = document.createElement("div"); term.className = "term";
    term.innerHTML = `<div class="out"></div><form class="line"><span class="ps"></span><input autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="command"></form>`;
    const out = term.querySelector(".out"), input = term.querySelector("input"), ps = term.querySelector(".ps");
    const path = () => "~" + (cwd.length ? "/" + cwd.join("/") : "");
    const prompt = () => { ps.textContent = `guest@keeper:${path()}$`; };
    const print = (txt, cls = "") => { const d = document.createElement("div"); d.className = cls; d.textContent = txt; out.appendChild(d); term.scrollTop = term.scrollHeight; };
    function dirAt(parts) {
      let d = root;
      for (const p of parts) { d = d[p + "/"]; if (!d || d.__lock) return d; }
      return d;
    }
    async function openLock(parts, pass) {
      const parent = dirAt(parts.slice(0, -1)), name = parts[parts.length - 1] + "/";
      const node = parent?.[name];
      if (!node?.__lock) return false;
      const files = await decrypt(node.__lock, norm(pass));
      if (!files) return false;
      parent[name] = files; keys[parts.join("/")] = pass; save(k, keys);
      return true;
    }
    function resolve(arg) {
      const parts = arg === "~" ? [] : [...(arg.startsWith("~/") ? [] : cwd)];
      for (const p of arg.replace(/^~\/?/, "").split("/").filter(Boolean)) { if (p === "..") parts.pop(); else if (p !== ".") parts.push(p); }
      return parts;
    }
    const CMDS = {
      help() {
        print(["Commands you can use:",
          "  ls            list the files here",
          "  ls -a         list ALL files, even the hidden ones",
          "  cat <file>    read a file            (example: cat README.txt)",
          "  cd <folder>   go into a folder       (cd ..  goes back)",
          "  unlock <folder> <password>   open a locked folder",
          "  pwd, whoami, clear"].join("\n"));
      },
      ls(args) {
        const all = args.includes("-a");
        const d = dirAt(cwd);
        const names = Object.keys(d).filter((x) => all || !x.startsWith("."));
        print(names.length ? names.map((x) => (d[x]?.__lock ? "🔒 " : x.endsWith("/") ? "📁 " : "   ") + x).join("\n") : "(empty)");
      },
      cd([a = "~"]) {
        const parts = resolve(a), d = dirAt(parts);
        if (d === undefined || typeof d !== "object") return print(`cd: ${a}: no such folder`, "err");
        if (d.__lock) return print(`cd: ${a}: this folder is locked 🔒. Try: unlock ${parts[parts.length - 1]} <password>`, "err");
        cwd = parts;
      },
      cat([a]) {
        if (!a) return print("cat: which file? Example: cat README.txt", "err");
        const parts = resolve(a), name = parts.pop(), d = dirAt(parts);
        const f = d && !d.__lock ? d[name] : undefined;
        if (typeof f !== "string") return print(f && typeof f === "object" ? `cat: ${a} is a folder. Use cd ${a}` : `cat: ${a}: no such file`, "err");
        print(f, f.includes("flag{") ? "flag" : "");
        if (f.includes("flag{")) celebrate();
      },
      async unlock([a, ...rest]) {
        const pass = rest.join(" ");
        if (!a || !pass) return print("usage: unlock <folder> <password>", "err");
        const parts = resolve(a.replace(/\/$/, "")), d = dirAt(parts);
        if (d === undefined) return print(`unlock: ${a}: no such folder`, "err");
        if (!d.__lock) return print(`unlock: ${a} is already open.`);
        print("checking…", "dim");
        if (await openLock(parts, pass)) { print(`🔓 ${a} is open. Welcome in.`, "ok"); KQ.report("sub", { step: n, label: "unlocked " + parts.join("/") }); }
        else { print("✗ Wrong password. The lock stays closed.", "err"); KQ.report("wrong", { step: n, guess: (`unlock ${a} ` + pass).slice(0, 60) }); }
      },
      pwd() { print("/home/guest" + path().slice(1)); },
      whoami() { print("guest. Although the Keeper says you have the most beautiful eyes in this network."); },
      clear() { out.innerHTML = ""; },
      meow() { print(" /\\_/\\\n( o.o )  meow.\n > ^ <   (the cats from the last door say hi)"); },
      sudo() { print("Nice try. The Keeper sees everything. 👁", "err"); },
      date() { print(new Date().toString()); },
      echo(args) { print(args.join(" ")); },
    };
    term.querySelector("form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const line = input.value.trim(); input.value = "";
      print(`${ps.textContent} ${line}`, "cmd");
      if (!line) return;
      hist.push(line); hi = hist.length;
      const [c, ...args] = line.split(/\s+/);
      const fn = CMDS[c.toLowerCase()];
      if (fn) await fn(args); else print(`${c}: command not found. Type help`, "err");
      prompt(); term.scrollTop = term.scrollHeight;
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowUp" && hi > 0) { input.value = hist[--hi]; e.preventDefault(); }
      if (e.key === "ArrowDown") { input.value = hist[++hi] ?? ""; hi = Math.min(hi, hist.length); e.preventDefault(); }
      if (e.key === "Tab") {
        e.preventDefault();
        const parts = input.value.split(" "), last = parts.pop();
        const d = dirAt(cwd), m = Object.keys(d || {}).filter((x) => x.startsWith(last));
        if (m.length === 1) input.value = [...parts, m[0]].join(" ");
      }
    });
    term.addEventListener("click", () => input.focus());
    el.replaceWith(term);
    (async () => { // re-open folders unlocked before (in path order)
      for (const p of Object.keys(keys).sort((a, b) => a.split("/").length - b.split("/").length)) await openLock(p.split("/"), keys[p]);
      print(spec.motd, "motd"); prompt();
    })();
  };
  // ---------- Spot the difference: data-spots='[{x,y,r,l}]', two <template>s (before, after) ----------
  W.diff = (el, n) => {
    const spots = JSON.parse(el.dataset.spots), tpl = el.querySelectorAll("template");
    const k = "d" + n, found = load(k, []); // indexes in the order found
    const box = document.createElement("div");
    box.innerHTML = `<div class="diff"><figure>${tpl[0].innerHTML}<figcaption>before</figcaption></figure>
      <figure>${tpl[1].innerHTML}<figcaption>after</figcaption></figure></div>
      <div class="slots">${spots.map(() => "<span></span>").join("")}</div><p class="tries"></p>`;
    const svgs = [...box.querySelectorAll("svg")];
    const NS = "http://www.w3.org/2000/svg";
    function mark(i) {
      for (const svg of svgs) {
        const c = document.createElementNS(NS, "circle");
        c.setAttribute("cx", spots[i].x); c.setAttribute("cy", spots[i].y); c.setAttribute("r", spots[i].r);
        c.setAttribute("class", "spot"); svg.appendChild(c);
      }
    }
    function paint() {
      box.querySelectorAll(".slots span").forEach((s, j) => { s.textContent = found[j] !== undefined ? spots[found[j]].l : ""; s.classList.toggle("on", found[j] !== undefined); });
      box.querySelector(".tries").textContent = found.length === spots.length
        ? "All seven found. Seven letters, but in the wrong order. Unscramble them."
        : `Differences found: ${found.length} / ${spots.length}`;
    }
    for (const svg of svgs) svg.addEventListener("click", (e) => {
      const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
      const p = pt.matrixTransform(svg.getScreenCTM().inverse());
      const i = spots.findIndex((s, j) => !found.includes(j) && Math.hypot(p.x - s.x, p.y - s.y) <= s.r);
      if (i < 0) { svg.classList.remove("miss"); void svg.offsetWidth; svg.classList.add("miss"); return; }
      found.push(i); save(k, found); mark(i); paint();
    });
    found.forEach(mark);
    el.replaceWith(box); paint();
  };

  // ---------- Braid helper: a zigzag grid she can fill in by hand ----------
  W.braid = (el, n) => {
    const len = +el.dataset.length, rails = +(el.dataset.rails || 3);
    const k = "b" + n, st = load(k, {});
    const pat = []; let r = 0, d = 1;
    for (let i = 0; i < len; i++) { pat.push(r); if (r === 0) d = 1; else if (r === rails - 1) d = -1; r += d; }
    const wrap = document.createElement("div"); wrap.className = "braid-wrap";
    const t = document.createElement("table"); t.className = "braid";
    for (let y = 0; y < rails; y++) {
      const tr = t.insertRow();
      for (let x = 0; x < len; x++) {
        const td = tr.insertCell();
        if (pat[x] === y) {
          const inp = document.createElement("input"); inp.maxLength = 1; inp.value = st[x] || "";
          inp.addEventListener("input", () => { inp.value = inp.value.toUpperCase().replace(/[^A-Z]/g, "").slice(-1); st[x] = inp.value; save(k, st); read(); });
          td.appendChild(inp); td.className = "on";
        }
      }
    }
    const out = document.createElement("p"); out.className = "braid-read mono";
    function read() { out.textContent = "Reading the zigzag: " + [...Array(len)].map((_, x) => st[x] || "·").join(""); }
    wrap.append(t); el.replaceWith(wrap); wrap.after(out); read();
  };

  // ---------- Keyword crossword: data-rows='[{"c":clue,"n":len,"k":keyIndex,"h":sha256("xw:"+WORD)}]' ----------
  // Every row is one word; the highlighted column, read top to bottom, is the keyword.
  W.xword = (el, n) => {
    const rows = JSON.parse(el.dataset.rows), k = "x" + n, st = load(k, {});
    const shift = Math.max(...rows.map((r) => r.k));
    const width = Math.max(...rows.map((r) => shift - r.k + r.n));
    const sha = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
    const box = document.createElement("div"); box.className = "xword";
    const grid = document.createElement("div"); grid.className = "xgrid";
    grid.style.gridTemplateColumns = `2.2em repeat(${width}, var(--xcell))`;
    const inputs = [];
    rows.forEach((r, ri) => {
      const num = document.createElement("div"); num.className = "xnum"; num.textContent = ri + 1; grid.append(num);
      inputs[ri] = [];
      for (let x = 0; x < width; x++) {
        const i = x - (shift - r.k);
        const c = document.createElement("div");
        if (i < 0 || i >= r.n) { c.className = "xblank"; grid.append(c); continue; }
        c.className = "xcell" + (i === r.k ? " xkey" : "");
        const inp = document.createElement("input");
        inp.maxLength = 1; inp.value = (st[ri] || "")[i] || ""; inp.setAttribute("aria-label", `word ${ri + 1}, letter ${i + 1}`);
        inp.addEventListener("input", () => {
          inp.value = inp.value.toUpperCase().replace(/[^A-Z]/g, "").slice(-1);
          const w = inputs[ri].map((q) => q.value || " ").join("");
          st[ri] = w; save(k, st); check(ri);
          if (inp.value) inputs[ri][i + 1]?.focus();
        });
        inp.addEventListener("keydown", (e) => {
          if (e.key === "Backspace" && !inp.value) inputs[ri][i - 1]?.focus();
          if (e.key === "ArrowRight") inputs[ri][i + 1]?.focus();
          if (e.key === "ArrowLeft") inputs[ri][i - 1]?.focus();
          if (e.key === "ArrowDown") (inputs[ri + 1]?.[Math.min(i, inputs[ri + 1].length - 1)])?.focus();
          if (e.key === "ArrowUp") (inputs[ri - 1]?.[Math.min(i, inputs[ri - 1].length - 1)])?.focus();
        });
        c.append(inp); grid.append(c); inputs[ri].push(inp);
      }
    });
    const clues = document.createElement("ol"); clues.className = "xclues";
    rows.forEach((r) => { const li = document.createElement("li"); li.innerHTML = `${r.c} <span class="xlen">(${r.n})</span>`; clues.append(li); });
    const keyline = document.createElement("p"); keyline.className = "xkeyline";
    async function check(ri) {
      const w = inputs[ri].map((q) => q.value).join("");
      const ok = w.length === rows[ri].n && (await sha("xw:" + w)) === rows[ri].h;
      inputs[ri].forEach((q) => q.parentElement.classList.toggle("ok", ok));
      clues.children[ri].classList.toggle("ok", ok);
      keyline.innerHTML = "The highlighted column reads: <b>" + rows.map((r, j) => inputs[j][r.k].value || "·").join(" ") + "</b>";
    }
    box.append(grid, keyline, clues); el.replaceWith(box);
    rows.forEach((_, ri) => check(ri));
  };

  // ---------- Light table (visual cryptography): data-src = share A; the player loads share B from her own disk ----------
  W.lighttable = (el) => {
    const src = el.dataset.src;
    const box = document.createElement("div"); box.className = "lighttable";
    box.innerHTML = `<div class="lt-stage"><img class="lt-a" src="${esc(src)}" alt="the first cup" draggable="false"><img class="lt-b" alt="" hidden draggable="false"></div>
      <div class="lt-tools"><label class="lt-load">☕ Put the second cup on the table<input type="file" accept="image/png,image/*" hidden></label>
      <span class="lt-msg">The second cup is not here yet.</span></div>`;
    const stage = box.querySelector(".lt-stage"), b = box.querySelector(".lt-b"), msg = box.querySelector(".lt-msg");
    let ox = 40, oy = 26, drag = null;
    const place = () => { b.style.transform = `translate(${ox}px, ${oy}px)`; };
    box.querySelector("input").addEventListener("change", (e) => {
      const f = e.target.files[0]; if (!f) return;
      const url = URL.createObjectURL(f);
      b.onload = () => { b.hidden = false; place(); msg.textContent = "Drag the second cup until the two line up exactly."; };
      b.src = url;
    });
    b.addEventListener("pointerdown", (e) => { drag = { x: e.clientX - ox, y: e.clientY - oy }; b.setPointerCapture(e.pointerId); });
    b.addEventListener("pointermove", (e) => {
      if (!drag) return;
      ox = e.clientX - drag.x; oy = e.clientY - drag.y;
      const snap = Math.max(4, stage.clientWidth / 80);
      if (Math.abs(ox) < snap && Math.abs(oy) < snap) { ox = 0; oy = 0; msg.textContent = "✓ Aligned. Now read it."; stage.classList.add("aligned"); }
      else { stage.classList.remove("aligned"); msg.textContent = "Keep going… the cups must sit exactly on top of each other."; }
      place();
    });
    b.addEventListener("pointerup", () => { drag = null; });
    el.replaceWith(box);
  };

  const sha256 = async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const hexOf = (u) => [...u].map((b) => b.toString(16).padStart(2, "0")).join("");

  // ---------- Network builder: data-rows [{q,h,x}]; every right answer decrypts one letter and powers the link ----------
  W.netbuild = (el, n) => {
    const rows = JSON.parse(el.dataset.rows), k = "nb" + n, st = load(k, {});
    const box = document.createElement("div"); box.className = "netbuild";
    box.innerHTML = `<svg class="nb-map" viewBox="0 0 600 170" role="img" aria-label="Two hosts and the link between them">
        <line class="nb-wire" x1="130" y1="75" x2="470" y2="75"/><line class="nb-live" x1="130" y1="75" x2="470" y2="75" pathLength="100"/>
        <g class="nb-host"><rect x="50" y="40" width="80" height="70" rx="10"/><text x="90" y="82">?</text><text class="nb-ip" x="90" y="138">unknown</text></g>
        <g class="nb-host"><rect x="470" y="40" width="80" height="70" rx="10"/><text x="510" y="82">you</text><text class="nb-ip" x="510" y="138">172.16.20.26</text></g>
        <text class="nb-state" x="300" y="55"></text></svg>
      <ol class="nb-list"></ol><p class="nb-word" aria-live="polite"></p>`;
    const list = box.querySelector(".nb-list"), word = box.querySelector(".nb-word"), letters = rows.map(() => "·");
    const draw = () => {
      const ok = letters.filter((c) => c !== "·").length;
      box.querySelector(".nb-live").style.strokeDasharray = `${ok / rows.length * 100} 100`;
      box.querySelector(".nb-state").textContent = ok === rows.length ? "link is up" : `link ${Math.round(ok / rows.length * 100)}%`;
      box.classList.toggle("up", ok === rows.length);
      word.innerHTML = "Read from top to bottom: <b>" + letters.join(" ") + "</b>";
    };
    rows.forEach((r, i) => {
      const li = document.createElement("li");
      li.innerHTML = `<label><span>${r.q}</span><input autocomplete="off" autocapitalize="off" spellcheck="false"></label><b class="nb-letter">·</b>`;
      const inp = li.querySelector("input"); inp.value = st[i] || "";
      let run = 0;
      const check = async () => {
        const me = ++run, a = inp.value.trim().replace(/\s/g, "").replace(/^\//, "");
        const good = hexOf(await sha256("nq:" + a)) === r.h, pad = good ? (await sha256("nl:" + a))[0] : 0;
        if (me !== run) return;
        letters[i] = good ? String.fromCharCode(r.x ^ pad) : "·";
        li.classList.toggle("ok", good); li.querySelector(".nb-letter").textContent = letters[i];
        if (i === 2) box.querySelector(".nb-ip").textContent = good ? a : "unknown";
        draw();
      };
      inp.addEventListener("input", () => { st[i] = inp.value; save(k, st); check(); });
      list.append(li); check();
    });
    el.replaceWith(box); draw();
  };

  // ---------- Firewall: a small iptables (INPUT chain, first match wins) tested with a list of packets ----------
  const ip2n = (a) => { const p = a.split("."); return p.length === 4 && p.every((x) => /^\d{1,3}$/.test(x) && +x < 256) ? p.reduce((s, x) => s * 256 + +x, 0) : null; };
  function parseRules(text) {
    const fw = { policy: "ACCEPT", rules: [], errors: [] };
    text.split("\n").forEach((raw, li) => {
      const line = raw.replace(/#.*/, "").trim(); if (!line) return;
      const t = line.split(/\s+/), bad = (m) => { throw new Error(`line ${li + 1}: ${m}`); };
      try {
        if (t[0] === "sudo") t.shift();
        if (t[0] === "iptables") t.shift();
        const cmd = t.shift();
        if (cmd === "-F" || cmd === "--flush") { fw.rules = []; return; }
        if (!["-P", "--policy", "-A", "--append", "-I", "--insert"].includes(cmd)) bad(`I don't know "${cmd || "(empty)"}". Start with -P, -A or -I.`);
        const chain = t.shift();
        if (chain !== "INPUT") bad(`only the INPUT chain is guarded here (you wrote "${chain || "nothing"}").`);
        if (cmd === "-P" || cmd === "--policy") { const p = t.shift(); if (!["ACCEPT", "DROP"].includes(p) || t.length) bad("a policy is ACCEPT or DROP."); fw.policy = p; return; }
        let pos = 0; if (cmd[1] === "I" || cmd === "--insert") if (/^\d+$/.test(t[0] || "")) pos = Math.max(0, +t.shift() - 1);
        const r = { m: [], line: li + 1 }; let neg = false;
        const add = (f) => { const no = neg; neg = false; r.m.push((p) => f(p) !== no); };
        while (t.length) {
          const o = t.shift();
          if (o === "!") { neg = true; continue; }
          const v = t.shift(); if (v === undefined) bad(`"${o}" needs a value.`);
          if (o === "-s" || o === "--source") {
            const [a, m = "32"] = v.split("/"), base = ip2n(a); if (base === null || !/^\d+$/.test(m) || +m > 32) bad(`"${v}" is not an address.`);
            const size = 2 ** (32 - +m); add((p) => Math.floor(ip2n(p.src) / size) === Math.floor(base / size));
          } else if (o === "-p" || o === "--protocol") {
            if (!["tcp", "udp", "icmp", "all"].includes(v)) bad(`unknown protocol "${v}".`);
            r.p = neg ? "" : v; add((p) => v === "all" || p.proto === v);
          } else if (o === "--dport" || o === "--destination-port") {
            if (r.p !== "tcp" && r.p !== "udp") bad("--dport needs -p tcp or -p udp before it.");
            const g = v.match(/^(\d+)(?::(\d+))?$/); if (!g) bad(`"${v}" is not a port.`);
            add((p) => p.dport >= +g[1] && p.dport <= +(g[2] || g[1]));
          } else if (o === "-i" || o === "--in-interface") add((p) => p.i === v);
          else if (o === "-m" || o === "--match") { if (!["conntrack", "state", "tcp", "udp", "icmp", "comment"].includes(v)) bad(`module "${v}" is not installed here.`); }
          else if (o === "--ctstate" || o === "--state") {
            const s = v.split(","); s.forEach((x) => { if (!["NEW", "ESTABLISHED", "RELATED", "INVALID"].includes(x)) bad(`unknown state "${x}".`); });
            add((p) => s.includes(p.state));
          } else if (o === "--icmp-type") { if (!["echo-request", "8"].includes(v)) bad("only echo-request is used here."); add((p) => p.proto === "icmp"); }
          else if (o === "-j" || o === "--jump") { if (!["ACCEPT", "DROP", "REJECT"].includes(v)) bad(`-j ACCEPT, DROP or REJECT (you wrote "${v}").`); r.j = v; }
          else bad(`I don't know the option "${o}".`);
        }
        if (!r.j) bad("the rule has no -j: what should happen to the packet?");
        if (cmd === "-I" || cmd === "--insert") fw.rules.splice(pos, 0, r); else fw.rules.push(r);
      } catch (e) { fw.errors.push(e.message); }
    });
    return fw;
  }
  W.firewall = (el, n) => {
    const spec = JSON.parse(el.dataset.spec), k = "fw" + n;
    const box = document.createElement("div"); box.className = "firewall";
    box.innerHTML = `<textarea rows="10" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Firewall rules" placeholder="# one rule per line"></textarea>
      <div class="fw-bar"><button type="button">Apply the policy</button><span class="fw-score" role="status"></span></div><ul class="fw-err"></ul><ol class="fw-tests"></ol><p class="fw-word" hidden></p>`;
    const ta = box.querySelector("textarea"), err = box.querySelector(".fw-err"), list = box.querySelector(".fw-tests"), word = box.querySelector(".fw-word");
    ta.value = load(k, ""); ta.addEventListener("input", () => save(k, ta.value));
    box.querySelector("button").addEventListener("click", async () => {
      const fw = parseRules(ta.value); err.innerHTML = fw.errors.map((e) => `<li>${esc(e)}</li>`).join(""); word.hidden = true; list.innerHTML = "";
      const score = box.querySelector(".fw-score");
      if (fw.errors.length) { score.textContent = "The policy was not loaded."; return; }
      let bits = "", good = 0;
      spec.tests.forEach((p) => {
        const hit = fw.rules.findIndex((r) => r.m.every((f) => f(p))), pass = (hit < 0 ? fw.policy : fw.rules[hit].j) === "ACCEPT" ? 1 : 0, ok = pass === p.want;
        bits += pass; good += ok;
        const li = document.createElement("li"); li.className = ok ? "ok" : "bad";
        li.innerHTML = `<b>${esc(p.label)}</b><code>${esc(`${p.i} ${p.src} ${p.proto}${p.dport ? "/" + p.dport : ""} ${p.state}`)}</code><span>${pass ? "let in" : "dropped"} by ${hit < 0 ? "the default policy" : "your line " + fw.rules[hit].line}${ok ? "" : `. Wrong: ${esc(p.why)}.`}</span>`;
        list.append(li);
      });
      score.textContent = `${good} of ${spec.tests.length} packets treated correctly`;
      if (good === spec.tests.length) {
        const pad = await sha256("fw:" + bits);
        word.innerHTML = `The wall holds. Its name is <b>${esc(String.fromCharCode(...spec.word.map((c, i) => c ^ pad[i])))}</b>`; word.hidden = false;
        KQ.report("sub", { step: n, label: "the firewall holds" });
      }
    });
    el.replaceWith(box);
  };
})();
