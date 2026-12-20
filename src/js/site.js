/* Cavaleri S.r.l. – Website 2.0 · Interaktion (ohne Fremdbibliotheken) */
(() => {
  "use strict";
  const d = document, root = d.documentElement;
  root.classList.add("js");
  const $ = (s, c = d) => c.querySelector(s), $$ = (s, c = d) => [...c.querySelectorAll(s)];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const I18N = JSON.parse(($("#i18n") || {}).textContent || "{}");
  const t = (k, f = "") => I18N[k] || f;
  const lang = root.lang || "it";

  /* Kopfzeile: Schatten beim Scrollen */
  const hd = $("[data-header]");
  if (hd) {
    const on = () => hd.classList.toggle("is-scrolled", scrollY > 8);
    on(); addEventListener("scroll", on, { passive: true });
  }

  /* Aufmacher 2027: Lichtpunkte auf den Seewegen nur laufen lassen, solange der Aufmacher sichtbar ist (spart Rechenzeit) */
  const hx = $(".hx");
  if (hx && "IntersectionObserver" in window) new IntersectionObserver(([en]) => hx.classList.toggle("is-paused", !en.isIntersecting)).observe(hx);

  /* Mobiles Menü */
  const burger = $(".hd-burger"), drawer = $("#drawer");
  if (burger && drawer) {
    const set = (open) => {
      burger.setAttribute("aria-expanded", open); drawer.hidden = !open;
      root.classList.toggle("nav-open", open);
      burger.querySelector("use").setAttribute("href", open ? "#i-x" : "#i-menu");
      if (open) drawer.querySelector("a")?.focus();
    };
    burger.addEventListener("click", () => set(burger.getAttribute("aria-expanded") !== "true"));
    d.addEventListener("keydown", (e) => { if (e.key === "Escape" && !drawer.hidden) { set(false); burger.focus(); } });
    matchMedia("(min-width:1200px)").addEventListener("change", (m) => m.matches && set(false));
  }

  /* Sprachwahl schließt bei Klick daneben */
  const lng = $("[data-lang]");
  if (lng) d.addEventListener("click", (e) => { if (lng.open && !lng.contains(e.target)) lng.open = false; });

  /* Sanftes Erscheinen */
  const rev = $$("[data-reveal]");
  if (rev.length && "IntersectionObserver" in window && !reduce) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
    rev.forEach((el) => io.observe(el));
  } else rev.forEach((el) => el.classList.add("is-in"));

  /* Zähler */
  const fmt = new Intl.NumberFormat(lang === "en" ? "en-GB" : lang === "de" ? "de-DE" : "it-IT");
  const cnt = $$("[data-count]");
  if (cnt.length && "IntersectionObserver" in window && !reduce) {
    const run = (el) => {
      const end = +el.dataset.count, year = el.dataset.fmt === "anno", t0 = performance.now(), dur = 1500;
      const start = year ? end - 40 : 0;
      const step = (now) => {
        const p = Math.min(1, (now - t0) / dur), v = Math.round(start + (end - start) * (1 - Math.pow(1 - p, 3)));
        el.textContent = year ? String(v) : fmt.format(v);
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { run(e.target); io.unobserve(e.target); } }), { threshold: .6 });
    cnt.forEach((el) => io.observe(el));
  }

  /* Standortnetz: zwei Lager, Straße und See */
  $$("[data-rs]").forEach((box) => {
    const map = $(".rs-svg", box), ctrls = $$("[data-rs-btn]", box), panels = $$("[data-rs-panel]", box);
    const select = (id) => {
      ctrls.forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.rsBtn === id)));
      if (map) { if (id) map.dataset.focus = id; else delete map.dataset.focus; }
      panels.forEach((p) => (p.hidden = p.dataset.rsPanel !== (id || "_")));
    };
    ctrls.forEach((c) => {
      const go = () => select(c.getAttribute("aria-pressed") === "true" ? "" : c.dataset.rsBtn);
      c.addEventListener("click", go);
      if (c.tagName !== "BUTTON") c.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    });
  });

  /* Leichte Tiefenwirkung beim Scrollen (versetztes Foto) */
  const par = $$("[data-parallax]");
  if (par.length && !reduce) {
    let tick = false;
    const upd = () => {
      tick = false;
      par.forEach((el) => {
        const r = el.parentElement.getBoundingClientRect(), vh = innerHeight;
        if (r.bottom < 0 || r.top > vh) return;
        const k = (r.top + r.height / 2 - vh / 2) / vh;          // -1 … 1
        el.style.setProperty("--py", (k * -28).toFixed(1) + "px");
      });
    };
    addEventListener("scroll", () => { if (!tick) { tick = true; requestAnimationFrame(upd); } }, { passive: true });
    upd();
  }

  /* Karte der Seeverbindungen */
  $$("[data-map]").forEach((box) => {
    const btns = $$("[data-port-btn]", box), ports = $$(".mp-port", box), routes = $$(".mp-route", box);
    const panels = $$("[data-port-panel]", box), group = $(".mp-routes", box);
    const select = (id, focusBtn) => {
      btns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.portBtn === id)));
      ports.forEach((p) => { const on = p.dataset.port === id; p.classList.toggle("is-on", on); p.setAttribute("aria-pressed", String(on)); });
      routes.forEach((r) => r.classList.toggle("is-on", r.dataset.port === id));
      group && group.classList.toggle("has-on", !!id);
      panels.forEach((p) => (p.hidden = p.dataset.portPanel !== (id || "_")));
      if (focusBtn) btns.find((b) => b.dataset.portBtn === id)?.focus();
    };
    btns.forEach((b) => b.addEventListener("click", () => select(b.getAttribute("aria-pressed") === "true" ? "" : b.dataset.portBtn)));
    ports.forEach((p) => {
      p.addEventListener("click", () => select(p.dataset.port));
      p.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(p.dataset.port); } });
    });
  });

  /* Filter (Galerie, Flotte, Produkte) */
  $$("[data-filter]").forEach((bar) => {
    const target = $(bar.dataset.filter), items = $$("[data-cat]", target), empty = $("[data-empty]", target?.parentNode || d);
    bar.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      $$("button", bar).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      const c = b.dataset.value; let n = 0;
      items.forEach((it) => { const show = c === "*" || it.dataset.cat.split(" ").includes(c); it.hidden = !show; it.classList.remove("is-later"); if (show) n++; });
      if (empty) empty.hidden = n > 0;
      const more = $("[data-more]", target.parentNode); if (more) more.hidden = true;
      if (target.dataset.dense !== undefined) layoutDense(target);
    });
  });
  function layoutDense(grid) {
    let i = 0;
    $$(".gal-it", grid).forEach((it) => { if (it.hidden) return; it.classList.remove("w2", "h2"); const k = i % 9; if (k === 0) it.classList.add("w2", "h2"); else if (k === 5) it.classList.add("w2"); else if (k === 7) it.classList.add("h2"); i++; });
  }
  $$("[data-dense]").forEach(layoutDense);

  /* Schrittweises Nachladen der Galerie */
  $$("[data-more]").forEach((btn) => {
    const grid = $(btn.dataset.more);
    const next = () => { const rest = $$(".is-later", grid); rest.slice(0, 16).forEach((x) => { x.hidden = false; x.classList.remove("is-later"); }); if (rest.length <= 16) btn.hidden = true; layoutDense(grid); };
    btn.addEventListener("click", next);
    if ("IntersectionObserver" in window) new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && !btn.hidden && next()), { rootMargin: "400px" }).observe(btn);
  });

  /* Lightbox mit Zoom, Wischen, Tastatur, Vollbild und Video */
  const lb = $("[data-lightbox]");
  if (lb && typeof lb.showModal === "function") {
    const stage = $(".lb-stage", lb), cap = $(".lb-cap", lb), count = $(".lb-count", lb);
    let list = [], idx = 0, opener = null, zoom = 1, tx = 0, ty = 0;
    const media = () => stage.querySelector("img,video");
    const apply = () => { const m = media(); if (m && m.tagName === "IMG") m.style.transform = zoom > 1 ? `translate(${tx}px,${ty}px) scale(${zoom})` : ""; stage.classList.toggle("is-zoom", zoom > 1); };
    const show = (i) => {
      idx = (i + list.length) % list.length; zoom = 1; tx = ty = 0;
      const a = list[idx]; stage.querySelectorAll("img,video,picture").forEach((x) => x.remove());
      if (a.dataset.video) {
        const v = d.createElement("video"); v.controls = true; v.playsInline = true; v.preload = "metadata"; v.poster = a.dataset.poster || "";
        if (a.dataset.webm) v.append(Object.assign(d.createElement("source"), { src: a.dataset.webm, type: "video/webm" }));
        v.append(Object.assign(d.createElement("source"), { src: a.dataset.video, type: "video/mp4" }));
        stage.append(v); if (!reduce) v.play().catch(() => {});
      } else {
        const p = d.createElement("picture");
        if (a.dataset.avif) p.append(Object.assign(d.createElement("source"), { type: "image/avif", srcset: a.dataset.avif, sizes: "94vw" }));
        if (a.dataset.webp) p.append(Object.assign(d.createElement("source"), { type: "image/webp", srcset: a.dataset.webp, sizes: "94vw" }));
        const im = Object.assign(d.createElement("img"), { src: a.href, alt: a.dataset.alt || "", decoding: "async" });
        if (a.dataset.jpg) { im.srcset = a.dataset.jpg; im.sizes = "94vw"; }
        p.append(im); stage.append(p);
      }
      cap.innerHTML = ""; cap.append(a.dataset.caption || "");
      if (a.dataset.visual) { const s = d.createElement("span"); s.className = "vis-note"; s.textContent = t("visual_nota"); cap.append(s); }
      count.textContent = t("galleria_di", "{n} / {t}").replace("{n}", idx + 1).replace("{t}", list.length);
      [list[idx + 1], list[idx - 1]].forEach((n) => { if (n && !n.dataset.video) { const pre = new Image(); pre.src = n.href; } });
    };
    const open = (a) => {
      const grp = a.closest("[data-lb-group]");
      list = $$("[data-lb]", grp || d).filter((x) => !x.hidden && !x.closest("[hidden]"));
      opener = a; lb.showModal(); show(list.indexOf(a)); $(".lb-x", lb).focus();
    };
    d.addEventListener("click", (e) => { const a = e.target.closest("[data-lb]"); if (a && !e.ctrlKey && !e.metaKey) { e.preventDefault(); open(a); } });
    lb.addEventListener("close", () => { stage.querySelectorAll("video").forEach((v) => v.pause()); if (d.fullscreenElement) d.exitFullscreen(); opener?.focus(); });
    $(".lb-x", lb).addEventListener("click", () => lb.close());
    $(".lb-prev", lb).addEventListener("click", () => show(idx - 1));
    $(".lb-next", lb).addEventListener("click", () => show(idx + 1));
    $(".lb-zoom", lb).addEventListener("click", () => { zoom = zoom > 1 ? 1 : 2.2; tx = ty = 0; apply(); });
    $(".lb-fs", lb).addEventListener("click", () => { if (d.fullscreenElement) d.exitFullscreen(); else lb.requestFullscreen?.().catch(() => {}); });
    lb.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") show(idx + 1); else if (e.key === "ArrowLeft") show(idx - 1);
      else if (e.key === "+" || e.key === "=") { zoom = Math.min(4, zoom + .6); apply(); } else if (e.key === "-") { zoom = Math.max(1, zoom - .6); if (zoom === 1) tx = ty = 0; apply(); }
    });
    let sx = 0, sy = 0, px = 0, py = 0, down = false, moved = false;
    stage.addEventListener("pointerdown", (e) => { if (e.target.closest("button")) return; down = true; moved = false; sx = px = e.clientX; sy = py = e.clientY; stage.setPointerCapture(e.pointerId); });
    stage.addEventListener("pointermove", (e) => {
      if (!down) return; const dx = e.clientX - px, dy = e.clientY - py; px = e.clientX; py = e.clientY;
      if (Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 6) moved = true;
      if (zoom > 1) { tx += dx; ty += dy; apply(); }
    });
    stage.addEventListener("pointerup", (e) => {
      if (!down) return; down = false; const dx = e.clientX - sx;
      if (zoom === 1 && moved && Math.abs(dx) > 50) show(idx + (dx < 0 ? 1 : -1));
      else if (!moved && e.target.tagName === "IMG") { zoom = zoom > 1 ? 1 : 2.2; const r = e.target.getBoundingClientRect(); tx = zoom > 1 ? (r.left + r.width / 2 - e.clientX) * 1.2 : 0; ty = zoom > 1 ? (r.top + r.height / 2 - e.clientY) * 1.2 : 0; apply(); }
    });
    stage.addEventListener("wheel", (e) => { if (!media() || media().tagName !== "IMG") return; e.preventDefault(); zoom = Math.min(4, Math.max(1, zoom - e.deltaY * .0025)); if (zoom === 1) tx = ty = 0; apply(); }, { passive: false });
  }

  /* Startseiten-Galerie */
  $$("[data-slider]").forEach((s) => {
    const tr = $(".slider-track", s), prev = $("[data-prev]", s), next = $("[data-next]", s);
    const by = () => tr.clientWidth * .8;
    const upd = () => { prev.disabled = tr.scrollLeft < 8; next.disabled = tr.scrollLeft + tr.clientWidth > tr.scrollWidth - 8; };
    prev.addEventListener("click", () => tr.scrollBy({ left: -by(), behavior: reduce ? "auto" : "smooth" }));
    next.addEventListener("click", () => tr.scrollBy({ left: by(), behavior: reduce ? "auto" : "smooth" }));
    tr.addEventListener("scroll", upd, { passive: true }); upd();
  });

  /* Zeitleiste */
  const tl = $("[data-timeline]");
  if (tl) {
    const items = $$(".tl-it", tl), links = $$(".tl-nav a"), fill = $(".tl-fill", tl);
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return; const id = e.target.id;
      items.forEach((x) => x.classList.toggle("is-on", x === e.target || items.indexOf(x) < items.indexOf(e.target)));
      links.forEach((l) => { const on = l.hash === "#" + id; l.classList.toggle("is-on", on); if (on) l.scrollIntoView({ block: "nearest", inline: "center" }); });
    }), { rootMargin: "-45% 0px -50% 0px" });
    items.forEach((x) => io.observe(x));
    const prog = () => { const r = tl.getBoundingClientRect(), h = innerHeight * .5; fill.style.setProperty("--p", Math.max(0, Math.min(100, (h - r.top) / r.height * 100)) + "%"); };
    prog(); addEventListener("scroll", prog, { passive: true });
  }

  /* Produktblätter */
  d.addEventListener("click", (e) => {
    const b = e.target.closest("[data-open]"); if (b) { const dl = $(b.dataset.open); if (dl?.showModal) { e.preventDefault(); dl.showModal(); } }
    const x = e.target.closest("[data-close]"); if (x) x.closest("dialog").close();
  });
  $$("dialog.sheet").forEach((dl) => dl.addEventListener("click", (e) => { if (e.target === dl) dl.close(); }));

  /* Google Maps erst nach Einwilligung */
  $$("[data-maps]").forEach((btn) => btn.addEventListener("click", () => {
    const box = btn.closest(".hq-map"), f = d.createElement("iframe");
    f.src = btn.dataset.maps; f.title = btn.dataset.title || "Google Maps"; f.loading = "lazy"; f.referrerPolicy = "strict-origin-when-cross-origin";
    box.append(f); btn.closest(".hq-consent").remove(); box.querySelector("svg")?.remove();
  }));

  /* Allgemeine Kontaktanfrage (Kontaktseite) */
  const kform = $("[data-contatto]");
  if (kform) {
    let ktoken = "";
    fetch("/api/preventivo", { headers: { accept: "application/json" } }).then((r) => r.ok ? r.json() : null).then((j) => { if (j && j.token) ktoken = j.token; }).catch(() => {});
    const esito = $(".kform-esito", kform), btn = $("button[type=submit]", kform);
    kform.addEventListener("input", (e) => { const f = e.target.closest(".fld.is-err"); if (f) f.classList.remove("is-err"); });
    kform.addEventListener("submit", async (e) => {
      e.preventDefault(); let first = null;
      $$("[required]", kform).forEach((el) => {
        const v = el.type === "checkbox" ? el.checked : el.value.trim();
        let k = !v ? (el.name === "privacy" ? "privacy" : "obbligatorio") : el.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(el.value.trim()) ? "email" : "";
        const f = el.closest(".fld"); f.classList.toggle("is-err", !!k); $(".err", f).textContent = k ? t("err_" + k) : ""; if (k && !first) first = el;
      });
      if (first) { first.focus(); return; }
      kform.elements.token.value = ktoken; btn.disabled = true; esito.hidden = true;
      try {
        const r = await fetch(kform.action, { method: "POST", body: new FormData(kform), headers: { accept: "application/json" } });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) throw new Error(j.errore || r.status);
        esito.textContent = kform.dataset.ok + " " + j.rif; esito.className = "kform-esito ok"; esito.hidden = false;
        kform.reset(); $$("input:not([type=hidden]),textarea,select", kform).forEach((x) => (x.disabled = true));
      } catch { esito.textContent = kform.dataset.ko; esito.className = "kform-esito ko"; esito.hidden = false; btn.disabled = false; }
    });
  }

  /* Business Center: freigegebene Daten (Stellen, Fahrzeuge, Standortangaben) – erscheinen nur, wenn vorhanden */
  const esc = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const leggiApi = (p) => fetch("/api/v1" + p, { headers: { accept: "application/json", "x-cav": "1" } }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const lingueTxt = (o, l) => (o && (o[l] || o.it)) || "";
  const fl = $("[data-flotta-live]");
  if (fl) leggiApi("/pubblico/flotta").then((d) => {
    if (!d || !d.veicoli || !d.veicoli.length) return;
    const l = fl.dataset.lang;
    $(".fl-live-grid", fl).innerHTML = d.veicoli.map((v) => `<article class="card fl-live-card">${v.foto ? `<div class="pic r32"><img src="${esc(v.foto)}" alt="${esc(lingueTxt(v.pubblico_titolo, l))}" loading="lazy" decoding="async"></div>` : ""}
      <div class="fl-live-body"><h3>${esc(lingueTxt(v.pubblico_titolo, l))}</h3>${lingueTxt(v.pubblico_testo, l) ? `<p>${esc(lingueTxt(v.pubblico_testo, l))}</p>` : ""}
      <p class="fl-live-meta">${[v.marca && v.modello ? v.marca + " " + v.modello : v.marca, v.anno, v.euro, v.allestimento].filter(Boolean).map(esc).join(" · ")}</p></div></article>`).join("");
    fl.hidden = false;
  });
  $$("[data-sede-live]").forEach((box) => leggiApi("/pubblico/sedi").then((d) => {
    const s_ = d && d.sedi && d.sedi.find((x) => x.chiave === box.dataset.sedeLive); if (!s_) return;
    const l = box.dataset.lang, L = { it: ["Indirizzo", "Contatto", "Orari"], de: ["Adresse", "Kontakt", "Öffnungszeiten"], en: ["Address", "Contact", "Opening hours"] }[l] || ["Indirizzo", "Contatto", "Orari"];
    const ind = [s_.indirizzo, [s_.cap, s_.citta, s_.provincia ? `(${s_.provincia})` : ""].filter(Boolean).join(" ")].filter(Boolean).join("<br>");
    const cont = [s_.telefono ? `<a href="tel:${esc(s_.telefono.replace(/[^\d+]/g, ""))}">${esc(s_.telefono)}</a>` : "", s_.email ? `<a href="mailto:${esc(s_.email)}">${esc(s_.email)}</a>` : ""].filter(Boolean).join(" · ");
    const orari = lingueTxt(s_.orari, l);
    let html = "";
    const icona = (n, lab) => `<dt><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-${n}"/></svg><span class="sr">${lab}</span></dt>`;
    if (s_.indirizzo) html += `${icona("pin", L[0])}<dd>${ind.split("<br>").map(esc).join("<br>")}</dd>`;
    if (cont) html += `${icona("tel", L[1])}<dd>${cont}</dd>`;
    if (orari) html += `${icona("orologio", L[2])}<dd>${esc(orari)}</dd>`;
    if (html) { box.innerHTML = html; box.hidden = false; }
  }));
  const posBox = $("[data-posizioni]");
  if (posBox) {
    const T = JSON.parse(($("#carriere-testi") || {}).textContent || "{}"), l = posBox.dataset.lang, sel = $("#c-posizione_id");
    leggiApi("/pubblico/posizioni").then((d) => {
      const lista = (d && d.posizioni) || [];
      if (!lista.length) { posBox.innerHTML = `<p class="pos-vuoto">${esc(T.nessuna)}</p>`; return; }
      posBox.innerHTML = lista.map((p) => `<article class="card pos" id="posizione-${p.id}"><header><h3>${esc(lingueTxt(p.titolo, l))}</h3>
        <p class="pos-meta">${[p.sede ? T.sedi[p.sede] : "", p.tipo_contratto ? T.ct[p.tipo_contratto] : ""].filter(Boolean).map(esc).join(" · ")}</p></header>
        ${lingueTxt(p.descrizione, l) ? `<p class="pos-testo">${esc(lingueTxt(p.descrizione, l))}</p>` : ""}
        ${lingueTxt(p.requisiti, l) ? `<h4>${esc(T.requisiti)}</h4><p class="pos-testo">${esc(lingueTxt(p.requisiti, l))}</p>` : ""}
        ${lingueTxt(p.offerta, l) ? `<h4>${esc(T.offerta)}</h4><p class="pos-testo">${esc(lingueTxt(p.offerta, l))}</p>` : ""}
        <a class="btn btn-line" href="#candidatura" data-candida="${p.id}">${esc(T.candidati)}</a></article>`).join("");
      lista.forEach((p) => { const o = document.createElement("option"); o.value = p.id; o.textContent = lingueTxt(p.titolo, l); sel.append(o); });
      posBox.addEventListener("click", (e) => { const a = e.target.closest("[data-candida]"); if (a) sel.value = a.dataset.candida; });
      const pre = new URLSearchParams(location.search).get("posizione"); if (pre) sel.value = pre;
    });
  }
  const cform = $("[data-candidatura]");
  if (cform) {
    const T = JSON.parse(($("#carriere-testi") || {}).textContent || "{}");
    let ctoken = "";
    fetch("/api/preventivo", { headers: { accept: "application/json" } }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && j.token) ctoken = j.token; }).catch(() => {});
    const esito = $(".kform-esito", cform), btn = $("button[type=submit]", cform);
    const segna = (el, k) => { const f = el.closest(".fld"); f.classList.toggle("is-err", !!k); $(".err", f).textContent = k ? (T[k] || t("err_" + k)) : ""; };
    cform.addEventListener("input", (e) => { const f = e.target.closest(".fld.is-err"); if (f) f.classList.remove("is-err"); });
    cform.addEventListener("submit", async (e) => {
      e.preventDefault(); let first = null;
      $$("[required]", cform).forEach((el) => {
        let k = "";
        if (el.type === "checkbox") k = el.checked ? "" : "privacy";
        else if (el.type === "file") { const f = el.files[0]; k = !f ? "obbligatorio" : !/\.(pdf|docx?)$/i.test(f.name) ? "file_tipo" : f.size > 5 * 1024 * 1024 ? "file_peso" : ""; }
        else if (!el.value.trim()) k = "obbligatorio";
        else if (el.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(el.value.trim())) k = "email";
        segna(el, k); if (k && !first) first = el;
      });
      if (first) { first.focus(); return; }
      cform.elements.token.value = ctoken; btn.disabled = true; esito.hidden = true;
      try {
        const r = await fetch(cform.action, { method: "POST", body: new FormData(cform), headers: { accept: "application/json", "x-cav": "1" } });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) { if (j.campi) Object.entries(j.campi).forEach(([k, v]) => { const el = cform.elements[k]; if (el && el.closest) segna(el, v); }); throw new Error(j.errore || r.status); }
        esito.textContent = T.ok; esito.className = "kform-esito ok"; esito.hidden = false;
        cform.reset(); $$("input:not([type=hidden]),textarea,select", cform).forEach((x) => (x.disabled = true));
      } catch { esito.textContent = T.ko; esito.className = "kform-esito ko"; esito.hidden = false; btn.disabled = false; }
    });
  }

  /* Angebotsassistent */
  const form = $("[data-wizard]");
  if (form) wizard(form);

  function wizard(form) {
    const steps = $$("fieldset[data-step]", form), dots = $$(".wz-steps li", form);
    const back = $("[data-back]", form), fwd = $("[data-next]", form), send = $("[data-send]", form), alert = $(".wz-alert", form);
    const fileIn = $("input[type=file]", form), fileList = $(".files", form);
    const MAX = 4 * 1024 * 1024, OK = /\.(pdf|jpe?g|png|webp|heic|heif)$/i;
    let cur = 0, files = [], token = "";
    fetch("/api/preventivo", { headers: { accept: "application/json" } }).then((r) => r.ok ? r.json() : null).then((j) => { if (j && j.token) token = j.token; }).catch(() => {});
    const q = new URLSearchParams(location.search);
    if (["edilizia", "logistica"].includes(q.get("tipo"))) { const r = form.querySelector(`input[name=tipo_richiesta][value=${q.get("tipo")}]`); if (r) r.checked = true; }
    if (q.get("sede")) { const r = form.querySelector(`input[name=sede][value="${CSS.escape(q.get("sede"))}"]`); if (r) r.checked = true; }
    if (q.get("servizio")) { const s = form.querySelector(`select[name=servizio] option[value="${CSS.escape(q.get("servizio"))}"]`); if (s) s.selected = true; }
    if (q.get("prodotto")) { const c = form.querySelector(`input[name=prodotti][value="${CSS.escape(q.get("prodotto"))}"]`); if (c) c.checked = true; }
    const val = (n) => { const els = form.elements[n]; if (!els) return ""; if (els instanceof RadioNodeList) return els.value; return els.type === "checkbox" ? (els.checked ? "1" : "") : els.value.trim(); };
    const sync = () => {
      const tipo = val("tipo_richiesta") || "trasporto", az = val("cliente") === "azienda", cons = val("consegna") === "si";
      $$("[data-if]", form).forEach((el) => {
        const [k, v] = el.dataset.if.split("="); const on = k === "tipo" ? v.split("|").includes(tipo) : k === "cliente" ? az === (v === "azienda") : k === "consegna" ? cons === (v === "si") : true;
        el.hidden = !on; $$("input,select,textarea", el).forEach((i) => (i.disabled = !on));
      });
    };
    form.addEventListener("change", sync); sync();
    const msg = (el, k) => { const f = el.closest(".fld") || el.closest("[data-group]"); if (!f) return; f.classList.toggle("is-err", !!k); const e = $(".err", f); if (e) e.textContent = k ? t("err_" + k) : ""; };
    const check = (scope) => {
      let first = null;
      $$("[required]", scope).forEach((el) => {
        if (el.disabled || el.closest("[hidden]")) return;
        let k = "";
        if (el.type === "checkbox") k = el.checked ? "" : el.name === "privacy" ? "privacy" : "obbligatorio";
        else if (el.type === "radio") { if (!form.elements[el.name].value) k = "obbligatorio"; }
        else if (!el.value.trim()) k = "obbligatorio";
        else if (el.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(el.value.trim())) k = "email";
        else if (el.type === "tel" && el.value.replace(/[^\d]/g, "").length < 6) k = "telefono";
        msg(el, k); if (k && !first) first = el;
      });
      const grp = $("[data-need-one]", scope);
      if (grp && !grp.closest("[hidden]")) { const any = $$("input:checked", grp).length > 0; grp.classList.toggle("is-err", !any); $(".err", grp).textContent = any ? "" : t("err_obbligatorio"); if (!any && !first) first = $("input", grp); }
      if (first) first.focus({ preventScroll: false });
      return !first;
    };
    form.addEventListener("input", (e) => { const f = e.target.closest(".fld.is-err"); if (f) f.classList.remove("is-err"); });
    const go = (n, init) => {
      cur = Math.max(0, Math.min(steps.length - 1, n));
      steps.forEach((s, i) => s.classList.toggle("is-on", i === cur));
      dots.forEach((dd, i) => { dd.classList.toggle("is-on", i === cur); dd.classList.toggle("is-done", i < cur); if (i === cur) dd.setAttribute("aria-current", "step"); else dd.removeAttribute("aria-current"); });
      back.hidden = cur === 0; fwd.hidden = cur === steps.length - 1; send.hidden = cur !== steps.length - 1;
      if (cur === steps.length - 1) summary();
      alert.classList.remove("is-on");
      if (init) return;
      const top = form.getBoundingClientRect().top + scrollY - 100; if (scrollY > top) scrollTo({ top, behavior: reduce ? "auto" : "smooth" });
      steps[cur].querySelector("legend")?.setAttribute("tabindex", "-1"); steps[cur].querySelector("legend")?.focus({ preventScroll: true });
    };
    fwd.addEventListener("click", () => { if (check(steps[cur])) go(cur + 1); });
    back.addEventListener("click", () => go(cur - 1));
    form.addEventListener("click", (e) => { const b = e.target.closest("[data-goto]"); if (b) go(+b.dataset.goto); });
    form.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.tagName === "INPUT" && e.target.type !== "checkbox" && cur < steps.length - 1) { e.preventDefault(); fwd.click(); } });

    const showFiles = () => {
      fileList.innerHTML = "";
      files.forEach((f, i) => {
        const li = d.createElement("li"); li.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-file"/></svg><span></span><small></small><button type="button"></button>';
        li.querySelector("span").textContent = f.name; li.querySelector("small").textContent = (f.size / 1024 / 1024).toFixed(2) + " MB";
        const b = li.querySelector("button"); b.textContent = t("rimuovi"); b.addEventListener("click", () => { files.splice(i, 1); showFiles(); }); fileList.append(li);
      });
    };
    const addFiles = (list) => {
      const fe = $(".err", fileIn.closest(".fld")); let err = "";
      [...list].forEach((f) => {
        if (!OK.test(f.name)) err = "file_tipo";
        else if (files.length >= 3) err = "file_num";
        else if (files.reduce((s, x) => s + x.size, 0) + f.size > MAX) err = "file_peso";
        else files.push(f);
      });
      fileIn.closest(".fld").classList.toggle("is-err", !!err); fe.textContent = err ? t("err_" + err) : ""; fileIn.value = ""; showFiles();
    };
    if (fileIn) {
      fileIn.addEventListener("change", () => addFiles(fileIn.files));
      const drop = fileIn.closest(".drop");
      ["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("is-drag"); }));
      ["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove("is-drag")));
      drop.addEventListener("drop", (e) => { e.preventDefault(); addFiles(e.dataTransfer.files); });
    }

    function summary() {
      const box = $("[data-summary]", form); box.innerHTML = "";
      steps.slice(0, -1).forEach((s, i) => {
        const sec = d.createElement("section"), h = d.createElement("header"), dl = d.createElement("dl");
        h.innerHTML = `<span></span><button type="button" data-goto="${i}"></button>`;
        h.querySelector("span").textContent = s.querySelector("legend").textContent; h.querySelector("button").textContent = t("modifica");
        const seen = new Set();
        $$("input,select,textarea", s).forEach((el) => {
          if (el.disabled || el.closest("[hidden]") || el.type === "file" || el.type === "hidden" || el.closest(".hp") || seen.has(el.name)) return;
          seen.add(el.name);
          let v = "";
          if (el.type === "radio") { const c = s.querySelector(`input[name="${el.name}"]:checked`); v = c ? c.closest("label").textContent.trim() : ""; }
          else if (el.type === "checkbox") { v = $$(`input[name="${el.name}"]:checked`, s).map((c) => c.closest("label").textContent.trim()).join(", "); }
          else if (el.tagName === "SELECT") v = el.value ? el.selectedOptions[0].textContent : "";
          else v = el.value.trim();
          const lab = el.type === "radio" || el.type === "checkbox" ? el.closest("[data-group]")?.querySelector(".lbl")?.textContent : form.querySelector(`label[for="${el.id}"]`)?.textContent;
          const dt = d.createElement("dt"), dd = d.createElement("dd"); dt.textContent = (lab || el.name).replace("*", "").trim(); dd.textContent = v || t("nessuno", "—"); dl.append(dt, dd);
        });
        if (i === steps.length - 2 && files.length) { const dt = d.createElement("dt"), dd = d.createElement("dd"); dt.textContent = t("allegati"); dd.textContent = files.map((f) => f.name).join("\n"); dl.append(dt, dd); }
        sec.append(h, dl); box.append(sec);
      });
    }

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      for (let i = 0; i < steps.length; i++) if (!check(steps[i])) { go(i); check(steps[i]); alert.textContent = t("err_riepilogo"); alert.classList.add("is-on"); return; }
      const fd = new FormData(form); fd.delete("allegati"); files.forEach((f) => fd.append("allegati", f, f.name)); fd.set("token", token);
      send.disabled = true; const label = send.innerHTML; send.textContent = t("invio_in_corso");
      try {
        const r = await fetch(form.action, { method: "POST", body: fd, headers: { accept: "application/json" } });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) {
          if (j.campi) { for (const [k, v] of Object.entries(j.campi)) { const el = form.elements[k]; if (el && el.nodeType) { msg(el, v); } } const st = steps.findIndex((s) => s.querySelector(".is-err")); if (st >= 0) go(st); }
          throw new Error(j.errore || "invio");
        }
        const done = $("[data-done]", form.parentNode);
        $(".rif", done).textContent = j.rif; $("[data-mail]", done).hidden = !j.conferma_email; $("[data-vorschau]", done).hidden = !j.vorschau;
        form.hidden = true; done.hidden = false; done.querySelector("h2").focus();
        scrollTo({ top: done.getBoundingClientRect().top + scrollY - 120, behavior: reduce ? "auto" : "smooth" });
      } catch (err) {
        alert.textContent = t("err_invio"); alert.classList.add("is-on");
      } finally { send.disabled = false; send.innerHTML = label; }
    });
    $("[data-reset]", form.parentNode)?.addEventListener("click", () => { form.reset(); files = []; showFiles(); sync(); form.hidden = false; $("[data-done]", form.parentNode).hidden = true; go(0); });
    go(0, true);
  }
})();
