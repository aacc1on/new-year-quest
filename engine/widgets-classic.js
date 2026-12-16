// Puzzle widgets. Each one: KQ.WIDGETS.name = (element, stepNumber) => void
(() => {
  "use strict";
  const { load, save } = KQ;
  const W = KQ.WIDGETS;
  Object.assign(W, {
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
  });
})();
