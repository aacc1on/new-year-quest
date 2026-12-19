// Keeper quest engine: decrypts and shows the steps of one challenge.
// window.QUEST = { id, data: { iter, steps: [[{s,i,c}...], ...] }, entry: "answer" | "link" }
(() => {
  "use strict";
  const Q = window.QUEST;
  const $ = (s, r = document) => r.querySelector(s);
  const LS = `kq:${Q.id}:`;
  const save = (k, v) => localStorage.setItem(LS + k, JSON.stringify(v));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(LS + k)) ?? d; } catch { return d; } };
  const norm = (s) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");
  const ub64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  // ---------- progress for the Keeper (which step, wrong tries), so hints can come through the bot ----------
  const urlP = new URLSearchParams(location.search).get("p");
  if (urlP) localStorage.setItem("kq:player", urlP);
  function report(ev, data = {}) {
    if (!Q.track) return;
    try {
      const body = JSON.stringify({ p: localStorage.getItem("kq:player") || "", door: Q.n, slug: Q.id, ev, ...data });
      if (!navigator.sendBeacon?.(Q.track, new Blob([body], { type: "text/plain" })))
        fetch(Q.track, { method: "POST", body, mode: "no-cors", keepalive: true }).catch(() => {});
    } catch { /* never break the puzzle */ }
  }

  async function decrypt(b, key) {
    try {
      const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), "PBKDF2", false, ["deriveKey"]);
      const k = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: ub64(b.s), iterations: Q.data.iter, hash: "SHA-256" },
        base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
      const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: ub64(b.i) }, k, ub64(b.c));
      return JSON.parse(new TextDecoder().decode(pt));
    } catch { return null; }
  }
  async function unlock(step, key) {
    for (const b of Q.data.steps[step] || []) { const p = await decrypt(b, key); if (p) return p; }
    return null;
  }

  const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
  let current = null;
  function show(p, fresh) {
    current = p;
    $("#gate").hidden = true;
    const st = $("#stage");
    st.hidden = false;
    const label = p.final ? "The end of this door" : `Step ${ROMAN[p.n - 1] || p.n} of ${ROMAN[p.total - 1] || p.total}`;
    st.innerHTML = `
      <p class="eyebrow">${label}</p>
      <h2>${p.title}</h2>
      ${p.html}
      ${p.final || p.noform ? "" : `
      <form class="answer" data-step="${p.n}">
        <input name="a" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="your answer" aria-label="Answer">
        <button>Unlock</button>
      </form>
      <p class="msg" role="status"></p>`}`;
    st.style.animation = "none"; void st.offsetWidth; st.style.animation = "";
    st.querySelectorAll("[data-widget]").forEach((w) => KQ.WIDGETS[w.dataset.widget]?.(w, p.n));
    const pa = st.querySelector(".print-area");
    if (pa) {
      const bar = document.createElement("div");
      bar.className = "tools no-print";
      bar.innerHTML = `<button class="ghost" type="button">🖨 Print this puzzle</button>`;
      bar.firstChild.onclick = () => { document.body.classList.add("printing"); window.print(); };
      pa.before(bar);
    }
    if (p.final) celebrate();
    if (fresh) window.scrollTo({ top: 0, behavior: "smooth" });
    report("at", { step: p.n, total: p.total, final: !!p.final, fresh: !!fresh });
  }
  window.addEventListener("afterprint", () => document.body.classList.remove("printing"));

  const WRONG = ["Not quite. Look again.", "No. Try once more.", "Close your eyes, open them, try again.", "Not this one. The Keeper gives hints: /hint"];
  async function submit(step, raw, msg, form) {
    const key = current && current.n === step && current.exact ? raw.trim() : (step === 0 && Q.entry === "link" ? raw : norm(raw));
    if (!key) return false;
    const btn = form?.querySelector("button");
    if (btn) btn.disabled = true;
    if (msg) { msg.className = "msg"; msg.textContent = "…"; }
    const p = await unlock(step, key);
    if (btn) btn.disabled = false;
    if (!p) {
      if (step > 0 || Q.entry !== "link") report("wrong", { step, guess: raw.trim().slice(0, 60) });
      if (msg) { msg.textContent = WRONG[Math.floor(Math.random() * WRONG.length)]; msg.className = "msg bad"; }
      if (form) { form.classList.remove("shake"); void form.offsetWidth; form.classList.add("shake"); }
      return false;
    }
    const keys = load("keys", []).slice(0, step);
    keys[step] = key; save("keys", keys);
    show(p, true);
    return true;
  }
  document.addEventListener("submit", (e) => {
    const form = e.target.closest("form.answer");
    if (!form) return;
    e.preventDefault();
    submit(+form.dataset.step, form.a.value, form.nextElementSibling, form);
  });

  async function start() {
    const keys = load("keys", []);
    let last = null;
    for (let i = 0; i < keys.length; i++) {
      const p = await unlock(i, keys[i]);
      if (!p) break;
      last = p;
    }
    if (Q.entry === "link" && !keys.length) {
      const k = decodeURIComponent(location.hash.slice(1));
      if (k && await submit(0, k)) { history.replaceState(null, "", location.pathname); return; }
    }
    if (urlP) history.replaceState(null, "", location.pathname + location.hash);
    if (!last) report("at", { step: 0, total: Q.data.steps.length });
    if (last) show(last, false);
    $("#gate").classList.add("ready");
  }

  $("#reset")?.addEventListener("click", () => {
    if (!confirm("Start this door over? Your progress here will be forgotten.")) return;
    Object.keys(localStorage).filter((k) => k.startsWith(LS)).forEach((k) => localStorage.removeItem(k));
    location.reload();
  });

  // ---------- particles: snow | hearts | none ----------
  const cv = $("#fx"), cx = cv?.getContext("2d"), FX = document.body.dataset.fx || "none";
  let flakes = [], burst = false;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function size() { cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio; }
  function mk(top) { return { x: Math.random() * cv.width, y: top ? -20 : Math.random() * cv.height, r: (Math.random() * 1.8 + .6) * devicePixelRatio, s: Math.random() * .6 + .25, w: Math.random() * 6.28 }; }
  if (cx && FX !== "none") {
    size(); addEventListener("resize", size);
    flakes = [...Array(FX === "hearts" ? 26 : FX === "petals" || FX === "leaves" ? 34 : FX === "dust" ? 70 : FX === "steam" ? 22 : FX === "packets" ? 30 : 90)].map(() => mk(false));
    const col = getComputedStyle(document.body);
    (function tick() {
      cx.clearRect(0, 0, cv.width, cv.height);
      for (const f of flakes) {
        if (FX === "packets") { // short signals running along invisible wires
          const d = f.r > 1.5 * devicePixelRatio ? 1 : -1, len = f.r * 16; f.x += d * f.s * 5 * devicePixelRatio * (burst ? 2 : 1);
          if (f.x > cv.width + len || f.x < -len) { f.x = d > 0 ? -len : cv.width + len; f.y = Math.random() * cv.height; }
          const g = cx.createLinearGradient(f.x - d * len, 0, f.x, 0); g.addColorStop(0, "rgba(120,220,210,0)"); g.addColorStop(1, "rgba(120,220,210,.4)");
          cx.strokeStyle = g; cx.lineWidth = devicePixelRatio; cx.beginPath(); cx.moveTo(f.x - d * len, f.y); cx.lineTo(f.x, f.y); cx.stroke(); continue;
        }
        f.y += (FX === "hearts" || FX === "steam" ? -.6 : 1) * f.s * devicePixelRatio * (burst ? 2 : 1); f.w += .01; f.x += Math.sin(f.w) * .3 * devicePixelRatio;
        if (f.y > cv.height + 20 || f.y < -30) { Object.assign(f, mk(true)); if (FX === "hearts" || FX === "steam") f.y = cv.height + 20; }
        if (FX === "steam") { // soft rising wisps
          const g = cx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 14);
          g.addColorStop(0, "rgba(255,246,232,.10)"); g.addColorStop(1, "rgba(255,246,232,0)");
          cx.fillStyle = g; cx.beginPath(); cx.arc(f.x, f.y, f.r * 14, 0, 6.28); cx.fill();
        } else if (FX === "leaves") {
          cx.save(); cx.translate(f.x, f.y); cx.rotate(f.w * 2); cx.globalAlpha = .55;
          cx.fillStyle = ["#7fa36a", "#c9a24a", "#b8693c", "#5f8a55"][Math.floor(f.s * 6.6) % 4];
          cx.beginPath(); cx.moveTo(-f.r * 3, 0); cx.quadraticCurveTo(0, -f.r * 2.2, f.r * 3, 0); cx.quadraticCurveTo(0, f.r * 2.2, -f.r * 3, 0); cx.fill(); cx.restore();
        } else if (FX === "petals") {
          cx.save(); cx.translate(f.x, f.y); cx.rotate(f.w * 2); cx.globalAlpha = .5;
          cx.fillStyle = f.r > 1.6 * devicePixelRatio ? "#d8a1b6" : "#e9c9a8";
          cx.beginPath(); cx.ellipse(0, 0, f.r * 2.6, f.r * 1.3, 0, 0, 6.28); cx.fill(); cx.restore();
        } else if (FX === "hearts") {
          cx.font = `${f.r * 7}px serif`; cx.globalAlpha = .35; cx.fillText(f.r > 1.6 * devicePixelRatio ? "🐾" : "♥", f.x, f.y); cx.globalAlpha = 1;
        } else {
          cx.beginPath(); cx.fillStyle = burst && f.r > 2 ? col.getPropertyValue("--gold2") : FX === "dust" ? `rgba(240,200,130,${.25 + f.s * .5})` : "rgba(243,233,220,.55)";
          cx.arc(f.x, f.y, f.r, 0, 6.28); cx.fill();
        }
      }
      if (!still) requestAnimationFrame(tick);
    })();
  }
  function celebrate() { burst = true; if (cx && FX !== "none") flakes.push(...[...Array(FX === "hearts" ? 40 : 160)].map(() => mk(true))); }

  window.KQ = { WIDGETS: {}, load, save, norm, decrypt, celebrate, report };
  document.addEventListener("DOMContentLoaded", start);
})();
