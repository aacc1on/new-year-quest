(() => {
  "use strict";
  const D = window.QUEST_DATA;
  const $ = (s, r = document) => r.querySelector(s);
  const LS = "dbq:";                              // localStorage prefix
  const save = (k, v) => localStorage.setItem(LS + k, JSON.stringify(v));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(LS + k)) ?? d; } catch { return d; } };
  const norm = (s) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");
  const ub64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  // ---------- crypto: try every ciphertext of a step with the given key ----------
  async function unlock(step, key) {
    const enc = new TextEncoder().encode(key);
    for (const b of D.steps[step] || []) {
      try {
        const base = await crypto.subtle.importKey("raw", enc, "PBKDF2", false, ["deriveKey"]);
        const k = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: ub64(b.s), iterations: D.iter, hash: "SHA-256" },
          base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
        const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: ub64(b.i) }, k, ub64(b.c));
        return JSON.parse(new TextDecoder().decode(pt));
      } catch { /* wrong key for this ciphertext */ }
    }
    return null;
  }

  // ---------- fragments bar ----------
  function renderFragments(fresh) {
    const el = $("#fragments");
    el.innerHTML = "";
    load("frags", []).forEach((f, i, a) => {
      const s = document.createElement("span");
      s.className = "frag" + (fresh && i === a.length - 1 ? " new" : "");
      s.textContent = f;
      el.appendChild(s);
    });
  }

  // ---------- stage rendering ----------
  let current = null; // payload being shown
  function show(p, fresh) {
    current = p;
    $("#gate").hidden = true;
    const st = $("#stage");
    st.hidden = false;
    const label = p.final ? "The end" : `Chapter ${["I","II","III","IV","V","VI","VII","VIII","IX","X"][p.n - 1] || p.n} of ${["I","II","III","IV","V","VI","VII","VIII","IX","X"][p.total - 1] || p.total}`;
    st.innerHTML = `
      <p class="eyebrow">${label}</p>
      <h2>${p.final ? "<em>" + p.title + "</em>" : p.title}</h2>
      ${p.gained ? `<div class="gained">You found a fragment: <span class="mono">${escapeHtml(p.gained)}</span>&nbsp;✦</div>` : ""}
      ${p.html}
      ${p.final ? "" : `
      <form class="answer" data-step="${p.n}">
        <input name="a" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${p.exact ? "flag{...}" : "your answer"}" aria-label="Answer">
        <button>Unlock</button>
      </form>
      <p class="msg" role="status"></p>`}`;
    st.style.animation = "none"; void st.offsetWidth; st.style.animation = "";
    st.querySelectorAll("[data-widget]").forEach((w) => WIDGETS[w.dataset.widget]?.(w, p.n));
    if (st.querySelector(".print-area")) addPrintButton(st);
    if (p.final) celebrate();
    if (fresh) window.scrollTo({ top: 0, behavior: "smooth" });
    renderFragments(fresh && p.gained);
  }
  const escapeHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  function addPrintButton(st) {
    const bar = document.createElement("div");
    bar.className = "tools no-print";
    bar.innerHTML = `<button class="ghost" type="button">🖨 Print this puzzle</button>`;
    bar.firstChild.onclick = () => { document.body.classList.add("printing"); window.print(); };
    st.querySelector(".print-area").before(bar);
  }
  window.addEventListener("afterprint", () => document.body.classList.remove("printing"));

  // ---------- answers ----------
  const WRONG = ["Not quite. Look again ✦", "Hmm, no. Try once more.", "Close your eyes, open them, try again.", "Not this one. Take a hint, maybe?"];
  document.addEventListener("submit", async (e) => {
    const form = e.target.closest("form.answer");
    if (!form) return;
    e.preventDefault();
    const step = +form.dataset.step;
    const raw = form.a.value;
    const key = current && current.n === step && current.exact ? raw.trim() : norm(raw);
    const msg = form.nextElementSibling;
    if (!key) return;
    const btn = form.querySelector("button");
    btn.disabled = true; msg.className = "msg"; msg.textContent = "…";
    const p = await unlock(step, key);
    btn.disabled = false;
    if (!p) {
      msg.textContent = WRONG[Math.floor(Math.random() * WRONG.length)];
      msg.className = "msg bad"; form.classList.remove("shake"); void form.offsetWidth; form.classList.add("shake");
      return;
    }
    const keys = load("keys", []).slice(0, step);
    keys[step] = key; save("keys", keys);
    const frags = load("frags", []).slice(0, Math.max(0, step - 1));
    if (p.gained) frags.push(p.gained);
    save("frags", frags);
    notify(step, p);
    show(p, true);
  });

  // Optional: tell the quest master about progress (fill in later, e.g. a Telegram bot relay).
  function notify(step, p) { /* window.QUEST_NOTIFY?.(step, p.title) */ }

  // ---------- restore progress ----------
  async function restore() {
    const keys = load("keys", []);
    let last = null;
    for (let i = 0; i < keys.length; i++) {
      const p = await unlock(i, keys[i]);
      if (!p) break;
      last = p;
    }
    if (last) show(last, false);
    renderFragments(false);
  }

  $("#reset").onclick = () => {
    if (!confirm("Start the whole quest over? Your progress will be forgotten.")) return;
    Object.keys(localStorage).filter((k) => k.startsWith(LS)).forEach((k) => localStorage.removeItem(k));
    location.reload();
  };

  // ---------- widgets ----------
  const WIDGETS = {
    wordoku(el, n) {
      const L = el.dataset.letters, P = el.dataset.puzzle, C = JSON.parse(el.dataset.circled);
      const k = "w" + n, st = load(k, {});
      const g = document.createElement("div");
      g.className = "wordoku";
      const cells = [...P].map((ch, i) => {
        const inp = document.createElement("input");
        inp.maxLength = 1; inp.inputMode = "text"; inp.setAttribute("aria-label", `row ${Math.floor(i / 9) + 1} column ${i % 9 + 1}`);
        if (ch !== ".") { inp.value = ch; inp.readOnly = true; inp.classList.add("given"); inp.tabIndex = -1; }
        else inp.value = st[i] || "";
        if (C.includes(i)) inp.classList.add("circ");
        inp.addEventListener("input", () => {
          const v = inp.value.toUpperCase().slice(-1);
          inp.value = L.includes(v) ? v : "";
          st[i] = inp.value; save(k, st); check();
          if (inp.value) { const nx = cells.slice(i + 1).find((c) => !c.readOnly && !c.value); nx?.focus(); }
        });
        inp.addEventListener("keydown", (e) => {
          const mv = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -9, ArrowDown: 9 }[e.key];
          if (mv) { e.preventDefault(); cells[(i + mv + 81) % 81].focus(); }
          if (e.key === "Backspace" && !inp.readOnly) { inp.value = ""; st[i] = ""; save(k, st); check(); }
        });
        g.appendChild(inp); return inp;
      });
      function check() { // highlight letters that repeat in a row, column or box (never reveals the solution)
        cells.forEach((c) => c.classList.remove("clash"));
        const groups = [];
        for (let a = 0; a < 9; a++) {
          groups.push([...Array(9)].map((_, j) => a * 9 + j), [...Array(9)].map((_, j) => j * 9 + a),
            [...Array(9)].map((_, j) => (Math.floor(a / 3) * 3 + Math.floor(j / 3)) * 9 + (a % 3) * 3 + (j % 3)));
        }
        for (const grp of groups) {
          const seen = {};
          grp.forEach((i) => { const v = cells[i].value; if (v) (seen[v] ||= []).push(i); });
          Object.values(seen).forEach((ix) => ix.length > 1 && ix.forEach((i) => !cells[i].readOnly && cells[i].classList.add("clash")));
        }
      }
      el.replaceWith(g); check();
    },

    lock(el) {
      const clues = JSON.parse(el.dataset.clues);
      const wrap = document.createElement("div");
      wrap.innerHTML = `<ul class="napkin">${clues.map((c) => `<li><span class="code">${c.guess}</span><span class="clue">${c.clue}</span></li>`).join("")}</ul>
        <div class="wheels no-print">${[0, 1, 2].map((i) => `<div class="wheel" data-i="${i}"><button type="button" data-d="1">▲</button><div class="d">0</div><button type="button" data-d="-1">▼</button></div>`).join("")}</div>`;
      const digits = [0, 0, 0];
      wrap.addEventListener("click", (e) => {
        const b = e.target.closest("button[data-d]"); if (!b) return;
        const w = b.closest(".wheel"), i = +w.dataset.i;
        digits[i] = (digits[i] + +b.dataset.d + 10) % 10;
        w.querySelector(".d").textContent = digits[i];
        const inp = document.querySelector("#stage form.answer input");
        if (inp) inp.value = digits.join("");
      });
      el.replaceWith(wrap);
    },

    cryptogram(el, n) {
      const text = el.dataset.cipher, k = "c" + n, map = load(k, {});
      const box = document.createElement("div");
      box.className = "crypto";
      const inputs = [];
      text.split(" ").forEach((word) => {
        const w = document.createElement("div"); w.className = "word";
        [...word].forEach((ch) => {
          if (/[A-Z]/.test(ch)) {
            const c = document.createElement("label"); c.className = "ch";
            const inp = document.createElement("input"); inp.maxLength = 1; inp.dataset.c = ch; inp.value = map[ch] || "";
            const sp = document.createElement("span"); sp.textContent = ch;
            c.append(inp, sp); w.appendChild(c); inputs.push(inp);
            inp.addEventListener("input", () => {
              const v = inp.value.toUpperCase().replace(/[^A-Z]/g, "").slice(-1);
              map[ch] = v; save(k, map);
              inputs.forEach((o) => { if (o.dataset.c === ch) o.value = v; });
              if (v) inputs[inputs.indexOf(inp) + 1]?.focus();
            });
            inp.addEventListener("focus", () => inputs.forEach((o) => o.parentElement.classList.toggle("same", o.dataset.c === ch)));
            inp.addEventListener("keydown", (e) => {
              const i = inputs.indexOf(inp);
              if (e.key === "ArrowRight") inputs[i + 1]?.focus();
              if (e.key === "ArrowLeft") inputs[i - 1]?.focus();
              if (e.key === "Backspace" && !inp.value) { e.preventDefault(); inputs[i - 1]?.focus(); }
            });
          } else {
            const p = document.createElement("span"); p.className = "p"; p.textContent = ch; w.appendChild(p);
          }
        });
        box.appendChild(w);
      });
      el.replaceWith(box);
    },

    nonogram(el, n) {
      const rows = JSON.parse(el.dataset.rows), cols = JSON.parse(el.dataset.cols);
      const H = rows.length, W = cols.length, k = "n" + n;
      const st = load(k, Array(H * W).fill(0)); // 0 empty, 1 filled, 2 marked
      const wrap = document.createElement("div"); wrap.className = "nono-wrap";
      const t = document.createElement("table"); t.className = "nono";
      const head = t.insertRow(); head.insertCell();
      const colCells = cols.map((c) => { const td = head.insertCell(); td.className = "cc"; td.innerHTML = c.join("<br>"); return td; });
      const rowCells = [], cells = [];
      rows.forEach((r, y) => {
        const tr = t.insertRow(); if (y % 5 === 4 && y < H - 1) tr.className = "b5";
        const rc = tr.insertCell(); rc.className = "rc"; rc.textContent = r.join(" "); rowCells.push(rc);
        for (let x = 0; x < W; x++) {
          const td = tr.insertCell(); td.className = "cell" + (x % 5 === 4 && x < W - 1 ? " b5" : "");
          td.dataset.i = y * W + x; cells.push(td);
        }
      });
      const runs = (arr) => { const o = []; let c = 0; for (const v of [...arr, 0]) { if (v === 1) c++; else if (c) { o.push(c); c = 0; } } return o.length ? o : [0]; };
      function paint() {
        cells.forEach((td, i) => { td.classList.toggle("f", st[i] === 1); td.classList.toggle("x", st[i] === 2); });
        rows.forEach((r, y) => rowCells[y].classList.toggle("done", runs(st.slice(y * W, y * W + W)).join() === r.join()));
        cols.forEach((c, x) => colCells[x].classList.toggle("done", runs([...Array(H)].map((_, y) => st[y * W + x])).join() === c.join()));
        save(k, st);
      }
      let dragVal = null;
      const set = (td, v) => { st[+td.dataset.i] = v; };
      t.addEventListener("pointerdown", (e) => {
        const td = e.target.closest("td.cell"); if (!td) return;
        e.preventDefault();
        const cur = st[+td.dataset.i], mark = e.button === 2 || e.shiftKey;
        dragVal = mark ? (cur === 2 ? 0 : 2) : (cur === 1 ? 0 : 1);
        set(td, dragVal); paint();
      });
      t.addEventListener("pointerover", (e) => { const td = e.target.closest("td.cell"); if (td && dragVal !== null && e.buttons) { set(td, dragVal); paint(); } });
      window.addEventListener("pointerup", () => { dragVal = null; });
      t.addEventListener("contextmenu", (e) => e.preventDefault());
      let lp; // long-press on touch = mark
      t.addEventListener("touchstart", (e) => { const td = e.target.closest("td.cell"); if (!td) return; lp = setTimeout(() => { set(td, st[+td.dataset.i] === 2 ? 0 : 2); paint(); }, 450); }, { passive: true });
      t.addEventListener("touchend", () => clearTimeout(lp));
      const clr = document.createElement("div"); clr.className = "tools no-print";
      clr.innerHTML = `<button class="ghost" type="button">Clear grid</button>`;
      clr.firstChild.onclick = () => { if (confirm("Clear the whole grid?")) { st.fill(0); paint(); } };
      wrap.append(t); el.replaceWith(wrap); wrap.after(clr); paint();
    },
  };

  // ---------- snow ----------
  const cv = $("#snow"), cx = cv.getContext("2d");
  let flakes = [], burst = false;
  function size() { cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio; }
  function mk(top) { return { x: Math.random() * cv.width, y: top ? -10 : Math.random() * cv.height, r: (Math.random() * 1.8 + .6) * devicePixelRatio, s: Math.random() * .6 + .25, w: Math.random() * 6.28 }; }
  size(); addEventListener("resize", size);
  flakes = [...Array(90)].map(() => mk(false));
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  (function tick() {
    cx.clearRect(0, 0, cv.width, cv.height);
    for (const f of flakes) {
      f.y += f.s * devicePixelRatio * (burst ? 2 : 1); f.w += .01; f.x += Math.sin(f.w) * .3 * devicePixelRatio;
      if (f.y > cv.height + 10) Object.assign(f, mk(true));
      cx.beginPath(); cx.fillStyle = burst && f.r > 2 ? "rgba(241,212,155,.8)" : "rgba(243,233,220,.55)";
      cx.arc(f.x, f.y, f.r, 0, 6.28); cx.fill();
    }
    if (!still) requestAnimationFrame(tick);
  })();
  function celebrate() { burst = true; flakes.push(...[...Array(160)].map(() => mk(true))); }

  restore();
})();
