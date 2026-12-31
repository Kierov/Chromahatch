  var $ = (id) => document.getElementById(id), esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]), clone = (o) => JSON.parse(JSON.stringify(o)), BUILTIN_PENSETS = {
    "BIC Cristal 1.6 on white paper": { sub: "#ffffff", pens: [
      { name: "Blue", hex: "#1f3aa0", opacity: 0, width: 0.32, angle: 15 },
      { name: "Red", hex: "#c8202e", opacity: 0, width: 0.32, angle: 75 },
      { name: "Green", hex: "#16814a", opacity: 0, width: 0.32, angle: 135 },
      { name: "Black", hex: "#23232b", opacity: 0, width: 0.32, angle: 45 }
    ] },
    "Gel pens on black board": { sub: "#141414", pens: [
      { name: "Sky blue", hex: "#4fc3f7", opacity: 0.85, width: 0.5, angle: 15 },
      { name: "Pink", hex: "#ff5c9d", opacity: 0.85, width: 0.5, angle: 75 },
      { name: "Yellow", hex: "#f6d32d", opacity: 0.85, width: 0.5, angle: 135 },
      { name: "White", hex: "#f0f0f0", opacity: 0.9, width: 0.5, angle: 45 }
    ] },
    "CMYK fineliners on white paper": { sub: "#ffffff", pens: [
      { name: "Yellow", hex: "#f5d800", opacity: 0.1, width: 0.4, angle: 0 },
      { name: "Magenta", hex: "#e0207a", opacity: 0.1, width: 0.4, angle: 75 },
      { name: "Cyan", hex: "#00a0e0", opacity: 0.1, width: 0.4, angle: 15 },
      { name: "Black", hex: "#222222", opacity: 0.15, width: 0.4, angle: 45 }
    ] }
  }, ADJ = [
    { key: "bright", label: "Brightness", min: -100, max: 100, step: 1, def: 0 },
    { key: "contrast", label: "Contrast", min: -100, max: 100, step: 1, def: 0 },
    { key: "sat", label: "Saturation", min: -100, max: 100, step: 1, def: 0 },
    { key: "gamma", label: "Gamma", min: 0.3, max: 3, step: 0.05, def: 1 },
    { key: "soften", label: "Soften mm", min: 0, max: 5, step: 0.25, def: 0 }
  ], MIX = [
    { key: "cMax", label: "Max coverage", min: 0.1, max: 1, step: 0.05, def: 0.9, tip: "Highest share of the paper one pen may cover. Lower it if dense areas get shiny or overloaded." },
    { key: "lambda", label: "Ink saving", min: 0, max: 0.05, step: 1e-3, def: 2e-3, tip: "Trades colour accuracy for fewer lines. 0 = most accurate." },
    { key: "wL", label: "Lightness weight", min: 0.5, max: 4, step: 0.1, def: 1.5, tip: "Above 1 favours getting light and dark right over getting hue right." },
    { key: "res", label: "Map cell mm", min: 0.25, max: 3, step: 0.05, def: 0.5, tip: "Size of one colour sample on paper. Smaller = more detail, slower." },
    { key: "smooth", label: "Smoothing", min: 0, max: 6, step: 1, def: 1, tip: "Blurs each pen's density map by this many cells so density changes gradually." },
    { key: "vis", label: "Skip unseen ink ΔE", min: 0, max: 10, step: 0.5, def: 0, tip: "Leaves a pen out wherever its ink would change the colour by less than this (Oklab ΔE × 100; about 2 is just noticeable), and lets the other pens make up the difference. Example: light pens under near-black. 0 = off. Try 2–4." },
    { key: "stripe", label: "Stripe reduction", min: 0, max: 10, step: 0.5, def: 4, tip: "Prefers pens close in lightness to the colour they make, so a mid green comes from greens rather than black stripes plus a bright green. 0 = off (pure colour match). Higher = calmer hatching, colours may drift a little." },
    { key: "view", label: "Viewing distance cm", min: 10, max: 500, step: 5, def: 60, tip: "Used for the match score shown after Generate: how alike the plot and the picture look from this far away (lines blur together with distance)." }
  ], OUT = ["width", "offX", "offY", "reg", "regEvery", "regSize", "regGap", "bar", "barSize"], GK = ["feed", "travel", "header", "down", "up", "footer"], DEF = {
    v: 2,
    sub: "#ffffff",
    pens: clone(BUILTIN_PENSETS["BIC Cristal 1.6 on white paper"].pens),
    adj: Object.fromEntries(ADJ.map((a) => [a.key, a.def])),
    mix: Object.fromEntries(MIX.map((a) => [a.key, a.def])),
    style: Compose.defaultStyle(),
    out: { width: 200, offX: 20, offY: 20, reg: 2, regEvery: 1, regSize: 8, regGap: 4, bar: 0, barSize: 10 },
    g: { feed: 2e3, travel: 6e3, header: `G21
G90
M5`, down: `M3 S1000
G4 P0.25`, up: `M5
G4 P0.15`, footer: "M5" },
    calRef: null,
    penSet: "",
    cull: 3,
    opt: { on: 1, order: 2, merge: 0.3, join: 2, ink: 15, minStroke: 0, maxSeg: 0 },
    guides: [],
    net: { pts: [], edges: [] },
    recipes: [],
    assign: [],
    rules: [],
    netOpt: { shape: "hexagons", size: 30, jitter: 0.3, bend: 0, gap: 0, outPen: -1, passes: 1 },
    skip: {},
    dock: !1,
    tab: "orig"
  };
  function migrateV1(o) {
    let s = clone(DEF);
    o.sub && (s.sub = String(o.sub)), Array.isArray(o.pens) && (s.pens = o.pens.map(cleanPen));
    let oo = o.o || {};
    for (let k of ["cMax", "lambda", "wL", "res", "smooth"]) oo[k] != null && (s.mix[k] = +oo[k]);
    for (let k of ["bits", "minLen", "minGap"]) oo[k] != null && (s.style.params.dashes[k] = +oo[k]);
    for (let k of OUT) oo[k] != null && (s.out[k] = +oo[k]);
    if (o.g) for (let k of GK) o.g[k] != null && (s.g[k] = k === "feed" || k === "travel" ? +o.g[k] : String(o.g[k]));
    return s.g.footer === `M5
G0 X0 Y0` && (s.g.footer = "M5"), o.calRef != null && (s.calRef = o.calRef), s;
  }
  var cleanPen = (q) => ({ name: String(q.name || "Pen").slice(0, 40), hex: /^#[0-9a-f]{6}$/i.test(q.hex) ? q.hex : "#808080", opacity: Math.max(0, Math.min(1, +q.opacity || 0)), width: Math.max(0.05, +q.width || 0.5), angle: ((+q.angle || 0) % 180 + 180) % 180, ...q.off ? { off: !0 } : {}, ...+q.refill > 0 ? { refill: +q.refill } : {} });
  function normalize(x) {
    let s = clone(DEF);
    if (!x || typeof x != "object") return s;
    if (x.v !== 2) return migrateV1(x);
    s.sub = String(x.sub || s.sub), Array.isArray(x.pens) && x.pens.length && (s.pens = x.pens.map(cleanPen));
    for (let g of ["adj", "mix", "out", "g", "opt", "netOpt"]) if (x[g]) for (let k in s[g]) x[g][k] != null && (s[g][k] = typeof s[g][k] == "number" ? +x[g][k] : String(x[g][k]));
    x.style && (s.style = Compose.migrate(x.style));
    if (Array.isArray(x.guides)) s.guides = x.guides.slice(0, 100).map((g) => g && Array.isArray(g.p) ? g.p.slice(0, 400).filter((q) => Array.isArray(q) && isFinite(+q[0]) && isFinite(+q[1])).map((q) => [+q[0], +q[1]]) : []).map((p, i) => ({ p, t: x.guides[i] && x.guides[i].t === 1 ? 1 : 0 })).filter((g) => g.p.length >= 4 && (g.p.length - 1) % 3 === 0);
    if (x.net && Array.isArray(x.net.pts) && Array.isArray(x.net.edges)) {
      let np = x.net.pts.slice(0, 5e3).map((q) => [+q[0] || 0, +q[1] || 0]), ok = (i) => Number.isInteger(i) && i >= 0 && i < np.length;
      s.net = { pts: np, edges: x.net.edges.slice(0, 1e4).filter((e) => e && ok(e.a) && ok(e.b) && Array.isArray(e.p) && e.p.length >= 4 && (e.p.length - 1) % 3 === 0).map((e) => ({ a: e.a, b: e.b, p: e.p.map((q) => [+q[0] || 0, +q[1] || 0]) })) };
    }
    Array.isArray(x.recipes) && (s.recipes = x.recipes.slice(0, 200).filter((r) => r && r.style).map((r) => ({ id: String(r.id || Math.random().toString(36).slice(2, 10)).slice(0, 40), name: String(r.name || "Recipe").slice(0, 80), style: Compose.migrate(r.style) })));
    Array.isArray(x.assign) && (s.assign = x.assign.slice(0, 4000).filter((a) => a && isFinite(+a.u) && isFinite(+a.v)).map((a) => ({ u: +a.u, v: +a.v, r: String(a.r || "") })));
    Array.isArray(x.rules) && (s.rules = x.rules.slice(0, 20).filter((r) => r && ["dark", "light", "busy", "calm"].includes(r.k)).map((r) => ({ k: r.k, t: Math.max(0, Math.min(100, +r.t || 0)), r: String(r.r || "") })));
    if (x.cull != null && isFinite(+x.cull)) s.cull = Math.max(0, Math.min(50, +x.cull));
    if (x.skip && typeof x.skip == "object") for (let k in x.skip) x.skip[k] === !0 && (s.skip[String(k).slice(0, 80)] = !0);
    return s.calRef = x.calRef ?? null, s.penSet = String(x.penSet || "").slice(0, 80), s.dock = !!x.dock, s.tab = x.tab || "orig", s;
  }
  var S;
  try {
    S = normalize(JSON.parse(localStorage.getItem("chromahatch.v2")) || JSON.parse(localStorage.getItem("cplot.v1")));
  } catch {
    S = clone(DEF);
  }
  var persist = () => {
    try {
      localStorage.setItem("chromahatch.v2", JSON.stringify(S));
    } catch {
    }
  }, img = null, imgName = "drawing", srcURL = null, result = null, dl = null, projId = null;
  window.claude && window.claude.use && window.claude.use("downloads").then((d) => {
    dl = d;
  }).catch(() => {
  });
  var setStatus = (t) => {
    $("status").textContent = t, $("status").style.color = "";
  }, H_mm = () => img ? S.out.width * img.naturalHeight / img.naturalWidth : 0, VIEW_FOR = { pens: "mix", orig: "orig", mix: "mix", plot: "plot", export: "plot", cal: "cal" }, TITLES = { orig: "Image", mix: "Best possible colour mix", plot: "Plot preview", layer: "Pen layer" };
  function setTab(t) {
    S.tab = t, persist();
    for (let b of $("tabs").children) b.setAttribute("aria-selected", b.dataset.t === t);
    for (let g of document.querySelectorAll("#ctl > [data-g]")) g.hidden = g.dataset.g !== t;
    $("styleBar").hidden = !["orig", "mix", "plot"].includes(t), $("calView").hidden = t !== "cal", $("stageView").hidden = t === "cal", t === "plot" && dial.draw(), t === "cal" && photoData && calDraw(), draw();
  }
  $("tabs").addEventListener("click", (e) => {
    let b = e.target.closest("button");
    b && setTab(b.dataset.t);
  });
  function placeDock() {
    let panel = $("penPanel");
    S.dock ? ($("dock").appendChild(panel), $("dock").hidden = !1, $("dockBtn").textContent = "Unpin") : (document.querySelector("[data-g=pens]").appendChild(panel), $("dock").hidden = !0, $("dockBtn").textContent = "Pin to side");
    let ph = $("dockNote");
    S.dock && !ph && (ph = document.createElement("div"), ph.id = "dockNote", ph.className = "card", ph.innerHTML = '<p class="note">The pen panel is pinned on the left.</p>', document.querySelector("[data-g=pens]").appendChild(ph)), !S.dock && ph && ph.remove();
  }
  $("dockBtn").onclick = () => {
    S.dock = !S.dock, persist(), placeDock();
  };
  function renderPens() {
    $("pens").innerHTML = S.pens.map((p, i) => `
  <div class="pen${p.off ? " off" : ""}" data-i="${i}">
    <span class="grip" tabindex="0" role="button" aria-label="Drag to reorder ${esc(p.name)}; arrow keys move it" data-i="${i}">\u283F</span>
    <input type="checkbox" class="penuse" ${p.off ? "" : "checked"} data-i="${i}" data-k="use" title="Use this pen. Untick to leave it out of the colour mix without removing it." aria-label="Use pen ${i + 1}">
    <input type="color" value="${esc(p.hex)}" data-i="${i}" data-k="hex" aria-label="Pen ${i + 1} colour">
    <input type="text" value="${esc(p.name)}" data-i="${i}" data-k="name" aria-label="Pen ${i + 1} name">
    <input type="number" min="0" max="100" step="5" value="${Math.round(p.opacity * 100)}" data-i="${i}" data-k="opacity" aria-label="Pen ${i + 1} opacity %">
    <input type="number" min="0.05" max="3" step="0.01" value="${p.width}" data-i="${i}" data-k="width" aria-label="Pen ${i + 1} width mm">
    <input type="number" min="0" max="180" step="1" value="${p.angle}" data-i="${i}" data-k="angle" aria-label="Pen ${i + 1} angle">
    <button data-a="rm" data-i="${i}" aria-label="Remove pen ${i + 1}">\u2715</button>
  </div>`).join(""), penLists();
  }
  function penLists() {
    renderCalOpts(), renderLayerSel(), dial && dial.draw();
  }
  $("pens").addEventListener("input", (e) => {
    let t = e.target, i = +t.dataset.i, k = t.dataset.k;
    if (k === "use") { t.checked ? delete S.pens[i].off : S.pens[i].off = !0; t.closest(".pen").classList.toggle("off", !t.checked), persist(), invalidate(); return; }
    k && (S.pens[i][k] = k === "opacity" ? Math.max(0, Math.min(100, +t.value || 0)) / 100 : k === "width" ? Math.max(0.05, +t.value || 0.05) : k === "angle" ? ((+t.value || 0) % 180 + 180) % 180 : t.value, k !== "opacity" && k !== "width" && penLists(), persist(), invalidate());
  });
  $("pens").addEventListener("click", (e) => {
    let b = e.target.closest("button[data-a=rm]");
    if (b) {
      if (S.pens.length < 2) {
        setStatus("Keep at least one pen.");
        return;
      }
      S.pens.splice(+b.dataset.i, 1), renderPens(), persist(), invalidate();
    }
  });
  var drag = null;
  $("pens").addEventListener("pointerdown", (e) => {
    let g = e.target.closest(".grip");
    g && (e.preventDefault(), drag = { row: g.closest(".pen") }, drag.row.classList.add("dragging"), $("pens").setPointerCapture(e.pointerId));
  });
  $("pens").addEventListener("pointermove", (e) => {
    if (!drag) return;
    let after = [...$("pens").children].filter((r) => r !== drag.row).find((r) => {
      let b = r.getBoundingClientRect();
      return e.clientY < b.top + b.height / 2;
    });
    after ? $("pens").insertBefore(drag.row, after) : $("pens").appendChild(drag.row);
  });
  var endDrag = () => {
    if (!drag) return;
    drag.row.classList.remove("dragging");
    let order = [...$("pens").children].map((r) => +r.dataset.i), moved = order.some((v, k) => v !== k);
    S.pens = order.map((i) => S.pens[i]), drag = null, renderPens(), moved && (persist(), invalidate(), setStatus("Pen order changed."));
  };
  $("pens").addEventListener("pointerup", endDrag);
  $("pens").addEventListener("pointercancel", endDrag);
  $("pens").addEventListener("keydown", (e) => {
    let g = e.target.closest(".grip");
    if (!g || e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    let i = +g.dataset.i, j = i + (e.key === "ArrowUp" ? -1 : 1);
    j < 0 || j >= S.pens.length || ([S.pens[i], S.pens[j]] = [S.pens[j], S.pens[i]], renderPens(), persist(), invalidate(), $("pens").querySelector(`.grip[data-i="${j}"]`).focus());
  });
  $("addPen").onclick = () => {
    S.pens.push({ name: "Pen " + (S.pens.length + 1), hex: "#808080", opacity: 0, width: 0.32, angle: S.pens.length * 37 % 180 }), renderPens(), persist(), invalidate();
  };
  $("allApply").onclick = () => {
    let o = $("allOp").value, w = $("allW").value;
    if (o === "" && w === "") {
      setStatus("Fill in opacity and/or width first.");
      return;
    }
    S.pens.forEach((p) => {
      o !== "" && (p.opacity = Math.max(0, Math.min(100, +o)) / 100), w !== "" && (p.width = Math.max(0.05, +w));
    }), renderPens(), persist(), invalidate(), setStatus(`Applied to all ${S.pens.length} pens.`);
  };
  $("sub").addEventListener("input", (e) => {
    S.sub = e.target.value, persist(), invalidate(), draw();
  });
  var dial = createDial($("dial"), {
    pens: () => S.pens,
    onChange: (ang) => {
      S.pens.forEach((p, i) => {
        p.angle = ang[i];
      });
      for (let el of document.querySelectorAll("[data-k=angle]")) el.value = S.pens[+el.dataset.i].angle;
    },
    onCommit: () => {
      persist(), invalidate();
    },
    hint: (t) => {
      $("dialHint").textContent = t;
    }
  });
  $("dialEase").onclick = () => dial.ease();
  $("dialUndo").onclick = () => dial.undo();
  $("angHue").onclick = () => {
    dial.animate(suggestAngles(S.pens, S.sub, "hue")), setStatus("Angles spread by hue: similar colours now cross at wide angles.");
  };
  $("angLight").onclick = () => {
    dial.animate(suggestAngles(S.pens, S.sub, "light")), setStatus("Angles spread by lightness: pens of similar brightness now cross at wide angles.");
  };
  $("angHueG").onclick = () => {
    dial.animate(suggestAngles(S.pens, S.sub, "hue", !0)), setStatus("Angles grouped by hue: similar colours now hatch in neighbouring directions.");
  };
  $("angLightG").onclick = () => {
    dial.animate(suggestAngles(S.pens, S.sub, "light", !0)), setStatus("Angles grouped by lightness: pens of similar brightness now hatch in neighbouring directions.");
  };
  function renderAdj() {
    $("adjust").innerHTML = ADJ.map((a) => `<div class="sl"><span>${a.label}</span><input type="range" id="a_${a.key}" min="${a.min}" max="${a.max}" step="${a.step}" value="${S.adj[a.key]}" aria-label="${a.label}"><output id="ao_${a.key}">${S.adj[a.key]}</output></div>`).join("");
  }
  $("adjust").addEventListener("input", (e) => {
    let k = e.target.id.slice(2);
    k in S.adj && (S.adj[k] = +e.target.value, $("ao_" + k).textContent = e.target.value, persist(), invalidate(), scheduleOrig());
  });
  $("adjReset").onclick = () => {
    for (let a of ADJ) S.adj[a.key] = a.def;
    renderAdj(), persist(), invalidate(), scheduleOrig();
  };
  function adjust(src, w, h, a, Wmm) {
    let out = new Uint8ClampedArray(src.length), k = 1 + a.contrast / 100, b = a.bright / 200, s = 1 + a.sat / 100, g = 1 / a.gamma, lut = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      let v = (i / 255 - 0.5) * k + 0.5 + b;
      v = Math.max(0, Math.min(1, v)), lut[i] = Math.pow(v, g);
    }
    for (let i = 0; i < src.length; i += 4) {
      let r = lut[src[i]], gg = lut[src[i + 1]], bb = lut[src[i + 2]], l = 0.2126 * r + 0.7152 * gg + 0.0722 * bb;
      out[i] = (l + (r - l) * s) * 255, out[i + 1] = (l + (gg - l) * s) * 255, out[i + 2] = (l + (bb - l) * s) * 255, out[i + 3] = src[i + 3];
    }
    let rad = Math.round(a.soften * w / Wmm);
    if (rad >= 1) {
      let tmp = new Float32Array(w * h * 3);
      for (let y = 0; y < h; y++) for (let c = 0; c < 3; c++) {
        let acc = 0, n = 0;
        for (let x = -rad; x < w; x++)
          x + rad < w && (acc += out[(y * w + x + rad) * 4 + c], n++), x - rad - 1 >= 0 && (acc -= out[(y * w + x - rad - 1) * 4 + c], n--), x >= 0 && (tmp[(y * w + x) * 3 + c] = acc / n);
      }
      for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
        let acc = 0, n = 0;
        for (let y = -rad; y < h; y++)
          y + rad < h && (acc += tmp[((y + rad) * w + x) * 3 + c], n++), y - rad - 1 >= 0 && (acc -= tmp[((y - rad - 1) * w + x) * 3 + c], n--), y >= 0 && (out[(y * w + x) * 4 + c] = acc / n);
      }
    }
    return out;
  }
  var origSrc = null, origAdj = null, origPending = !1;
  function buildOrigSrc() {
    let k = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k), c.height = Math.round(img.naturalHeight * k);
    let x = c.getContext("2d");
    x.fillStyle = S.sub, x.fillRect(0, 0, c.width, c.height), x.drawImage(img, 0, 0, c.width, c.height), origSrc = x.getImageData(0, 0, c.width, c.height), origAdj = null;
  }
  function scheduleOrig() {
    origPending || !img || (origPending = !0, requestAnimationFrame(() => {
      origPending = !1, origAdj = null, draw();
    }));
  }
  function getOrigCanvas() {
    if (!origAdj) {
      let d = adjust(origSrc.data, origSrc.width, origSrc.height, S.adj, S.out.width), c = document.createElement("canvas");
      c.width = origSrc.width, c.height = origSrc.height, c.getContext("2d").putImageData(new ImageData(d, origSrc.width, origSrc.height), 0, 0), origAdj = c;
    }
    return origAdj;
  }
  var drop = $("drop");
  drop.onclick = () => $("file").click();
  drop.onkeydown = (e) => {
    (e.key === "Enter" || e.key === " ") && (e.preventDefault(), $("file").click());
  };
  for (let el of [drop, $("stage")])
    el.addEventListener("dragover", (e) => {
      e.preventDefault(), drop.classList.add("on");
    }), el.addEventListener("dragleave", () => drop.classList.remove("on")), el.addEventListener("drop", (e) => {
      e.preventDefault(), drop.classList.remove("on");
      let f = e.dataTransfer.files[0];
      f && f.type.startsWith("image/") && readImage(f);
    });
  $("file").onchange = (e) => {
    let f = e.target.files[0];
    f && readImage(f), e.target.value = "";
  };
  function readImage(f) {
    let r = new FileReader();
    r.onload = () => setImage(r.result, f.name || "drawing"), r.onerror = () => setStatus("Could not read that file."), r.readAsDataURL(f);
  }
  function setImage(url, name) {
    return new Promise((res) => {
      let im = new Image();
      im.onload = () => {
        img = im, srcURL = url, imgName = String(name).replace(/\.[^.]+$/, "").replace(/[^\p{L}\p{N} ._-]/gu, "_") || "drawing", result = null, showResults(), buildOrigSrc(), drop.textContent = `${name} \u2014 ${im.naturalWidth}\xD7${im.naturalHeight} px`, syncHeight(), updateRegNote(), draw(), setStatus("Image loaded. Press Generate."), res(!0);
      }, im.onerror = () => {
        setStatus("Could not read that image."), res(!1);
      }, im.src = url;
    });
  }
  function numField(id, f, val) {
    return `<label title="${esc(f.tip || "")}">${esc(f.label)}<input type="number" id="${id}" min="${f.min ?? ""}" max="${f.max ?? ""}" step="${f.step ?? "any"}" value="${val}"></label>`;
  }
  function renderMix() {
    $("mixFields").innerHTML = MIX.map((f) => numField("m_" + f.key, f, S.mix[f.key])).join("");
  }
  $("mixFields").addEventListener("input", (e) => {
    let k = e.target.id.slice(2);
    k in S.mix && (S.mix[k] = +e.target.value, persist(), invalidate());
  });
  function renderLayerSel() {
    let k = $("layerSel").value;
    $("layerSel").innerHTML = '<option value="mix">All pens mixed</option>' + S.pens.map((p, i) => `<option value="${i}">Layer: ${i + 1}. ${esc(p.name)}</option>`).join(""), k && [...$("layerSel").options].some((o) => o.value === k) && ($("layerSel").value = k);
  }
  $("layerSel").onchange = () => draw();
  // Hatch style in four stages: Regions -> Direction -> Fill -> Line style.
  // Stored as the engine's three slots (style.dir / layout / mark): Regions and Direction together pick style.dir
  // (none + fixed = dial, patches = patches with params.patches.fixed 0|1, none + flow = flow).
  var presetOf = () => Compose.PRESETS.find((p) => p.dir === S.style.dir && p.layout === S.style.layout && (p.mark === S.style.mark || Compose.resolve(S.style).layout.ownMark) && Object.entries(p.set || {}).every(([c, o]) => Object.entries(o).every(([k, v]) => +(S.style.params[c] || {})[k] === v)));
  var REGIONS = [
    { id: "none", name: "None (whole image)", blurb: "The whole image is one region." },
    { id: "patches", name: "Edge patches", blurb: "The image is cut into patches along its edges. Each patch can take its own direction (stage 3); lines stop and restart at patch borders." },
    { id: "net", name: "Drawn / mosaic", blurb: "Regions are what your lines enclose: draw them, or start from a mosaic, then edit points and curves on the preview (Edit regions, bottom left) and pull them onto image edges with Snap to edges." }
  ], DIRECTIONS = [
    { id: "fixed", name: "Fixed angle per pen", blurb: "Every pen hatches at its own angle from the dial below, the same across the whole image." },
    { id: "edges", name: "Follow edges, per region", blurb: "Each patch turns to follow its strongest edges. The top pen follows them exactly; every other pen keeps its dial offset from the top pen." },
    { id: "flow", name: "Smooth edge flow", blurb: "A smooth direction at every point, following the edges and your drawn guides; lines bend continuously. Every pen keeps its dial offset from the top pen." },
    { id: "spiral", name: "Spiral / concentric", blurb: "Rings or one spiral around a centre point: circle, square, hexagon, octagon or a superformula shape. With Parallel rows and Intaglio the rings are exact; with Streamlines and One-line tour lines follow the ring direction, each pen keeping its dial offset." }
  ];
  var stageOf = () => {
    let d = S.style.dir, fx = +(S.style.params.patches || {}).fixed;
    return { regions: d === "patches" ? +(S.style.params.patches || {}).src === 1 ? "net" : "patches" : "none", direction: d === "flow" ? "flow" : d === "spiral" ? "spiral" : d === "patches" && !fx ? "edges" : "fixed" };
  };
  var stageNote = "";
  // Pick style.dir from a Regions + Direction pair; adjusts the other stage when the pair can't work together and says so.
  function setStages(regions, direction, changed) {
    let P = S.style.params.patches || (S.style.params.patches = Compose.defaults(Compose.DIRS[1]));
    stageNote = "";
    if (changed === "regions" && regions === "none" && direction === "edges") direction = "fixed", stageNote = "Direction changed to Fixed angle: following edges per region needs regions.";
    if (changed === "regions" && regions !== "none" && direction === "flow") direction = "edges", stageNote = "Direction changed to Follow edges: smooth edge flow doesn't work inside regions yet.";
    if (changed === "direction" && direction === "edges" && regions === "none") regions = "patches", stageNote = "Regions changed to Edge patches: following edges per region needs regions.";
    if (changed === "direction" && direction === "flow" && regions !== "none") regions = "none", stageNote = "Regions changed to None: smooth edge flow doesn't work inside regions yet.";
    if (changed === "regions" && regions !== "none" && direction === "spiral") direction = "fixed", stageNote = "Direction changed to Fixed angle: spiral / concentric doesn't work inside regions yet.";
    if (changed === "direction" && direction === "spiral" && regions !== "none") regions = "none", stageNote = "Regions changed to None: spiral / concentric doesn't work inside regions yet.";
    if (regions !== "none") S.style.dir = "patches", P.fixed = direction === "fixed" ? 1 : 0, P.src = regions === "net" ? 1 : 0;
    else S.style.dir = direction === "flow" ? "flow" : direction === "spiral" ? "spiral" : "dial";
  }
  function paramHTML(c, P, regions, C, filter = () => !0) {
    return c.params.filter((p) => !p.hidden && filter(p) && (!p.regions || regions) && (!p.layouts || p.layouts.includes(C.layout.id)) && (!p.marks || p.marks.includes(C.mark.id))).map((p) => {
      let a = `data-c="${c.id}" data-p="${p.key}"`, t = esc(p.tip || "");
      return p.type === "range" ? `<label class="rng" title="${t}"><span>${esc(p.label)}<output data-o="${c.id}.${p.key}">${P[p.key]}${esc(p.unit || "")}</output></span><input type="range" ${a} min="${p.min}" max="${p.max}" step="${p.step ?? 1}" value="${P[p.key]}"></label>` : p.type === "select" ? `<label title="${t}">${esc(p.label)}<select ${a}>${p.options.map(([v, l]) => `<option value="${v}" ${+P[p.key] === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>` : `<label title="${t}">${esc(p.label)}<input type="number" ${a} min="${p.min ?? ""}" max="${p.max ?? ""}" step="${p.step ?? "any"}" value="${P[p.key]}"></label>`;
    }).join("");
  }
  var selHTML = (stage, list, cur, why = () => "") => `<select data-stage="${stage}" aria-label="${stage}">${list.map((x) => { let w = why(x); return `<option value="${x.id}" ${x.id === cur ? "selected" : ""} ${w ? "disabled" : ""}>${esc(x.name)}${w ? " \u2014 " + esc(w) : ""}</option>`; }).join("")}</select>`;
  function renderStyle() {
    let C0 = Compose.resolve(S.style);
    C0.dir.layouts && !C0.dir.layouts.includes(S.style.layout) && (S.style.layout = C0.dir.layouts[0]);
    for (let c of [...Compose.DIRS, ...Compose.LAYOUTS, ...Compose.MARKS]) S.style.params[c.id] || (S.style.params[c.id] = Compose.defaults(c));
    let pr = presetOf(), C = Compose.resolve(S.style), st = stageOf(), regions = st.regions === "patches" && C.layout.id === "rows", PP = S.style.params.patches, PD = S.style.params[C.dir.id];
    let cur = JSON.stringify(S.style), saved = S.recipes.find((r) => JSON.stringify(r.style) === cur), selv = saved ? "u:" + saved.id : pr ? pr.id : "custom";
    $("styleSel").innerHTML = `<optgroup label="Built-in">${Compose.PRESETS.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join("")}</optgroup>` + (S.recipes.length ? `<optgroup label="Yours">${S.recipes.map((r) => `<option value="u:${esc(r.id)}">${esc(r.name)}</option>`).join("")}</optgroup>` : "") + (selv === "custom" ? '<option value="custom">Custom (not saved)</option>' : ""), $("styleSel").value = selv;
    $("recUpd").disabled = $("recDel").disabled = !saved && !(S.curRecipe && S.recipes.some((r) => r.id === S.curRecipe));
    let R = REGIONS.find((x) => x.id === st.regions), D = DIRECTIONS.find((x) => x.id === st.direction), note = (n) => n ? `<p class="chg">${esc(n)}</p>` : "";
    let NO = S.netOpt, nOpt = (k, l, v, t) => `<option value="${v}" ${String(NO[k]) === String(v) ? "selected" : ""}>${esc(l)}</option>`;
    $("stRegions").innerHTML = selHTML("regions", REGIONS, st.regions) + `<p class="note">${esc(R.blurb)}</p>` +
      (st.regions === "patches" ? `<div class="g2">${paramHTML(Compose.DIRS[1], PP, regions, C, (p) => p.stage === "regions")}</div>` : "") +
      (st.regions === "net" ? `<h3>Mosaic</h3><div class="g2"><label title="Shape of the cells">Shape<select data-no="shape">${[["squares", "Squares"], ["hexagons", "Hexagons"], ["triangles", "Triangles"], ["bricks", "Bricks"]].map(([v, l]) => nOpt("shape", l, v)).join("")}</select></label><label title="Cell width">Cell size mm<input type="number" data-no="size" min="3" step="1" value="${NO.size}"></label><label class="rng" title="How far points wander from the regular grid"><span>Irregular<output>${Math.round(NO.jitter * 100)}%</output></span><input type="range" data-no="jitter" min="0" max="1" step="0.05" value="${NO.jitter}"></label><label class="rng" title="How much each line bends"><span>Bend<output>${Math.round(NO.bend * 100)}%</output></span><input type="range" data-no="bend" min="0" max="1" step="0.05" value="${NO.bend}"></label></div><div class="row"><button type="button" id="nMosaic" title="Replace the region lines with a new mosaic (Undo brings the old ones back). Each press gives a new random variation.">Make mosaic</button></div>
        <h3>Between regions</h3><div class="g2"><label title="Empty paper left along every region line, in mm (0 = regions touch)">Gap mm<input type="number" data-no="gap" min="0" step="0.5" value="${NO.gap}"></label><label title="Draw the region lines themselves with one pen">Outline pen<select data-no="outPen"><option value="-1">None</option>${S.pens.map((p, i) => nOpt("outPen", `${i + 1}. ${p.name}`, i)).join("")}</select></label><label title="How many times each outline is drawn (back and forth)">Outline passes<input type="number" data-no="passes" min="1" max="6" step="1" value="${NO.passes}"></label></div><p class="note">${S.net.edges.length ? `${S.net.edges.length} lines, ${S.net.pts.length} points.` : "No region lines yet: make a mosaic or draw lines with Edit regions."}</p>` : "") + note(stageNote.startsWith("Regions") ? stageNote : "");
    $("stDir").innerHTML = selHTML("direction", DIRECTIONS, st.direction, (x) => x.id === "edges" && st.regions === "none" ? "needs regions (stage 1)" : (x.id === "flow" || x.id === "spiral") && st.regions !== "none" ? "not inside regions yet" : x.id === "flow" && C.layout.id === "rows" ? "needs Streamlines, One-line tour or Intaglio (stage 2)" : "") + `<p class="note">${esc(D.blurb)}</p>` +
      (st.direction === "fixed" ? "" : `<div class="g2">${paramHTML(C.dir, PD, regions, C, (p) => p.stage !== "regions")}</div>`) + note(stageNote.startsWith("Direction") ? stageNote : "");
    $("stFill").innerHTML = selHTML("fill", Compose.LAYOUTS, C.layout.id) + `<p class="note">${esc(C.layout.blurb || (C.layout.id === "rows" ? "Straight parallel rows at the stage 3 direction, spaced so each pen lays the ink its colour needs." : ""))}</p><div class="g2">${paramHTML(C.layout, S.style.params[C.layout.id], regions, C)}</div>`;
    $("stLine").innerHTML = C.layout.ownMark ? `<select disabled aria-label="line style"><option>Not used</option></select><p class="note">${C.layout.id === "tour" ? "One-line tour draws one plain continuous line per pen" : "Intaglio builds its lines from plain strokes"}, so there is no line style to choose.</p>` :
      selHTML("line", Compose.MARKS, C.mark.id) + `<p class="note">${esc(C.mark.blurb || "")}</p><div class="g2">${paramHTML(C.mark, S.style.params[C.mark.id], regions, C)}</div>`;
    let sums = { regions: R.name, direction: D.name, fill: C.layout.name, line: C.layout.ownMark ? "Not used" : C.mark.name }, changed = stageNote.startsWith("Regions") ? "regions" : stageNote.startsWith("Direction") ? "direction" : "";
    for (let k in sums) { let e = $("sum_" + k); e.textContent = sums[k] + (k === changed ? " \u00b7 changed" : ""), e.classList.toggle("chg", k === changed), e.title = k === changed ? stageNote : ""; }
    stageOpen(openStage);
    $("dialCard").hidden = !1, hasField = !!(C.dir.field || C.dir.flow), renderGuideBar(), fieldRowSync(), renderNetBar(), renderRegionUse();
  }
  // Collapsible stages: one open at a time (or none); remembered between visits.
  var openStage = (() => { try { return localStorage.getItem("chromahatch.openStage") || ""; } catch { return ""; } })();
  function stageOpen(k) {
    openStage = k;
    try { localStorage.setItem("chromahatch.openStage", k); } catch {}
    for (let b of document.querySelectorAll("#hatchStages .sthead")) b.setAttribute("aria-expanded", b.dataset.s === k ? "true" : "false");
    for (let d of document.querySelectorAll("#hatchStages .stbody")) d.hidden = d.dataset.b !== k;
    k === "direction" && dial && dial.draw();
  }
  var hasField, fieldRowSync = () => { $("fieldRow").hidden = !hasField || S.tab !== "plot"; };
  $("showField").onchange = () => draw();
  // The stages' Direction for a style (fixed | edges | flow)
  var dirOf = (st) => st.dir === "flow" ? "flow" : st.dir === "patches" && !+(st.params.patches || {}).fixed ? "edges" : "fixed";
  // Style of a recipe id: "" = the stages, "b:<preset>" = built-in on top of the current settings, "u:<id>" = saved
  function recipeStyle(id) {
    if (id.startsWith("u:")) { let r = S.recipes.find((x) => x.id === id.slice(2)); return r ? clone(r.style) : null; }
    let p = Compose.PRESETS.find((x) => x.id === id.slice(2));
    if (!p) return null;
    let st = clone(S.style);
    st.dir = p.dir, st.layout = p.layout, st.mark = p.mark;
    for (let [c, o] of Object.entries(p.set || {})) Object.assign(st.params[c] || (st.params[c] = {}), o);
    return st;
  }
  var recipeName = (id) => !id ? "Stages above" : id.startsWith("u:") ? (S.recipes.find((x) => x.id === id.slice(2)) || { name: "(deleted recipe)" }).name : (Compose.PRESETS.find((x) => x.id === id.slice(2)) || { name: "?" }).name;
  var recipeOpts = (sel) => `<option value="" ${sel === "" ? "selected" : ""}>Stages above</option><optgroup label="Built-in">${Compose.PRESETS.map((p) => `<option value="b:${p.id}" ${sel === "b:" + p.id ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</optgroup>` + (S.recipes.length ? `<optgroup label="Yours">${S.recipes.map((r) => `<option value="u:${esc(r.id)}" ${sel === "u:" + r.id ? "selected" : ""}>${esc(r.name)}</option>`).join("")}</optgroup>` : "");
  var TINT = ["#7a3cff", "#00a3a3", "#ff3d7f", "#ffb000", "#2d7dff", "#3fae49", "#ff6a00", "#a05a2c"];
  var usedRecipeIds = () => [...new Set([...S.rules.map((r) => r.r), ...S.assign.map((a) => a.r)].filter((x) => x && recipeStyle(x)))];
  var tintOf = (id) => { let i = usedRecipeIds().indexOf(id); return i < 0 ? null : TINT[i % TINT.length]; };
  function recipeMsg() {
    if (stageOf().regions === "none") return { recipes: [], assign: [], rules: [], recipeIds: [] };
    let ids = usedRecipeIds(), ix = (id) => id ? ids.indexOf(id) : -1;
    return { recipes: ids.map(recipeStyle), recipeIds: ids, rules: S.rules.filter((r) => !r.r || ids.includes(r.r)).map((r) => ({ k: r.k, t: r.t, r: ix(r.r) })), assign: S.assign.filter((a) => !a.r || ids.includes(a.r)).map((a) => ({ u: a.u, v: a.v, r: ix(a.r) })) };
  }
  $("styleSel").onchange = () => {
    let v = $("styleSel").value, keep = stageOf().regions;
    if (v.startsWith("u:")) {
      let r = S.recipes.find((x) => x.id === v.slice(2));
      r && (S.style = clone(r.style), S.curRecipe = r.id);
    } else {
      let p = Compose.PRESETS.find((x) => x.id === v);
      if (p) { S.style.dir = p.dir, S.style.layout = p.layout, S.style.mark = p.mark; for (let [c, o] of Object.entries(p.set || {})) Object.assign(S.style.params[c] || (S.style.params[c] = {}), o); }
      S.curRecipe = "";
    }
    stageNote = "";
    // drawn regions stay: a recipe never removes your region lines
    if (keep === "net") { let d = dirOf(S.style); setStages("net", d === "flow" ? "edges" : d, "regions"), d === "flow" && (stageNote = "Direction changed to Follow edges: smooth edge flow doesn't work inside regions yet."); }
    renderStyle(), persist(), invalidate(), redraw();
  };
  $("recSave").onclick = async () => {
    let n = await askName("Save these stages as a recipe", "");
    if (!n) return;
    let id = Math.random().toString(36).slice(2, 10);
    S.recipes.push({ id, name: n.slice(0, 80), style: clone(S.style) }), S.curRecipe = id, persist(), renderStyle(), setStatus(`Recipe "${n}" saved.`);
  };
  $("recUpd").onclick = () => {
    let v = $("styleSel").value, id = v.startsWith("u:") ? v.slice(2) : S.curRecipe, r = S.recipes.find((x) => x.id === id);
    if (!r) return setStatus("Choose one of your recipes to update, or use Save as.");
    r.style = clone(S.style), persist(), renderStyle(), invalidate(), setStatus(`Recipe "${r.name}" updated.`);
  };
  $("recDel").onclick = (e) => {
    let v = $("styleSel").value, id = v.startsWith("u:") ? v.slice(2) : S.curRecipe, r = S.recipes.find((x) => x.id === id);
    if (!r) return setStatus("Choose one of your recipes to delete.");
    confirmBtn(e.currentTarget, () => { S.recipes = S.recipes.filter((x) => x !== r), S.curRecipe = "", persist(), renderStyle(), invalidate(), setStatus(`Recipe "${r.name}" deleted; regions that used it go back to the stages.`); });
  };
  // ---------- Regions use: rules and painting ----------
  var PAINT = { on: !1, last: null };
  var RULEK = [["dark", "Darker than"], ["light", "Lighter than"], ["busy", "Busier than"], ["calm", "Calmer than"]];
  function renderRegionUse() {
    let box = $("regionUse");
    if (!box || typeof PAINT == "undefined" || !PAINT) return;
    let on = stageOf().regions !== "none";
    box.hidden = !on;
    if (!on) return PAINT.on && setPaint(!1);
    $("ruleList").innerHTML = S.rules.length ? S.rules.map((r, i) => { let c = tintOf(r.r); return `<div class="rule" data-i="${i}"><span class="sw" style="background:${c || "transparent"};border:1px solid ${c || "#bbb"}"></span><select data-rk="${i}" aria-label="Rule ${i + 1} kind">${RULEK.map(([k, l]) => `<option value="${k}" ${r.k === k ? "selected" : ""}>${l}</option>`).join("")}</select><input type="number" data-rt="${i}" min="0" max="100" step="5" value="${r.t}" aria-label="Rule ${i + 1} threshold" title="Darker / lighter: average lightness of the region, 0 = black, 100 = white. Busier / calmer: how much detail it has, 100 = the busiest region."><span>%</span><span>\u2192</span><select data-rr="${i}" aria-label="Rule ${i + 1} recipe">${recipeOpts(r.r)}</select><button data-rdel="${i}" title="Remove this rule" aria-label="Remove rule ${i + 1}">\u00d7</button></div>`; }).join("") : '<p class="note">No rules.</p>';
    let pv = $("paintRec").value || "";
    $("paintRec").innerHTML = recipeOpts(PAINT.sel ?? pv);
    let n = S.assign.length, ids = usedRecipeIds();
    $("paintNote").innerHTML = (n ? `${n} painted spot${n === 1 ? "" : "s"}. ` : "Nothing painted. ") + (ids.length ? "Colours on the preview while painting: " + ids.map((id) => `<span class="sw" style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${tintOf(id)}"></span> ${esc(recipeName(id))}`).join(", ") + "." : "") + (result && result.stale ? " Press Generate to apply." : "");
  }
  function setPaint(v) {
    PAINT.on = v, $("paintOn").setAttribute("aria-pressed", v ? "true" : "false"), $("paintOn").textContent = v ? "Done painting" : "Paint regions";
    v && (NE.on = !1, NE.sel = NE.selPt = -1, renderNetBar(), GE.on = !1, GE.sel = -1, renderGuideBar());
    $("cv").classList.toggle("gdraw", v || NE.on || GE.on), redraw();
  }
  $("ruleAdd").onclick = () => { S.rules.push({ k: "dark", t: 30, r: S.recipes.length ? "u:" + S.recipes[0].id : "b:" + Compose.PRESETS[0].id }), persist(), renderRegionUse(), invalidate(); };
  $("regionUse").addEventListener("change", (e) => {
    let d = e.target.dataset;
    if (d.rk != null) S.rules[+d.rk].k = e.target.value;
    else if (d.rt != null) S.rules[+d.rt].t = Math.max(0, Math.min(100, +e.target.value || 0));
    else if (d.rr != null) S.rules[+d.rr].r = e.target.value;
    else if (e.target.id === "paintRec") return PAINT.sel = e.target.value;
    else return;
    persist(), renderRegionUse(), invalidate(), redraw();
  });
  $("regionUse").addEventListener("click", (e) => {
    let d = e.target.dataset;
    d.rdel != null && (S.rules.splice(+d.rdel, 1), persist(), renderRegionUse(), invalidate(), redraw());
  });
  $("paintOn").onclick = () => setPaint(!PAINT.on);
  renderRegionUse();
  $("paintClear").onclick = (e) => { S.assign.length && confirmBtn(e.currentTarget, () => { S.assign = [], persist(), renderRegionUse(), invalidate(), redraw(); }); };
  {
    let cv = $("cv"), at = (e) => { let r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; }, act = null;
    let dab = (px, py) => {
      let dpr = window.devicePixelRatio || 1;
      if (PAINT.last && Math.hypot(px - PAINT.last[0], py - PAINT.last[1]) < 8 * dpr) return;
      PAINT.last = [px, py];
      let [u, v] = gFromScreen(px, py);
      if (u < 0 || v < 0 || u > 1 || v > 1) return;
      S.assign.push({ u, v, r: $("paintRec").value || "" }), S.assign.length > 4000 && S.assign.shift(), tintCache = null, redraw();
    };
    cv.addEventListener("pointerdown", (e) => { if (!PAINT.on || !GV || e.button !== 0 || act != null) return; e.stopImmediatePropagation(), cv.setPointerCapture(e.pointerId), act = e.pointerId, PAINT.last = null, dab(...at(e)); }, { capture: !0 });
    cv.addEventListener("pointermove", (e) => { e.pointerId === act && (e.stopImmediatePropagation(), dab(...at(e))); }, { capture: !0 });
    let up = (e) => { e.pointerId === act && (e.stopImmediatePropagation(), act = null, persist(), invalidate(), renderRegionUse()); };
    cv.addEventListener("pointerup", up, { capture: !0 }), cv.addEventListener("pointercancel", up, { capture: !0 });
  }
  // Tint regions by recipe while painting: last Generate's assignment, with spots painted since on top
  var tintCache = null;
  function drawTint(x) {
    if (!PAINT.on || !GV || !result || !result.field || !result.field.labels) return;
    let F = result.field, w = result.mw, h = result.mh, key = [result, S.assign.length, JSON.stringify(usedRecipeIds())].join("|");
    if (!tintCache || tintCache.key !== key) {
      let n = F.n || 1, rid = new Array(n).fill("");
      result.regionRecipe && result.regionRecipe.forEach((k, g) => { rid[g] = k >= 0 ? result.recipeIds[k] || "" : ""; });
      for (let a of S.assign) { let xx = Math.min(w - 1, Math.max(0, a.u * w | 0)), yy = Math.min(h - 1, Math.max(0, a.v * h | 0)); rid[F.labels[yy * w + xx]] = a.r; }
      let c = document.createElement("canvas");
      c.width = w, c.height = h;
      let cx = c.getContext("2d"), im = cx.createImageData(w, h), rgb = rid.map((id) => { let t = id && tintOf(id); return t ? [parseInt(t.slice(1, 3), 16), parseInt(t.slice(3, 5), 16), parseInt(t.slice(5, 7), 16)] : null; });
      for (let i = 0; i < w * h; i++) { let col = rgb[F.labels[i]]; col && (im.data[4 * i] = col[0], im.data[4 * i + 1] = col[1], im.data[4 * i + 2] = col[2], im.data[4 * i + 3] = 150); }
      cx.putImageData(im, 0, 0), tintCache = { key, c };
    }
    x.save(), x.setTransform(Z.z, 0, 0, Z.z, Z.tx, Z.ty), x.imageSmoothingEnabled = !1, x.drawImage(tintCache.c, GV.x0, GV.y0, GV.sx, GV.sy), x.restore();
  }
  $("hatchStages").addEventListener("click", (e) => {
    if (e.target.id === "nMosaic") return makeMosaic();
    let b = e.target.closest(".sthead");
    b && stageOpen(openStage === b.dataset.s ? "" : b.dataset.s);
  });
  $("hatchStages").addEventListener("change", (e) => {
    if (e.target.dataset.no) return;
    let k = e.target.dataset.stage;
    if (!k) return;
    let st = stageOf(), v = e.target.value;
    if (k === "regions") setStages(v, st.direction, k);
    else if (k === "direction") setStages(st.regions, v, k);
    else if (k === "fill") {
      stageNote = "";
      if (st.direction === "flow" && !(Compose.DIRS.find((x) => x.id === "flow").layouts || []).includes(v)) { let d = st.regions === "none" ? "fixed" : "edges"; setStages(st.regions, d, "fill"), stageNote = `Direction changed to ${DIRECTIONS.find((x) => x.id === d).name}: smooth edge flow needs Streamlines, One-line tour or Intaglio.`; }
      S.style.layout = v;
    } else stageNote = "", S.style.mark = v;
    renderStyle(), persist(), invalidate(), redraw();
  });
  $("hatchStages").addEventListener("input", (e) => {
    let nk = e.target.dataset.no;
    if (nk) {
      let v = e.target.value;
      S.netOpt[nk] = nk === "shape" ? v : +v;
      let o = e.target.closest("label") && e.target.closest("label").querySelector("output");
      o && (o.textContent = Math.round(+v * 100) + "%"), persist(), ["gap", "outPen", "passes"].includes(nk) && invalidate(), nk === "outPen" && draw();
      return;
    }
    let c = e.target.dataset.c, k = e.target.dataset.p;
    if (!c || !k) return;
    S.style.params[c][k] = +e.target.value, persist(), invalidate();
    let o = $("hatchStages").querySelector(`output[data-o="${c}.${k}"]`), comp = [...Compose.DIRS, ...Compose.LAYOUTS, ...Compose.MARKS].find((x) => x.id === c), pd = comp && comp.params.find((q) => q.key === k);
    o && (o.textContent = e.target.value + (pd && pd.unit || ""));
  });
  var aspect = () => img ? img.naturalWidth / img.naturalHeight : null;
  function syncHeight() {
    let a = aspect();
    $("o_height").value = a ? Math.round(S.out.width / a * 10) / 10 : "", $("o_height").disabled = !a, $("o_height").placeholder = a ? "" : "needs image";
  }
  function syncOut() {
    for (let k of OUT) $("o_" + k).value = S.out[k];
    for (let k of GK) $("g_" + k).value = S.g[k];
    typeof syncOpt == "function" && syncOpt();
    syncHeight();
  }
  for (let k of OUT) $("o_" + k).addEventListener("input", (e) => {
    S.out[k] = +e.target.value, persist(), updateRegNote(), k === "width" ? (syncHeight(), invalidate(), origAdj = null) : draw();
  });
  for (let k of GK) $("g_" + k).addEventListener("input", (e) => {
    S.g[k] = k === "feed" || k === "travel" ? +e.target.value : e.target.value, persist(), result && renderStats();
  });
  $("o_height").addEventListener("input", (e) => {
    let a = aspect(), h = +e.target.value;
    !a || !(h > 0) || (S.out.width = Math.round(h * a * 10) / 10, $("o_width").value = S.out.width, persist(), invalidate(), updateRegNote());
  });
  // Pen culling: a pen is left out when it has no lines, or when the user unticked it (remembered per pen colour + name).
  var penKey = (l) => l.hex + "|" + l.name, hasLines = (l) => !!(l.segs && l.segs.length), kept = (l) => hasLines(l) && !S.skip[penKey(l)];
  var markPen = () => {
    if (!result) return 0;
    let i = result.layers.findIndex(kept);
    return i < 0 ? 0 : i;
  };
  // Final drawing order for pen i: marks/colour bar, then the optimised lines. Cached per result + settings.
  var planCache = { res: null, key: "", segs: [], info: [] };
  function planned(i) {
    let o = S.opt, key = JSON.stringify([o, S.out, markPen()]);
    (planCache.res !== result || planCache.key !== key) && (planCache = { res: result, key, segs: [], info: [] });
    if (planCache.segs[i]) return planCache.segs[i];
    let l = result.layers[i], ex = extras(i, result.W, result.H, result.layers), body = l.segs, info = { joins: 0, merges: 0, dropS: 0, dropL: 0, dropInk: 0 };
    // Remove: straight moves longer than maxSeg (e.g. TSP jumps across the picture), then whole strokes shorter than minStroke (specks, stipple)
    let mn = +o.minStroke || 0, mx = +o.maxSeg || 0;
    if ((mn > 0 || mx > 0) && body.length) {
      let keep = [], run = [], runL = 0, len = (q) => Math.hypot(q[2] - q[0], q[3] - q[1]);
      let close = () => { run.length && (mn > 0 && runL < mn ? (info.dropS++, info.dropInk += runL) : keep.push(...run)), run = [], runL = 0; };
      for (let q of body) {
        let L = len(q);
        if (mx > 0 && L > mx) { info.dropL++, info.dropInk += L, close(); continue; }
        let p = run[run.length - 1];
        p && Math.hypot(q[0] - p[2], q[1] - p[3]) >= 0.05 && close(), run.push(q), runL += L;
      }
      close(), body = keep;
    }
    if (o.on && body.length) {
      let m = result.maps[i], mw = result.mw, mh = result.mh, sx = mw / result.W, sy = mh / result.H, last = ex.length ? ex[ex.length - 1] : null;
      let r = Paths.optimise(body, { order: o.order ? "near" : "keep", twoOpt: +o.order === 2, budget: 400, merge: o.merge, join: o.join, ink: o.ink / 100, start: last ? [last[2], last[3]] : [0, 0],
        inkAt: (x, y) => m ? m[Math.min(mh - 1, Math.max(0, y * sy | 0)) * mw + Math.min(mw - 1, Math.max(0, x * sx | 0))] : 1 });
      body = r.segs, info = { ...info, joins: r.joins, merges: r.merges };
    }
    return planCache.info[i] = info, planCache.segs[i] = [...ex, ...body];
  }
  var keptIdx = () => result ? result.layers.map((l, i) => kept(l) ? i : -1).filter((i) => i >= 0) : [];
  function extras(i, W, H, pens) {
    let out = [];
    if (S.out.reg && (S.out.regEvery || i === markPen()) && out.push(...core_default.regMarks(W, H, S.out.reg, S.out.regSize, S.out.regGap).segs), S.out.bar) {
      let p = pens[i], b = S.out.barSize, sp = 2, d = (S.out.reg ? S.out.regGap + (S.out.reg === 6 ? 0 : S.out.regSize) : 0) + 4, ho = { angle: p.angle, pitch: Math.max(0.1, p.width), phase: 0.5, bits: 4, minLen: 0, minGap: 0, hyst: 0 }, pos = S.out.bar === 1 ? [[W + d, i * (b + sp)], [W + d + b + sp, i * (b + sp)]] : [[i * (b + sp), H + d], [i * (b + sp), H + d + b + sp]];
      out.push(...core_default.hatch(() => 1, pos[0][0], pos[0][1], b, b, ho), ...core_default.hatch(() => 0.5, pos[1][0], pos[1][1], b, b, ho));
    }
    return out;
  }
  function bounds(lists2, W, H) {
    let x0 = 0, y0 = 0, x1 = W, y1 = H;
    for (let l of lists2) for (let [a, b, c, d] of l)
      x0 = Math.min(x0, a, c), y0 = Math.min(y0, b, d), x1 = Math.max(x1, a, c), y1 = Math.max(y1, b, d);
    return [x0, y0, x1, y1];
  }
  function updateRegNote() {
    if (!img) {
      $("regNote").textContent = 'Marks and the colour bar go outside the image. With "every pen", each pen redraws the marks, so a shifted layer shows at once.';
      return;
    }
    let W = S.out.width, H = H_mm(), bb = bounds(S.pens.map((_, i) => extras(i, W, H, S.pens)), W, H), t = "";
    if (S.out.reg) {
      let m = core_default.regMarks(W, H, S.out.reg, S.out.regSize, S.out.regGap);
      t += `Re-zero point: ${m.refName}, at X${(S.out.offX + m.ref[0]).toFixed(1)} Y${(S.out.offY + H - m.ref[1]).toFixed(1)} mm. `;
    }
    t += `Plot area ${(bb[2] - bb[0]).toFixed(0)} \xD7 ${(bb[3] - bb[1]).toFixed(0)} mm, X${(S.out.offX + bb[0]).toFixed(1)}\u2013${(S.out.offX + bb[2]).toFixed(1)}, Y${(S.out.offY + H - bb[3]).toFixed(1)}\u2013${(S.out.offY + H - bb[1]).toFixed(1)}.`, (S.out.offX + bb[0] < 0 || S.out.offY + H - bb[3] < 0) && (t += " Warning: part of it falls below zero; raise offset X or Y."), $("regNote").textContent = t;
  }
  var lastG = "g_header";
  for (let k of ["header", "down", "up", "footer"]) $("g_" + k).addEventListener("focus", () => {
    lastG = "g_" + k;
  });
  $("grefBody").innerHTML = GREF.map((g) => `<h3 style="margin:12px 0 4px">${esc(g.group)}</h3><table><tbody>${g.items.map(([c, d, used], i) => `<tr><td>${esc(c)}</td><td>${esc(d)} ${used ? '<span class="used">used</span>' : ""}</td><td><button data-code="${esc(c)}" style="min-height:30px">Add</button></td></tr>`).join("")}</tbody></table>`).join("");
  $("grefBtn").onclick = () => {
    $("grefModal").hidden = !1, $("grefClose").focus();
  };
  $("grefClose").onclick = () => {
    $("grefModal").hidden = !0;
  };
  $("grefModal").addEventListener("click", (e) => {
    if (e.target === $("grefModal")) {
      $("grefModal").hidden = !0;
      return;
    }
    let b = e.target.closest("button[data-code]");
    if (!b) return;
    let code = b.dataset.code.split(" / ")[0].replace(/\.\./g, "").trim(), ta = $(lastG), key = lastG.slice(2);
    ta.value = (ta.value.trim() ? ta.value.replace(/\s*$/, `
`) : "") + code, S.g[key] = ta.value, persist(), setStatus(`Added "${code}" to ${key}. Fill in any values it needs.`);
  });
  var worker = null, runId = 0;
  function invalidate() {
    result && (result.stale = !0, $("go").classList.add("stale"));
  }
  function prog(v, sv) {
    $("progBar").style.width = (v * 100).toFixed(1) + "%", $("stageBar").style.width = ((sv ?? (v >= 1 ? 1 : 0)) * 100).toFixed(1) + "%";
  }
  $("go").onclick = async () => {
    if (!img) {
      setStatus("Load an image on the Image tab first."), setTab("orig");
      return;
    }
    let W = S.out.width, H = H_mm(), mw = Math.max(8, Math.round(W / S.mix.res)), mh = Math.max(8, Math.round(H / S.mix.res)), cap = 900 / Math.max(mw, mh);
    cap < 1 && (mw = Math.round(mw * cap), mh = Math.round(mh * cap));
    let c = document.createElement("canvas");
    c.width = mw, c.height = mh;
    let cx = c.getContext("2d");
    cx.imageSmoothingQuality = "high", cx.fillStyle = S.sub, cx.fillRect(0, 0, mw, mh), cx.drawImage(img, 0, 0, mw, mh);
    let rgba = adjust(cx.getImageData(0, 0, mw, mh).data, mw, mh, S.adj, W), pens = clone(S.pens), id = ++runId, t0 = performance.now(), msg = { type: "run", id, rgba, mw, mh, pens, sub: S.sub, mix: { ...S.mix }, style: clone(S.style), guides: clone(S.guides), net: clone(S.net), netOpt: { ...S.netOpt }, ...recipeMsg(), W, H };
    setStatus("Solving pen coverages\u2026"), prog(0);
    let finish = (r) => {
      id === runId && (result = {
        W,
        H,
        mw,
        mh,
        maps: r.maps,
        ideal: r.ideal,
        field: r.field || null,
        regionRecipe: r.regionRecipe || null,
        recipeIds: msg.recipeIds,
        orig: rgba,
        sub: S.sub,
        stale: !1,
        layers: pens.map((p, i) => {
          let f = r.layers[i], segs = [];
          for (let k = 0; k < f.length; k += 4) segs.push([f[k], f[k + 1], f[k + 2], f[k + 3]]);
          return { ...p, segs };
        })
      }, $("go").classList.remove("stale"), prog(1), showResults(), setStatus(`Done in ${((performance.now() - t0) / 1e3).toFixed(1)} s \xB7 ${r.unique} distinct colours solved \xB7 ${W.toFixed(0)} \xD7 ${H.toFixed(0)} mm.`), S.tab === "orig" ? setTab("plot") : draw(), scoreLater());
    }, inline = async () => {
      try {
        finish(await runPipeline(msg, async (v, l, s) => {
          prog(v, s), setStatus(l + "\u2026"), await new Promise((r) => setTimeout(r, 0));
        }));
      } catch (err) {
        setStatus("Failed: " + err.message);
      }
    };
    try {
      worker && worker.terminate();
      let src = typeof __WORKER_SRC__ < "u" ? __WORKER_SRC__ : null;
      if (!src) throw new Error("no worker source");
      worker = new Worker(URL.createObjectURL(new Blob([src], { type: "text/javascript" })));
      let alive = !1;
      worker.onmessage = (e) => {
        alive = !0;
        let m = e.data;
        m.id === runId && (m.type === "progress" ? (prog(m.v, m.s), setStatus(m.label + "\u2026")) : m.type === "done" ? finish(m) : m.type === "error" && setStatus("Failed: " + m.message));
      }, worker.onerror = (e) => {
        alive ? setStatus("Failed: " + (e.message || "worker error")) : (e.preventDefault && e.preventDefault(), worker.terminate(), worker = null, inline());
      }, worker.postMessage(msg);
    } catch {
      inline();
    }
  };
  // Visual match (an S-CIELAB-style estimate, Zhang & Wandell 1997): plot and picture blurred as the eye blurs them from the viewing
  // distance (lightness stays sharper than colour), then the mean Oklab difference ×100. Lower = more alike. A guide, not a verdict.
  var LIN = Float32Array.from({ length: 256 }, (_, v) => { let c = v / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
  function boxBlur(A, w, h, sig) {
    if (sig < 0.5) return A;
    let r = Math.max(1, Math.round(Math.sqrt(4 * sig * sig + 1) / 2)), T = new Float32Array(A.length), n = 2 * r + 1;
    for (let pass = 0; pass < 3; pass++) {
      for (let y = 0; y < h; y++) { let o = y * w, acc = 0; for (let x = -r; x <= r; x++) acc += A[o + Math.min(w - 1, Math.max(0, x))]; for (let x = 0; x < w; x++) { T[o + x] = acc / n; acc += A[o + Math.min(w - 1, x + r + 1)] - A[o + Math.max(0, x - r)]; } }
      for (let x = 0; x < w; x++) { let acc = 0; for (let y = -r; y <= r; y++) acc += T[Math.min(h - 1, Math.max(0, y)) * w + x]; for (let y = 0; y < h; y++) { A[y * w + x] = acc / n; acc += T[Math.min(h - 1, y + r + 1) * w + x] - T[Math.max(0, y - r) * w + x]; } }
    }
    return A;
  }
  function visualScore(res, cm) {
    if (!res || !res.orig) return null;
    let ppm = Math.min(4, 900 / Math.max(res.W, res.H)), w = Math.max(8, Math.round(res.W * ppm)), h = Math.max(8, Math.round(res.H * ppm));
    let c = document.createElement("canvas"), o = document.createElement("canvas"), t = document.createElement("canvas");
    c.width = o.width = w, c.height = o.height = h, t.width = res.mw, t.height = res.mh;
    let x = c.getContext("2d", { willReadFrequently: !0 });
    x.fillStyle = res.sub, x.fillRect(0, 0, w, h), x.lineCap = "round";
    res.layers.forEach((l, i) => {
      if (!kept(l)) return;
      let path = new Path2D();
      for (let [a, b, cc, d] of planned(i)) path.moveTo(a * ppm, b * ppm), path.lineTo(cc * ppm, d * ppm);
      x.lineWidth = Math.max(0.5, l.width * ppm), x.strokeStyle = l.hex, x.globalCompositeOperation = "multiply", x.globalAlpha = 1, x.stroke(path), x.globalCompositeOperation = "source-over", x.globalAlpha = l.opacity, x.stroke(path);
    }), x.globalAlpha = 1, x.globalCompositeOperation = "source-over";
    t.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(res.orig), res.mw, res.mh), 0, 0);
    let ox = o.getContext("2d", { willReadFrequently: !0 });
    ox.imageSmoothingQuality = "high", ox.drawImage(t, 0, 0, w, h);
    let mm = Math.max(10, +cm || 60) * 10, sL = mm * 0.00105 * ppm, sC = mm * 0.007 * ppm, lab = [0, 0, 0];
    let chans = (d) => { let N = w * h, L = new Float32Array(N), A = new Float32Array(N), B = new Float32Array(N); for (let i = 0; i < N; i++) core_default.oklab(LIN[d[i * 4]], LIN[d[i * 4 + 1]], LIN[d[i * 4 + 2]], lab), L[i] = lab[0], A[i] = lab[1], B[i] = lab[2]; return [boxBlur(L, w, h, sL), boxBlur(A, w, h, sC), boxBlur(B, w, h, sC)]; };
    let P = chans(x.getImageData(0, 0, w, h).data), Q = chans(ox.getImageData(0, 0, w, h).data), sum = 0;
    for (let i = 0; i < w * h; i++) sum += Math.hypot(P[0][i] - Q[0][i], P[1][i] - Q[1][i], P[2][i] - Q[2][i]);
    return sum / (w * h) * 100;
  }
  var scoreLater = () => setTimeout(() => {
    if (!result) return;
    let r = result, v = visualScore(r, S.mix.view);
    r === result && v != null && (r.score = v, $("status").textContent = $("status").textContent.replace(/ \u00b7 Looks like the picture.*$/, "") + ` \u00b7 Looks like the picture: \u0394E ${v.toFixed(1)} from ${S.mix.view} cm (lower = closer)`);
  }, 30);
  var dwell = () => ((S.g.down + `
` + S.g.up).match(/G4\s*P\s*([\d.]+)/gi) || []).reduce((s, x) => s + parseFloat(x.replace(/G4\s*P\s*/i, "")), 0), fmtT = (s) => s < 3600 ? Math.round(s / 60) + " min" : (s / 3600).toFixed(1) + " h";
  function showResults() {
    $("noResult").hidden = !!result, $("resBody").hidden = !result, result && renderStats();
  }
  function renderStats() {
    let ink = result.layers.map((l) => l.segs.reduce((t, [a, b, c, d]) => t + Math.hypot(c - a, d - b), 0)), all = ink.reduce((a, b) => a + b, 0) || 1, tot = { n: 0, draw: 0, secs: 0 }, sparse = 0;
    let rows = result.layers.map((l, i) => {
      let share = ink[i] / all * 100, zero = !hasLines(l), sp = !zero && share < S.cull, on = kept(l);
      sp && sparse++;
      let s2 = core_default.stats(planned(i), S.g.feed, S.g.travel, dwell());
      on && (tot.lifts = (tot.lifts || 0) + s2.lifts, tot.tL = (tot.tL || 0) + s2.tLift, tot.tM = (tot.tM || 0) + s2.tMove, tot.tD = (tot.tD || 0) + s2.tDraw, tot.joins = (tot.joins || 0) + planCache.info[i].joins);
      on && (tot.n += s2.n, tot.draw += s2.draw, tot.secs += s2.secs);
      let tag = zero ? `<span class="cull zero" title="This pen got no lines (registration marks not counted), so it is always left out.">no lines</span>` : sp ? `<span class="cull" title="Less than ${S.cull}% of all ink. Skipping it saves a pen change; the colours it adds will be slightly off.">sparse · ${share < 0.1 ? "<0.1" : share.toFixed(1)}%</span>` : "";
      return `<tr class="${on ? "" : "off"}"><td><input type="checkbox" data-plot="${i}" ${on ? "checked" : ""} ${zero ? "disabled" : ""} aria-label="Plot ${esc(l.name)}" style="min-height:auto"></td><td><span class="sw" style="background:${esc(l.hex)}"></span>${esc(l.name)}${tag}</td><td class="n">${s2.lifts}</td><td class="n">${(s2.draw / 1e3).toFixed(1)}</td><td class="n" title="drawing ${fmtT(s2.tDraw)} · travel ${fmtT(s2.tMove)} · lifts ${fmtT(s2.tLift)}">${on ? fmtT(s2.secs) : "—"}</td><td class="n"><input type="number" data-refill="${i}" min="0" step="1" value="${S.pens[i] && S.pens[i].refill || ""}" placeholder="—" aria-label="Metres per refill for ${esc(l.name)}" style="width:64px;min-height:auto;padding:4px"${S.pens[i] && S.pens[i].refill && s2.draw > S.pens[i].refill * 1e3 ? ` title="${Math.ceil(s2.draw / (S.pens[i].refill * 1e3)) - 1} refill pause(s) in this pen's G-code"` : ""}></td></tr>`;
    });
    let nk = keptIdx().length;
    rows.push(`<tr><td></td><td><strong>Total, ${nk} of ${result.layers.length} pens</strong></td><td class="n">${tot.lifts || 0}</td><td class="n">${(tot.draw / 1e3).toFixed(1)}</td><td class="n"><strong>${fmtT(tot.secs)}</strong></td><td></td></tr>`), $("statBody").innerHTML = rows.join(""), resSync(), dropNote();
    $("copySel").innerHTML = keptIdx().map((i) => `<option value="${i}">${i + 1}. ${esc(result.layers[i].name)}</option>`).join("");
    $("cullPct").value = S.cull;
    $("pNote").textContent = tot.secs ? `Time split for ticked pens: drawing ${fmtT(tot.tD || 0)}, travel ${fmtT(tot.tM || 0)}, pen lifts ${fmtT(tot.tL || 0)} (${tot.lifts || 0} lifts × ${dwell().toFixed(2)} s from the G4 pauses in your pen up/down codes).${S.opt.on ? ` ${tot.joins || 0} pen-down connectors added.` : ""}` : "";
    let zeros = result.layers.filter((l) => !hasLines(l)).length;
    $("cullNote").textContent = (sparse ? `${sparse} pen${sparse > 1 ? "s use" : " uses"} less than ${S.cull}% of the ink: marked "sparse". Untick to skip ${sparse > 1 ? "them" : "it"}; it's your call. ` : `No pen is under ${S.cull}% of the ink. `) + (zeros ? `${zeros} pen${zeros > 1 ? "s have" : " has"} no lines and ${zeros > 1 ? "are" : "is"} left out automatically.` : "");
  }
  $("statBody").addEventListener("change", (e) => {
    let ri = e.target.dataset.refill;
    if (ri != null) { let v = Math.max(0, +e.target.value || 0), p = S.pens[+ri]; p && (v ? p.refill = v : delete p.refill, persist(), renderStats()); return; }
    let i = e.target.dataset.plot;
    if (i == null || !result) return;
    let l = result.layers[+i];
    e.target.checked ? delete S.skip[penKey(l)] : S.skip[penKey(l)] = !0, persist(), renderStats(), invalidPaths(), draw();
  });
  function syncOpt() {
    $("p_on").checked = !!S.opt.on, $("p_order").value = String(+S.opt.order || 0);
    for (let k of ["merge", "join", "ink", "minStroke", "maxSeg"]) $("p_" + k).value = S.opt[k] || 0;
    $("pOpts").style.opacity = S.opt.on ? 1 : 0.5;
  }
  syncOpt();
  function dropNote() {
    if (!result || !(+S.opt.minStroke > 0 || +S.opt.maxSeg > 0)) return $("dropNote").textContent = "";
    let s2 = 0, l2 = 0, ink = 0, all = 0;
    for (let i of keptIdx()) { planned(i); let f = planCache.info[i] || {}; s2 += f.dropS || 0, l2 += f.dropL || 0, ink += f.dropInk || 0; for (let q of result.layers[i].segs) all += Math.hypot(q[2] - q[0], q[3] - q[1]); }
    $("dropNote").textContent = `Removed ${s2} short stroke${s2 === 1 ? "" : "s"} and ${l2} long line${l2 === 1 ? "" : "s"}: ${(ink / 1e3).toFixed(1)} m, ${(ink / Math.max(1, all) * 100).toFixed(1)}% of the ink in ticked pens.`;
  }
  $("osec").addEventListener("input", (e) => {
    let id = e.target.id;
    if (!id.startsWith("p_")) return;
    let k = id.slice(2);
    k === "on" ? S.opt.on = e.target.checked ? 1 : 0 : S.opt[k] = Math.max(0, +e.target.value || 0), $("pOpts").style.opacity = S.opt.on ? 1 : 0.5, persist(), result && (invalidPaths(), renderStats(), draw(), dropNote());
  });
  $("cullPct").addEventListener("input", (e) => {
    S.cull = Math.max(0, Math.min(50, +e.target.value || 0)), persist(), result && renderStats();
  });
  $("cullApply").onclick = () => {
    if (!result) return;
    let ink = result.layers.map((l) => l.segs.reduce((t, [a, b, c, d]) => t + Math.hypot(c - a, d - b), 0)), all = ink.reduce((a, b) => a + b, 0) || 1, n = 0;
    result.layers.forEach((l, i) => { hasLines(l) && ink[i] / all * 100 < S.cull && (S.skip[penKey(l)] = !0, n++); });
    persist(), renderStats(), invalidPaths(), draw(), setStatus(n ? `Skipping ${n} sparse pen${n > 1 ? "s" : ""}. Tick them again to bring them back.` : "No sparse pens to skip.");
  };
  $("cullAll").onclick = () => {
    if (!result) return;
    result.layers.forEach((l) => delete S.skip[penKey(l)]), persist(), renderStats(), invalidPaths(), draw(), setStatus("All pens with lines will be plotted.");
  };
  // Plot progress: one timeline over all ticked pens in plotting order (same time model as the table).
  var TL = null, RES = { t: 0 };
  function timeline() {
    let key = [result, JSON.stringify(S.opt), S.g.feed, S.g.travel, dwell(), keptIdx().join()].join("|");
    if (TL && TL.key === key && TL.res === result) return TL;
    let pens = [], t = 0, feed = S.g.feed / 60, trav = S.g.travel / 60, dw = dwell();
    for (let i of keptIdx()) {
      let segs = planned(i), cum = new Float64Array(segs.length + 1), cx = 0, cy = 0, first = !0, t0 = t;
      segs.forEach(([a, b, c, d], k) => {
        let g = Math.hypot(a - cx, b - cy);
        (first || g >= 0.05) && (t += dw + g / trav), first = !1, t += Math.hypot(c - a, d - b) / feed, cx = c, cy = d, cum[k + 1] = t;
      });
      cum[0] = t0, pens.push({ i, segs, cum, t0, t1: t });
    }
    return TL = { key, res: result, pens, total: t };
  }
  // where the slider is: pen entry and number of segments already drawn
  function resAt() {
    let T = timeline(), t = RES.t * T.total;
    for (let p of T.pens) if (t < p.t1 || p === T.pens[T.pens.length - 1]) {
      let lo = 0, hi = p.segs.length;
      for (; lo < hi;) { let m = lo + hi + 1 >> 1; p.cum[m] <= t ? lo = m : hi = m - 1; }
      return { p, k: Math.min(lo, p.segs.length), t };
    }
    return null;
  }
  function resSync() {
    if (!result) return;
    let T = timeline(), r = resAt();
    $("resT").value = Math.round(RES.t * 1e3);
    if (!r) return $("resInfo").textContent = "Nothing to plot.";
    let l = result.layers[r.p.i], drawn = 0;
    for (let k = 0; k < r.k; k++) { let [a, b, c, d] = r.p.segs[k]; drawn += Math.hypot(c - a, d - b); }
    let pn = T.pens.indexOf(r.p) + 1;
    $("resInfo").textContent = RES.t <= 0 ? `Start of the plot. Total ${fmtT(T.total)} for ${T.pens.length} pen${T.pens.length > 1 ? "s" : ""}.` : `${fmtT(r.t)} of ${fmtT(T.total)} \u00b7 pen ${pn} of ${T.pens.length}: ${l.name}, ${Math.round(r.k / Math.max(1, r.p.segs.length) * 100)}% done (${(drawn / 1e3).toFixed(1)} m drawn, ${fmtT(r.p.t1 - r.t)} left on this pen)`;
    $("resDl").disabled = RES.t <= 0;
  }
  $("resT").addEventListener("input", (e) => { RES.t = +e.target.value / 1e3, result && (resSync(), redraw()); });
  $("resBack").onclick = () => {
    if (!result) return;
    let r = resAt();
    if (!r || !r.k) return;
    let k = r.k;
    for (; k > 0; k--) { let a = r.p.segs[k], b = r.p.segs[k - 1]; if (!a || Math.hypot(a[0] - b[2], a[1] - b[3]) >= 0.05) break; }
    RES.t = r.p.cum[k] / timeline().total, resSync(), redraw();
  };
  $("resDl").onclick = () => {
    if (!result) return;
    let r = resAt();
    if (!r) return;
    let l = result.layers[r.p.i], rest = r.p.segs.slice(r.k);
    if (!rest.length) return setStatus(`${l.name} is already finished at this point; move the slider into the next pen.`);
    save2(`${imgName}-${slug(l.name)}-resume.gcode`, core_default.gcode(rest, gopts(`${imgName} \u2014 ${l.name}, resumed at ${Math.round(r.k / r.p.segs.length * 100)}% (${rest.length} of ${r.p.segs.length} segments left)`, result.H, r.p.i)));
  };
  var ro = new ResizeObserver(() => draw());
  ro.observe($("stage"));
  // Preview zoom: Z.z = scale, Z.tx/ty = offset in canvas pixels. Reset when the view or result changes.
  var Z = { z: 1, tx: 0, ty: 0, key: "" }, pathCache = null, rafId = 0;
  function invalidPaths() { pathCache = null; }
  var redraw = () => { rafId || (rafId = requestAnimationFrame(() => { rafId = 0, draw(); })); };
  function clampZ() {
    let cv = $("cv");
    Z.z = Math.max(1, Math.min(20, Z.z)), Z.tx = Math.min(0, Math.max(cv.width * (1 - Z.z), Z.tx)), Z.ty = Math.min(0, Math.max(cv.height * (1 - Z.z), Z.ty));
  }
  function zoomAt(f, mx, my) {
    let z0 = Z.z;
    Z.z = Math.max(1, Math.min(20, Z.z * f)), Z.tx = mx - (mx - Z.tx) * Z.z / z0, Z.ty = my - (my - Z.ty) * Z.z / z0, clampZ(), redraw();
  }
  {
    let cv = $("cv"), pts = new Map(), pinch = 0, dpr = () => window.devicePixelRatio || 1, at = (e) => { let r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
    cv.addEventListener("wheel", (e) => { e.preventDefault(); let [mx, my] = at(e); zoomAt(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015)), mx, my); }, { passive: !1 });
    cv.addEventListener("pointerdown", (e) => { cv.setPointerCapture(e.pointerId), pts.set(e.pointerId, at(e)), cv.classList.add("drag"); if (pts.size === 2) { let [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
    cv.addEventListener("pointermove", (e) => {
      if (!pts.has(e.pointerId)) return;
      let p0 = pts.get(e.pointerId), p1 = at(e);
      if (pts.size === 1) Z.tx += p1[0] - p0[0], Z.ty += p1[1] - p0[1], clampZ(), redraw();
      pts.set(e.pointerId, p1);
      if (pts.size === 2) { let [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); pinch && zoomAt(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2), pinch = d; }
    });
    let up = (e) => { pts.delete(e.pointerId), pts.size < 2 && (pinch = 0), pts.size || cv.classList.remove("drag"); };
    cv.addEventListener("pointerup", up), cv.addEventListener("pointercancel", up);
    cv.addEventListener("dblclick", () => { GE.on || (Z.z = 1, Z.tx = Z.ty = 0, redraw()); });
    $("zIn").onclick = () => zoomAt(1.6, cv.width / 2, cv.height / 2), $("zOut").onclick = () => zoomAt(1 / 1.6, cv.width / 2, cv.height / 2), $("zFit").onclick = () => { Z.z = 1, Z.tx = Z.ty = 0, redraw(); };
  }
  // ---------- Guide editor ----------
  // Guides are stored normalised to the image (u, v in 0..1). GV maps them to unzoomed canvas pixels for the current view.
  var GV = null, GE = { on: !1, sel: -1, stroke: null, drag: null, undo: [], type: 0 };
  var gToC = (u, v) => [GV.x0 + u * GV.sx, GV.y0 + v * GV.sy], gScreen = (u, v) => { let [X, Y] = gToC(u, v); return [X * Z.z + Z.tx, Y * Z.z + Z.ty]; };
  var gFromScreen = (px, py) => [((px - Z.tx) / Z.z - GV.x0) / GV.sx, ((py - Z.ty) / Z.z - GV.y0) / GV.sy];
  function gSnap() { GE.undo.push(JSON.stringify(S.guides)), GE.undo.length > 60 && GE.undo.shift(); }
  function gChanged() { persist(), invalidate(), renderGuideBar(), redraw(); }
  function renderGuideBar() {
    if (typeof GE == "undefined" || !GE || !$("gDraw")) return;
    let n = S.guides.length;
    $("gDraw").setAttribute("aria-pressed", GE.on ? "true" : "false"), $("gDraw").textContent = GE.on ? "Done drawing" : "Draw guides";
    $("gUndo").disabled = !GE.undo.length, $("gDel").disabled = GE.sel < 0, $("gClear").disabled = !n;
    let C = Compose.resolve(S.style), used = (C.dir.id === "patches" || C.dir.id === "flow") && +S.style.params[C.dir.id].guide > 0;
    $("gType").textContent = GE.type ? "New: crossing" : "New: following", $("gType").className = GE.type ? "gt-x" : "gt-f";
    $("gInfo").textContent = `${n} guide${n === 1 ? "" : "s"}` + (n && !used ? " \u00b7 not used: set Direction to Edge patches or Edge flow" : "") + (n && used && result && result.stale ? " \u00b7 press Generate" : "") + (GE.on && GE.sel >= 0 ? " \u00b7 double-click the curve to add a point, a square point to remove it" : "");
    $("cv").classList.toggle("gdraw", GE.on);
  }
  function gHit(px, py) {
    let dpr = window.devicePixelRatio || 1, r = 11 * dpr;
    if (GE.sel >= 0 && S.guides[GE.sel]) {
      let P = S.guides[GE.sel].p;
      for (let i = 0; i < P.length; i++) { let [x, y] = gScreen(...P[i]); if (Math.hypot(x - px, y - py) < r) return { g: GE.sel, i }; }
    }
    for (let g = S.guides.length - 1; g >= 0; g--) {
      let P = S.guides[g].p.map((q) => gScreen(...q));
      for (let q of Bez.flatten(P, 16)) if (Math.hypot(q[0] - px, q[1] - py) < 9 * dpr) return { g, i: -1 };
    }
    return null;
  }
  {
    let cv = $("cv"), at = (e) => { let r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; }, active = null;
    cv.addEventListener("pointerdown", (e) => {
      if (!GE.on || !GV || e.button !== 0 || active != null || !e.isPrimary) return;
      e.stopImmediatePropagation(), cv.setPointerCapture(e.pointerId), active = e.pointerId;
      let [px, py] = at(e), h = gHit(px, py);
      if (h && h.i >= 0) { GE.drag = { ...h, last: gFromScreen(px, py), moved: !1 }; return; }
      if (h) { GE.sel = h.g, GE.type = S.guides[h.g].t ? 1 : 0, GE.drag = null, GE.stroke = null, renderGuideBar(), redraw(); return; }
      GE.stroke = [[px, py]], GE.sel = -1, renderGuideBar();
    }, { capture: !0 });
    cv.addEventListener("pointermove", (e) => {
      if (e.pointerId !== active) return;
      e.stopImmediatePropagation();
      let [px, py] = at(e);
      if (GE.drag) {
        GE.drag.moved || (gSnap(), GE.drag.moved = !0);
        let q = gFromScreen(px, py), d = [q[0] - GE.drag.last[0], q[1] - GE.drag.last[1]], P = S.guides[GE.drag.g].p, i = GE.drag.i;
        for (let j of i % 3 === 0 ? [i - 1, i, i + 1] : [i]) P[j] && (P[j] = [P[j][0] + d[0], P[j][1] + d[1]]);
        GE.drag.last = q, redraw();
      } else if (GE.stroke) GE.stroke.push([px, py]), redraw();
    }, { capture: !0 });
    let end = (e) => {
      if (e.pointerId !== active) return;
      e.stopImmediatePropagation(), active = null;
      if (GE.drag) { let mv = GE.drag.moved; GE.drag = null, mv && gChanged(); return; }
      if (GE.stroke) {
        let dpr = window.devicePixelRatio || 1, pts = GE.stroke.map(([x, y]) => [(x - Z.tx) / Z.z, (y - Z.ty) / Z.z]), c = Bez.fit(pts, 2.5 * dpr / Z.z);
        GE.stroke = null;
        if (c && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) > 8 * dpr / Z.z) {
          gSnap(), S.guides.push({ p: c.map(([X, Y]) => [(X - GV.x0) / GV.sx, (Y - GV.y0) / GV.sy]), t: GE.type }), GE.sel = S.guides.length - 1, gChanged();
        } else redraw();
      }
    };
    // double-click in drawing mode: on a square anchor of the selected guide removes it, on its curve adds one
    cv.addEventListener("dblclick", (e) => {
      if (!GE.on || !GV || GE.sel < 0 || !S.guides[GE.sel]) return;
      let [px, py] = at(e), g = S.guides[GE.sel], h = gHit(px, py), dpr = window.devicePixelRatio || 1;
      if (h && h.g === GE.sel && h.i >= 0 && h.i % 3 === 0) {
        let r = Bez.removeAnchor(g.p, h.i);
        gSnap(), r ? (g.p = r) : (S.guides.splice(GE.sel, 1), GE.sel = -1), gChanged();
        setStatus(r ? "Point removed. Undo brings it back." : "That was the guide's last segment, so the guide was removed. Undo brings it back.");
        return;
      }
      let P = g.p.map((q) => gScreen(...q)), n = Bez.nearest(P, [px, py]);
      if (n.d > 10 * dpr) return;
      let t = Math.min(0.98, Math.max(0.02, n.t));
      gSnap(), g.p = Bez.split(g.p, n.seg, t), gChanged();
    });
    cv.addEventListener("pointerup", end, { capture: !0 }), cv.addEventListener("pointercancel", end, { capture: !0 });
    $("gDraw").onclick = () => { GE.on = !GE.on, GE.on ? typeof NE != "undefined" && (NE.on = !1, NE.sel = NE.selPt = -1, renderNetBar(), PAINT.on && setPaint(!1)) : GE.sel = -1, renderGuideBar(), redraw(); };
    $("gUndo").onclick = () => { let u = GE.undo.pop(); u && (S.guides = JSON.parse(u), GE.sel = -1, gChanged()); };
    let del = () => { GE.sel >= 0 && (gSnap(), S.guides.splice(GE.sel, 1), GE.sel = -1, gChanged()); };
    $("gDel").onclick = del;
    // guide type: following (pink, lines run along it) or crossing (purple, lines run across it); also flips the selected guide
    $("gType").onclick = () => {
      GE.type = GE.type ? 0 : 1;
      GE.sel >= 0 && S.guides[GE.sel] && (gSnap(), S.guides[GE.sel].t = GE.type, gChanged());
      renderGuideBar(), redraw();
    };
    $("gClear").onclick = () => { S.guides.length && (gSnap(), S.guides = [], GE.sel = -1, gChanged(), setStatus("All guides removed. Undo brings them back.")); };
    document.addEventListener("keydown", (e) => { if ((e.key === "Delete" || e.key === "Backspace") && GE.on && GE.sel >= 0 && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement && document.activeElement.tagName)) e.preventDefault(), del(); });
  }

  // ---------- Region net editor ----------
  // Lines (poly-Béziers) between junction points; a point can join any number of lines. Same coordinates as guides.
  var NE = { on: !1, sel: -1, selPt: -1, stroke: null, drag: null, undo: [], snake: null, seed: 1 };
  var netOn = () => S.tab === "plot" && stageOf().regions === "net";
  function nSnap() { NE.undo.push(JSON.stringify(S.net)), NE.undo.length > 60 && NE.undo.shift(); }
  function nChanged() { persist(), invalidate(), renderNetBar(), renderStyle(), redraw(); }
  function renderNetBar() {
    if (!$("nEdit") || typeof NE == "undefined" || !NE) return;
    let n = S.net.edges.length;
    $("nEdit").setAttribute("aria-pressed", NE.on ? "true" : "false"), $("nEdit").textContent = NE.on ? "Done editing" : "Edit regions";
    $("nUndo").disabled = !NE.undo.length || !!NE.snake, $("nDel").disabled = NE.sel < 0 && NE.selPt < 0 || !!NE.snake, $("nClear").disabled = !n || !!NE.snake;
    $("nSnap").setAttribute("aria-pressed", NE.snake ? "true" : "false"), $("nSnap").textContent = NE.snake ? "Stop" : "Snap to edges", $("nSnap").disabled = !n;
    $("nInfo").textContent = NE.snake ? `pulling lines onto edges \u00b7 step ${NE.snake.S.steps}` : `${n} line${n === 1 ? "" : "s"}` + (NE.on && NE.sel >= 0 ? " \u00b7 double-click: add point / remove point" : "") + (result && result.stale ? " \u00b7 press Generate" : "");
    $("cv").classList.toggle("gdraw", NE.on || GE.on);
  }
  // remove points no line uses, keep indices tidy
  function nCompact() {
    let used = new Map(), pts = [];
    for (let e of S.net.edges) for (let k of ["a", "b"]) used.has(e[k]) || (used.set(e[k], pts.length), pts.push(S.net.pts[e[k]])), e[k] = used.get(e[k]);
    S.net.pts = pts;
  }
  var nScr = (j) => gScreen(...S.net.pts[j]);
  function nHit(px, py) {
    let dpr = window.devicePixelRatio || 1, r = 10 * dpr;
    if (NE.sel >= 0 && S.net.edges[NE.sel]) {
      let P = S.net.edges[NE.sel].p;
      for (let i = 1; i < P.length - 1; i++) { let [x, y] = gScreen(...P[i]); if (Math.hypot(x - px, y - py) < r) return { e: NE.sel, i }; }
    }
    let bj = -1, bd = r;
    S.net.pts.forEach((q, j) => { let [x, y] = gScreen(...q), d = Math.hypot(x - px, y - py); d < bd && (bd = d, bj = j); });
    if (bj >= 0) return { j: bj };
    for (let e = S.net.edges.length - 1; e >= 0; e--) {
      let P = S.net.edges[e].p.map((q) => gScreen(...q));
      for (let q of Bez.flatten(P, 12)) if (Math.hypot(q[0] - px, q[1] - py) < 8 * dpr) return { e, i: -1 };
    }
    return null;
  }
  // a new line's end: an existing point if close, else a point inserted on a nearby line, else a new point
  function nEnd(sx, sy) {
    let dpr = window.devicePixelRatio || 1, bj = -1, bd = 12 * dpr;
    S.net.pts.forEach((q, j) => { let [x, y] = gScreen(...q), d = Math.hypot(x - sx, y - sy); d < bd && (bd = d, bj = j); });
    if (bj >= 0) return bj;
    for (let ei = 0; ei < S.net.edges.length; ei++) {
      let e = S.net.edges[ei], n = Bez.nearest(e.p.map((q) => gScreen(...q)), [sx, sy]);
      if (n.d > 10 * dpr || n.t < 0.02 && n.seg === 0 || n.t > 0.98 && n.seg === e.p.length - 4) continue;
      let p = Bez.split(e.p, n.seg, Math.min(0.98, Math.max(0.02, n.t))), k = n.seg + 3, j = S.net.pts.length;
      S.net.pts.push(p[k].slice()), S.net.edges.splice(ei, 1, { a: e.a, b: j, p: p.slice(0, k + 1) }, { a: j, b: e.b, p: p.slice(k) });
      return j;
    }
    // near the picture's edge: snap onto it, so lines drawn across the image close regions
    let q = gFromScreen(sx, sy), m = 12 * dpr / Z.z, mu = m / GV.sx, mv = m / GV.sy;
    q[0] < mu ? q[0] = 0 : q[0] > 1 - mu && (q[0] = 1), q[1] < mv ? q[1] = 0 : q[1] > 1 - mv && (q[1] = 1);
    return S.net.pts.push(q), S.net.pts.length - 1;
  }
  function nMovePt(j, d) {
    let q = S.net.pts[j];
    S.net.pts[j] = [q[0] + d[0], q[1] + d[1]];
    for (let e of S.net.edges) {
      let L = e.p.length - 1;
      e.a === j && (e.p[0] = S.net.pts[j].slice(), e.p[1] = [e.p[1][0] + d[0], e.p[1][1] + d[1]]);
      e.b === j && (e.p[L] = S.net.pts[j].slice(), e.p[L - 1] = [e.p[L - 1][0] + d[0], e.p[L - 1][1] + d[1]]);
    }
  }
  function nDelete() {
    if (NE.snake) return;
    if (NE.selPt >= 0) nSnap(), S.net.edges = S.net.edges.filter((e) => e.a !== NE.selPt && e.b !== NE.selPt);
    else if (NE.sel >= 0) nSnap(), S.net.edges.splice(NE.sel, 1);
    else return;
    NE.sel = NE.selPt = -1, nCompact(), nChanged();
  }
  function makeMosaic() {
    if (!img) return setStatus("Load an image first.");
    let W = S.out.width, H = W * img.naturalHeight / img.naturalWidth, o = S.netOpt;
    nSnap(), S.net = Net.mosaic(o.shape, Math.max(3, +o.size || 30), +o.jitter || 0, +o.bend || 0, W, H, NE.seed++), NE.sel = NE.selPt = -1, nChanged();
    setStatus(`Mosaic: ${S.net.edges.length} lines. Press Generate to hatch it, or Snap to edges to fit it to the image.`);
  }
  // Snap to edges: GVF field at 0.5 mm per pixel, cached per image and size; the snake runs a few steps per frame.
  var gvfCache = null;
  function startSnake() {
    if (!img || !S.net.edges.length) return;
    let W = S.out.width, w = Math.max(64, Math.min(900, Math.round(W / 0.5))), h = Math.max(64, Math.round(w * img.naturalHeight / img.naturalWidth)), key = img.src.length + "|" + w + "|" + h + "|" + JSON.stringify(S.adj);
    if (!gvfCache || gvfCache.key !== key) {
      setStatus("Finding image edges for snapping\u2026");
      let c = document.createElement("canvas");
      c.width = w, c.height = h;
      let cx = c.getContext("2d");
      cx.drawImage(img, 0, 0, w, h), gvfCache = { key, G: Net.gvf(cx.getImageData(0, 0, w, h).data, w, h) };
    }
    nSnap(), NE.snake = { S: Net.snakeStart(S.net, w, h, 3), G: gvfCache.G, raf: 0 }, NE.drag = NE.stroke = null;
    let loop = () => {
      if (!NE.snake) return;
      for (let k = 0; k < 3; k++) Net.snakeStep(NE.snake.S, NE.snake.G, +$("nStr").value || 0.5, 0.25);
      renderNetBar(), draw(), NE.snake.raf = requestAnimationFrame(loop);
    };
    setStatus("Snapping to edges. Press Stop when it looks right; Undo goes back."), renderNetBar(), loop();
  }
  function stopSnake() {
    if (!NE.snake) return;
    cancelAnimationFrame(NE.snake.raf);
    let sn = NE.snake;
    NE.snake = null, S.net = Net.snakeEnd(sn.S, S.net, 0.8), NE.sel = NE.selPt = -1, nChanged(), setStatus(`Snapped for ${sn.S.steps} steps. Press Generate to see the hatch.`);
  }
  {
    let cv = $("cv"), at = (e) => { let r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; }, active = null;
    cv.addEventListener("pointerdown", (e) => {
      if (!NE.on || !GV || NE.snake || e.button !== 0 || active != null || !e.isPrimary) return;
      e.stopImmediatePropagation(), cv.setPointerCapture(e.pointerId), active = e.pointerId;
      let [px, py] = at(e), h = nHit(px, py);
      if (h && h.j != null && e.shiftKey) { NE.stroke = [[px, py]], NE.sel = NE.selPt = -1, renderNetBar(); return; }
      if (h && h.j != null) { NE.selPt = h.j, NE.sel = -1, NE.drag = { j: h.j, last: gFromScreen(px, py), moved: !1 }, renderNetBar(), redraw(); return; }
      if (h && h.i >= 0) { NE.drag = { e: h.e, i: h.i, last: gFromScreen(px, py), moved: !1 }; return; }
      // on a line: a click selects it, a drag starts a new line from that spot
      if (h) { NE.pending = { e: h.e, at: [px, py] }, NE.stroke = null; return; }
      NE.stroke = [[px, py]], NE.sel = NE.selPt = -1, renderNetBar();
    }, { capture: !0 });
    cv.addEventListener("pointermove", (e) => {
      if (e.pointerId !== active) return;
      e.stopImmediatePropagation();
      let [px, py] = at(e);
      if (NE.pending) { let dpr = window.devicePixelRatio || 1; Math.hypot(px - NE.pending.at[0], py - NE.pending.at[1]) > 6 * dpr && (NE.stroke = [NE.pending.at, [px, py]], NE.pending = null, NE.sel = NE.selPt = -1, renderNetBar()); return; }
      if (NE.drag) {
        NE.drag.moved || (nSnap(), NE.drag.moved = !0);
        let q = gFromScreen(px, py), d = [q[0] - NE.drag.last[0], q[1] - NE.drag.last[1]];
        if (NE.drag.j != null) nMovePt(NE.drag.j, d);
        else { let P = S.net.edges[NE.drag.e].p, i = NE.drag.i; for (let j of i % 3 === 0 ? [i - 1, i, i + 1] : [i]) P[j] && (P[j] = [P[j][0] + d[0], P[j][1] + d[1]]); }
        NE.drag.last = q, redraw();
      } else if (NE.stroke) NE.stroke.push([px, py]), redraw();
    }, { capture: !0 });
    let end = (e) => {
      if (e.pointerId !== active) return;
      e.stopImmediatePropagation(), active = null;
      if (NE.pending) { NE.sel = NE.pending.e, NE.selPt = -1, NE.pending = null, renderNetBar(), redraw(); return; }
      if (NE.drag) { let mv = NE.drag.moved; NE.drag = null, mv && nChanged(); return; }
      if (NE.stroke) {
        let dpr = window.devicePixelRatio || 1, st = NE.stroke, pts = st.map(([x, y]) => [(x - Z.tx) / Z.z, (y - Z.ty) / Z.z]), c = Bez.fit(pts, 2.5 * dpr / Z.z);
        NE.stroke = null;
        if (c && Math.hypot(st[0][0] - st[st.length - 1][0], st[0][1] - st[st.length - 1][1]) > 8 * dpr) {
          nSnap();
          let a = nEnd(...st[0]), b = nEnd(...st[st.length - 1]), p = c.map(([X, Y]) => [(X - GV.x0) / GV.sx, (Y - GV.y0) / GV.sy]);
          p[0] = S.net.pts[a].slice(), p[p.length - 1] = S.net.pts[b].slice(), S.net.edges.push({ a, b, p }), NE.sel = S.net.edges.length - 1, nChanged();
        } else redraw();
      }
    };
    cv.addEventListener("pointerup", end, { capture: !0 }), cv.addEventListener("pointercancel", end, { capture: !0 });
    cv.addEventListener("dblclick", (e) => {
      if (!NE.on || !GV || NE.snake) return;
      let [px, py] = at(e), h = nHit(px, py), dpr = window.devicePixelRatio || 1;
      if (h && h.j != null) {
        // a point where exactly two lines meet: join them into one line
        let inc = S.net.edges.map((ed, k) => ed.a === h.j || ed.b === h.j ? k : -1).filter((k) => k >= 0);
        if (inc.length !== 2) return setStatus(`${inc.length} lines meet at this point. Select it and press Delete to remove it with its lines.`);
        let [e1, e2] = inc.map((k) => S.net.edges[k]);
        if (e1.a === e1.b || e2.a === e2.b) return;
        let A = e1.b === h.j ? e1 : { a: e1.b, b: e1.a, p: e1.p.slice().reverse() }, B = e2.a === h.j ? e2 : { a: e2.b, b: e2.a, p: e2.p.slice().reverse() };
        nSnap(), S.net.edges = S.net.edges.filter((_, k) => !inc.includes(k)).concat([{ a: A.a, b: B.b, p: A.p.concat(B.p.slice(1)) }]), NE.sel = S.net.edges.length - 1, NE.selPt = -1, nCompact(), nChanged();
        return;
      }
      if (NE.sel < 0 || !S.net.edges[NE.sel]) return;
      let ed = S.net.edges[NE.sel];
      if (h && h.e === NE.sel && h.i > 0 && h.i % 3 === 0) { let r = Bez.removeAnchor(ed.p, h.i); r && (nSnap(), ed.p = r, nChanged()); return; }
      let n = Bez.nearest(ed.p.map((q) => gScreen(...q)), [px, py]);
      if (n.d > 10 * dpr) return;
      nSnap(), ed.p = Bez.split(ed.p, n.seg, Math.min(0.98, Math.max(0.02, n.t))), nChanged();
    });
    $("nEdit").onclick = () => { NE.on = !NE.on, NE.on ? (GE.on = !1, GE.sel = -1, renderGuideBar(), PAINT.on && setPaint(!1)) : (NE.sel = NE.selPt = -1), renderNetBar(), redraw(); };
    $("nUndo").onclick = () => { let u = NE.undo.pop(); u && (S.net = JSON.parse(u), NE.sel = NE.selPt = -1, nChanged()); };
    $("nDel").onclick = nDelete;
    $("nClear").onclick = () => { S.net.edges.length && (nSnap(), S.net = { pts: [], edges: [] }, NE.sel = NE.selPt = -1, nChanged(), setStatus("All region lines removed. Undo brings them back.")); };
    $("nSnap").onclick = () => NE.snake ? stopSnake() : startSnake();
    document.addEventListener("keydown", (e) => { (e.key === "Delete" || e.key === "Backspace") && NE.on && (NE.sel >= 0 || NE.selPt >= 0) && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement && document.activeElement.tagName) && (e.preventDefault(), nDelete()); });
  }
  function drawNet(x) {
    if (!GV || !netOn()) return;
    let dpr = window.devicePixelRatio || 1, zz = Z.z, path = new Path2D();
    x.save(), x.setTransform(Z.z, 0, 0, Z.z, Z.tx, Z.ty), x.lineCap = x.lineJoin = "round";
    if (NE.snake) {
      let sn = NE.snake.S, toC = ([X, Y]) => gToC(X / sn.w, Y / sn.h);
      for (let c of sn.chains) { let L = [sn.J[c.a], ...c.q, sn.J[c.b]].map(toC); path.moveTo(...L[0]); for (let q of L) path.lineTo(...q); }
    } else for (let e of S.net.edges) {
      let P = e.p.map((q) => gToC(...q));
      path.moveTo(...P[0]);
      for (let i = 1; i + 2 < P.length; i += 3) path.bezierCurveTo(...P[i], ...P[i + 1], ...P[i + 2]);
    }
    x.lineWidth = 4.5 * dpr / zz, x.strokeStyle = "rgba(255,255,255,.8)", x.stroke(path), x.lineWidth = 2 * dpr / zz, x.strokeStyle = "#ff7a00", x.stroke(path);
    if (NE.on && !NE.snake) {
      S.net.pts.forEach((q, j) => { let [cx, cy] = gToC(...q), r = (j === NE.selPt ? 6 : 4) * dpr / zz; x.beginPath(), x.arc(cx, cy, r, 0, 7), x.fillStyle = j === NE.selPt ? "#ff7a00" : "#fff", x.fill(), x.lineWidth = 1.5 * dpr / zz, x.strokeStyle = "#9a4600", x.stroke(); });
      let ed = S.net.edges[NE.sel];
      if (ed) {
        let P = ed.p.map((q) => gToC(...q)), sp = new Path2D();
        sp.moveTo(...P[0]);
        for (let i = 1; i + 2 < P.length; i += 3) sp.bezierCurveTo(...P[i], ...P[i + 1], ...P[i + 2]);
        x.lineWidth = 3.5 * dpr / zz, x.strokeStyle = "#d4006e", x.stroke(sp), x.lineWidth = 1.2 * dpr / zz, x.strokeStyle = "#555";
        for (let i = 0; i + 3 < P.length; i += 3) x.beginPath(), x.moveTo(...P[i]), x.lineTo(...P[i + 1]), x.moveTo(...P[i + 3]), x.lineTo(...P[i + 2]), x.stroke();
        P.forEach((q, i) => { if (i === 0 || i === P.length - 1) return; let r = (i % 3 ? 4 : 5.5) * dpr / zz; x.beginPath(), i % 3 ? x.arc(q[0], q[1], r, 0, 7) : x.rect(q[0] - r, q[1] - r, 2 * r, 2 * r), x.fillStyle = i % 3 ? "#fff" : "#d4006e", x.fill(), x.lineWidth = 1.5 * dpr / zz, x.strokeStyle = "#333", x.stroke(); });
      }
    }
    if (NE.stroke && NE.stroke.length > 1) {
      x.setTransform(1, 0, 0, 1, 0, 0), x.beginPath(), x.moveTo(...NE.stroke[0]);
      for (let q of NE.stroke) x.lineTo(...q);
      x.lineWidth = 3 * dpr, x.strokeStyle = "#ff7a00", x.stroke();
    }
    x.restore();
  }
  function drawGuides(x, view) {
    let dpr = window.devicePixelRatio || 1, zz = Z.z;
    if (!GV || !(GE.on || S.tab === "mix" || view === "plot" && $("showField").checked && !$("fieldRow").hidden)) return;
    x.save(), x.setTransform(Z.z, 0, 0, Z.z, Z.tx, Z.ty), x.lineCap = x.lineJoin = "round";
    S.guides.forEach((g, gi) => {
      let P = g.p.map((q) => gToC(...q)), path = new Path2D();
      path.moveTo(...P[0]);
      for (let i = 1; i + 2 < P.length; i += 3) path.bezierCurveTo(...P[i], ...P[i + 1], ...P[i + 2]);
      let col = g.t ? (gi === GE.sel ? "#8b3dff" : "#6a2bd1") : (gi === GE.sel ? "#ff2e7e" : "#c21a63");
      if (g.t) {
        // crossing guide: short bars across the curve show the direction its lines will take
        let F2 = Bez.flatten(P, 12), every = Math.max(1, Math.round(F2.length / Math.max(4, F2.length / 4))), tk = new Path2D(), L2 = 7 * dpr / zz;
        for (let i = 0; i < F2.length; i += 3) { let [qx, qy, t] = F2[i], nx = -Math.sin(t), ny = Math.cos(t); tk.moveTo(qx - nx * L2, qy - ny * L2), tk.lineTo(qx + nx * L2, qy + ny * L2); }
        x.lineWidth = 5 * dpr / zz, x.strokeStyle = "rgba(255,255,255,.85)", x.stroke(tk), x.lineWidth = 2 * dpr / zz, x.strokeStyle = col, x.stroke(tk);
      }
      x.lineWidth = 6 * dpr / zz, x.strokeStyle = "rgba(255,255,255,.85)", x.stroke(path), x.lineWidth = 3 * dpr / zz, x.strokeStyle = col, x.stroke(path);
      let e = P[P.length - 1], f = P[P.length - 2], a = Math.atan2(e[1] - f[1], e[0] - f[0]), L = 10 * dpr / zz;
      x.beginPath(), x.moveTo(e[0] - Math.cos(a - 0.5) * L, e[1] - Math.sin(a - 0.5) * L), x.lineTo(...e), x.lineTo(e[0] - Math.cos(a + 0.5) * L, e[1] - Math.sin(a + 0.5) * L), x.stroke();
      if (GE.on && gi === GE.sel) {
        x.lineWidth = 1.2 * dpr / zz, x.strokeStyle = "#555";
        for (let i = 0; i + 3 < P.length; i += 3) x.beginPath(), x.moveTo(...P[i]), x.lineTo(...P[i + 1]), x.moveTo(...P[i + 3]), x.lineTo(...P[i + 2]), x.stroke();
        P.forEach((q, i) => { let r = (i % 3 ? 4.5 : 6) * dpr / zz; x.beginPath(), i % 3 ? x.arc(q[0], q[1], r, 0, 7) : x.rect(q[0] - r, q[1] - r, 2 * r, 2 * r), x.fillStyle = i % 3 ? "#fff" : col, x.fill(), x.lineWidth = 1.5 * dpr / zz, x.strokeStyle = col, x.stroke(); });
      }
    });
    if (GE.stroke && GE.stroke.length > 1) {
      x.setTransform(1, 0, 0, 1, 0, 0), x.beginPath(), x.moveTo(...GE.stroke[0]);
      for (let q of GE.stroke) x.lineTo(...q);
      x.lineWidth = 3 * dpr, x.strokeStyle = GE.type ? "#8b3dff" : "#ff2e7e", x.stroke();
    }
    x.restore();
  }
  function draw() {
    let cv = $("cv"), st = $("stage"), tab = S.tab;
    if (tab === "cal") return;
    let view = VIEW_FOR[tab];
    view === "mix" && $("layerSel").value !== "mix" && tab === "mix" && (view = "layer"), tab === "pens" && !result && (view = "orig"), $("viewTitle").textContent = TITLES[view], $("viewNote").textContent = result && result.stale && view !== "orig" ? "Settings changed \u2014 press Generate to update" : "";
    let show = (msg) => {
      cv.hidden = !0, $("zoomBar").hidden = !0, $("empty").hidden = !1, $("empty").textContent = msg;
    };
    $("guideBar").hidden = !img || !["mix", "plot"].includes(tab), GV = null, fieldRowSync();
    $("guideBar").hidden && GE && GE.on && (GE.on = !1, GE.sel = -1, renderGuideBar());
    typeof PAINT != "undefined" && PAINT.on && tab !== "plot" && setPaint(!1);
    let nb = !img || !netOn();
    $("netBar").hidden = nb, nb && NE.on && (NE.on = !1, NE.sel = NE.selPt = -1, renderNetBar()), nb && NE.snake && stopSnake();
    if (!img) return show("Load an image on the Image tab to start.");
    if (view !== "orig" && !result) return show("Press Generate to compute this view.");
    cv.hidden = !1, $("empty").hidden = !0;
    let zkey = view + "|" + (img && img.src ? img.src.length : 0) + "|" + (result ? result.W + "x" + result.H : "");
    zkey !== Z.key && (Z.key = zkey, Z.z = 1, Z.tx = Z.ty = 0);
    let dpr = window.devicePixelRatio || 1, maxW = st.clientWidth - 24, maxH = Math.min(window.innerHeight * 0.78, 1e3), fit = (ar2) => {
      let w = maxW, h = w / ar2;
      h > maxH && (h = maxH, w = h * ar2);
      let W2 = Math.round(w * dpr), H2 = Math.round(h * dpr);
      W2 !== cv.width || H2 !== cv.height ? (cv.style.width = w + "px", cv.style.height = h + "px", cv.width = W2, cv.height = H2, Z.z = 1, Z.tx = Z.ty = 0) : cv.getContext("2d").clearRect(0, 0, W2, H2);
      let c2 = cv.getContext("2d");
      return c2.setTransform(1, 0, 0, 1, 0, 0), $("zoomBar").hidden = !1, $("zPct").textContent = Math.round(Z.z * 100) + "%", c2;
    }, ar = img.naturalWidth / img.naturalHeight;
    if (view === "orig") {
      let x2 = fit(ar);
      x2.setTransform(Z.z, 0, 0, Z.z, Z.tx, Z.ty), x2.imageSmoothingQuality = "high", x2.drawImage(getOrigCanvas(), 0, 0, cv.width, cv.height);
      GV = { x0: 0, y0: 0, sx: cv.width, sy: cv.height }, drawGuides(x2, view), tab === "plot" && (drawTint(x2), drawNet(x2));
      return;
    }
    if (view === "mix" || view === "layer") {
      let x2 = fit(ar), t = document.createElement("canvas");
      t.width = result.mw, t.height = result.mh;
      let data;
      if (view === "mix") data = result.ideal;
      else {
        let m = result.maps[+$("layerSel").value] || result.maps[0];
        data = new Uint8ClampedArray(m.length * 4);
        for (let i = 0; i < m.length; i++) {
          let v = 255 - Math.round(m[i] * 255);
          data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v, data[i * 4 + 3] = 255;
        }
      }
      t.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(data), result.mw, result.mh), 0, 0), x2.setTransform(Z.z, 0, 0, Z.z, Z.tx, Z.ty), x2.imageSmoothingEnabled = view === "mix", x2.drawImage(t, 0, 0, cv.width, cv.height);
      GV = { x0: 0, y0: 0, sx: cv.width, sy: cv.height }, drawGuides(x2, view);
      return;
    }
    let ex = result.layers.map((l, i) => extras(i, result.W, result.H, result.layers)), bb = bounds(ex, result.W, result.H).map((v, j) => v + (j < 2 ? -3 : 3)), bw = bb[2] - bb[0], bh = bb[3] - bb[1], x = fit(bw / bh), k = cv.width / bw, ox = -bb[0], oy = -bb[1];
    x.fillStyle = result.sub, x.fillRect(0, 0, cv.width, cv.height), x.setTransform(Z.z, 0, 0, Z.z, Z.tx, Z.ty), x.lineCap = "round";
    let ck = [k, ox, oy, S.out.reg, S.out.regEvery, S.out.regSize, S.out.regGap, S.out.bar, S.out.barSize, markPen(), JSON.stringify(S.opt)].join();
    (!pathCache || pathCache.res !== result || pathCache.key !== ck) && (pathCache = { res: result, key: ck, paths: result.layers.map((l, i) => {
      let path = new Path2D();
      for (let [a, b, c, d] of planned(i)) path.moveTo((a + ox) * k, (b + oy) * k), path.lineTo((c + ox) * k, (d + oy) * k);
      return path;
    }), field: null });
    let prog = tab === "export" && RES.t > 0 ? resAt() : null, T = prog ? timeline() : null;
    let strokeP = (l, path, a) => { x.lineWidth = Math.max(0.6 / Z.z, l.width * k), x.strokeStyle = l.hex, x.globalCompositeOperation = "multiply", x.globalAlpha = a, x.stroke(path), x.globalCompositeOperation = "source-over", x.globalAlpha = l.opacity * a, x.stroke(path); };
    let order = prog ? T.pens.map((p) => p.i) : result.layers.map((l, i) => i);
    order.forEach((i) => {
      let l = result.layers[i];
      if (!kept(l)) return;
      let path = pathCache.paths[i];
      if (!prog) return strokeP(l, path, 1);
      let pe = T.pens.find((p) => p.i === i), before = pe.t1 <= prog.t && pe !== prog.p;
      if (before) return strokeP(l, path, 1);
      strokeP(l, path, 0.12);
      if (pe !== prog.p || !prog.k) return;
      let done = new Path2D();
      for (let q = 0; q < prog.k; q++) { let [a, b, c, d] = pe.segs[q]; done.moveTo((a + ox) * k, (b + oy) * k), done.lineTo((c + ox) * k, (d + oy) * k); }
      strokeP(l, done, 1);
      let s0 = pe.segs[Math.min(prog.k, pe.segs.length - 1)], px2 = ((prog.k < pe.segs.length ? s0[0] : s0[2]) + ox) * k, py2 = ((prog.k < pe.segs.length ? s0[1] : s0[3]) + oy) * k, dpr2 = window.devicePixelRatio || 1;
      x.globalAlpha = 1, x.globalCompositeOperation = "source-over", x.beginPath(), x.arc(px2, py2, 7 * dpr2 / Z.z, 0, 7), x.lineWidth = 3 * dpr2 / Z.z, x.strokeStyle = "#fff", x.stroke(), x.lineWidth = 1.6 * dpr2 / Z.z, x.strokeStyle = "#e0007a", x.stroke();
    }), x.globalAlpha = 1, x.globalCompositeOperation = "source-over";
    tab === "plot" && result.field && $("showField").checked && !$("fieldRow").hidden && drawField(x, result.field, result.W / result.field.w, ox, oy, k);
    GV = { x0: ox * k, y0: oy * k, sx: result.W * k, sy: result.H * k }, drawGuides(x, view), tab === "plot" && (drawTint(x), drawNet(x));
    x.setTransform(1, 0, 0, 1, 0, 0);
  }
  // Overlay: patch borders, and a short line per patch in the top pen's direction. Paths cached; strokes keep their screen width when zoomed.
  function drawField(x, F, mmPerPx, ox, oy, k) {
    let s2 = mmPerPx * k, bx = ox * k, by = oy * k, w = F.w, h = F.h, L = F.labels, dpr = window.devicePixelRatio || 1, zz = Z.z;
    if (F.kind === "flow") {
      if (!pathCache.field) {
        let ticks = new Path2D(), g = Math.max(4, Math.round(5 / mmPerPx)), r = g * s2 * 0.42;
        for (let y = g / 2; y < h; y += g) for (let xx = g / 2; xx < w; xx += g) {
          let i = (y | 0) * w + (xx | 0), a = Math.atan2(F.vy[i], F.vx[i]) / 2, cx = bx + xx * s2, cy = by + y * s2;
          ticks.moveTo(cx - Math.cos(a) * r, cy - Math.sin(a) * r), ticks.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        }
        pathCache.field = { ticks };
      }
      x.save(), x.fillStyle = "rgba(255,255,255,0.35)", x.fillRect(bx, by, w * s2, h * s2), x.lineCap = "round";
      x.lineWidth = 3.5 * dpr / zz, x.strokeStyle = "#fff", x.stroke(pathCache.field.ticks), x.lineWidth = 1.8 * dpr / zz, x.strokeStyle = "#0b8fa8", x.stroke(pathCache.field.ticks), x.restore();
      return;
    }
    if (!pathCache.field) {
      let edges = new Path2D(), ticks = new Path2D(), dots = [];
      for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
        let i = y * w + xx;
        xx < w - 1 && L[i] !== L[i + 1] && (edges.moveTo(bx + (xx + 1) * s2, by + y * s2), edges.lineTo(bx + (xx + 1) * s2, by + (y + 1) * s2));
        y < h - 1 && L[i] !== L[i + w] && (edges.moveTo(bx + xx * s2, by + (y + 1) * s2), edges.lineTo(bx + (xx + 1) * s2, by + (y + 1) * s2));
      }
      for (let g = 0; g < F.n; g++) {
        let r = Math.min(Math.sqrt(F.size[g]) * s2 * 0.45, 40 * dpr), a = F.angles[g] * Math.PI / 180, cx = bx + (F.cx[g] + 0.5) * s2, cy = by + (F.cy[g] + 0.5) * s2;
        if (r < 2 * dpr) continue;
        ticks.moveTo(cx - Math.cos(a) * r, cy - Math.sin(a) * r), ticks.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r), dots.push(cx, cy);
      }
      pathCache.field = { edges, ticks, dots };
    }
    let P = pathCache.field;
    x.save(), x.fillStyle = "rgba(255,255,255,0.35)", x.fillRect(bx, by, w * s2, h * s2);
    x.lineWidth = Math.max(1, s2 * 0.6) / zz, x.strokeStyle = "rgba(20,20,30,0.55)", x.stroke(P.edges);
    x.lineCap = "round", x.lineWidth = 4 * dpr / zz, x.strokeStyle = "#fff", x.stroke(P.ticks), x.lineWidth = 2 * dpr / zz, x.strokeStyle = "#0b8fa8", x.stroke(P.ticks), x.fillStyle = "#0b8fa8", x.beginPath();
    for (let j = 0, rr = 1.6 * dpr / zz; j < P.dots.length; j += 2) x.moveTo(P.dots[j] + rr, P.dots[j + 1]), x.arc(P.dots[j], P.dots[j + 1], rr, 0, 2 * Math.PI);
    x.fill(), x.restore();
  }
  async function save2(filename, data) {
    if (dl) {
      try {
        await dl.save({ filename, data }), setStatus("Saved " + filename + ".");
      } catch (e) {
        setStatus(e && e.code === "declined" ? "Download cancelled." : "Could not save: " + (e && (e.message || e.code) || "unknown error"));
      }
      return;
    }
    try {
      let blob = data instanceof Blob ? data : new Blob([data]), a = document.createElement("a");
      a.href = URL.createObjectURL(blob), a.download = filename, document.body.appendChild(a), a.click(), a.remove(), setTimeout(() => URL.revokeObjectURL(a.href), 4e3), setStatus("Download started: " + filename + ".");
    } catch {
      setStatus("Downloads are not available in this view.");
    }
  }
  var slug = (s) => String(s).replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").toLowerCase() || "pen", gopts = (title, H, pi) => ({ pauseEvery: pi != null && S.pens[pi] ? +S.pens[pi].refill || 0 : 0,  offX: S.out.offX, offY: S.out.offY, H, feed: S.g.feed, header: S.g.header, down: S.g.down, up: S.g.up, footer: S.g.footer, title }), withX = (l, i) => planned(i);
  function svgOut() {
    let K = keptIdx(), lists2 = K.map((i) => withX(result.layers[i], i)), bb = bounds(lists2, result.W, result.H), m = 1, sh = (segs) => segs.map(([a, b, c, d]) => [a - bb[0] + m, b - bb[1] + m, c - bb[0] + m, d - bb[1] + m]);
    return core_default.svg(K.map((i, j) => ({ ...result.layers[i], segs: sh(lists2[j]) })), bb[2] - bb[0] + 2 * m, bb[3] - bb[1] + 2 * m, result.sub);
  }
  var staleNote = () => {
    result && result.stale && setStatus("Note: exporting the last generated result; settings changed since.");
  };
  $("dlSvg").onclick = () => {
    result && (staleNote(), save2(imgName + ".svg", svgOut()));
  };
  $("dlZip").onclick = () => {
    if (!result) return;
    staleNote();
    let files = [{ name: imgName + ".svg", data: svgOut() }];
    let K = keptIdx();
    if (!K.length) return setStatus("Every pen is unticked or empty, so there is nothing to export.");
    K.forEach((i, j) => { let l = result.layers[i]; files.push({ name: `${String(j + 1).padStart(2, "0")}-${slug(l.name)}.gcode`, data: core_default.gcode(withX(l, i), gopts(`${imgName} \u2014 pen ${j + 1} of ${K.length}: ${l.name}`, result.H, i)) }); }), K.length < result.layers.length && setStatus(`Exporting ${K.length} of ${result.layers.length} pens; unticked or empty pens are left out.`), files.push({ name: "settings.json", data: JSON.stringify(S, null, 2) }), save2(imgName + "-plot.zip", new Blob([core_default.zip(files)]));
  };
  $("copyG").onclick = async () => {
    if (!result) return;
    let i = +$("copySel").value, l = result.layers[i];
    if (!l || !kept(l)) return setStatus("No ticked pen to copy.");
    try {
      await navigator.clipboard.writeText(core_default.gcode(withX(l, i), gopts(`${imgName} \u2014 pen ${i + 1}: ${l.name}`, result.H, i))), setStatus(`Copied G-code for ${l.name}.`);
    } catch {
      setStatus("Clipboard blocked here \u2014 use the zip download instead.");
    }
  };
  function askName(title, initial) {
    return new Promise((res) => {
      $("modalTitle").textContent = title, $("modalText").hidden = !0, $("modalInput").hidden = !1, $("modalOk").textContent = "Save", $("modalInput").value = initial || "", $("modal").hidden = !1, $("modalInput").focus(), $("modalInput").select();
      let done2 = (v) => {
        $("modal").hidden = !0, $("modalOk").onclick = $("modalCancel").onclick = $("modalInput").onkeydown = null, res(v);
      };
      $("modalOk").onclick = () => done2($("modalInput").value.trim() || null), $("modalCancel").onclick = () => done2(null), $("modalInput").onkeydown = (e) => {
        e.key === "Enter" && done2($("modalInput").value.trim() || null), e.key === "Escape" && done2(null);
      };
    });
  }
  function askConfirm(title, text, ok) {
    return new Promise((res) => {
      $("modalTitle").textContent = title, $("modalText").textContent = text, $("modalText").hidden = !1, $("modalInput").hidden = !0, $("modalOk").textContent = ok, $("modal").hidden = !1, $("modalOk").focus();
      let done2 = (v) => {
        $("modal").hidden = !0, $("modalText").hidden = !0, $("modalInput").hidden = !1, $("modalOk").textContent = "Save", $("modalOk").onclick = $("modalCancel").onclick = null, document.removeEventListener("keydown", key), res(v);
      }, key = (e) => {
        e.key === "Escape" && done2(!1);
      };
      document.addEventListener("keydown", key), $("modalOk").onclick = () => done2(!0), $("modalCancel").onclick = () => done2(!1);
    });
  }
  function confirmBtn(btn, action) {
    if (btn.dataset.arm) {
      delete btn.dataset.arm, btn.textContent = btn.dataset.label, action();
      return;
    }
    btn.dataset.label = btn.textContent, btn.dataset.arm = "1", btn.textContent = "Click again", setTimeout(() => {
      btn.dataset.arm && (delete btn.dataset.arm, btn.textContent = btn.dataset.label);
    }, 3e3);
  }
  var lists = { pensets: [], styles: [], projects: [] };
  async function refresh(kind) {
    try {
      lists[kind] = await list(kind);
    } catch (e) {
      lists[kind] = [], setStatus("Could not load saved " + kind + ": " + e.message);
    }
    if (kind === "pensets") {
      let k = $("penSetSel").value;
      $("penSetSel").innerHTML = '<option value="">\u2014 choose a pen set \u2014</option><optgroup label="Built-in">' + Object.keys(BUILTIN_PENSETS).map((n) => `<option value="b:${esc(n)}">${esc(n)}</option>`).join("") + "</optgroup>" + (lists.pensets.length ? '<optgroup label="Saved">' + lists.pensets.map((p) => `<option value="s:${esc(p.id)}">${esc(p.name)}</option>`).join("") + "</optgroup>" : ""), $("penSetSel").value = [...$("penSetSel").options].some((o) => o.value === k) ? k : "";
      if (!$("penSetSel").value && S.penSet) { let m = lists.pensets.find((p) => p.name === S.penSet); $("penSetSel").value = m ? "s:" + m.id : BUILTIN_PENSETS[S.penSet] ? "b:" + S.penSet : ""; }
      $("penSetWhere").textContent = `${lists.pensets.length} saved pen set${lists.pensets.length === 1 ? "" : "s"}, kept ${storeMode() === "cloud" ? "in your Claude account (any browser)" : "in this browser only"}.`;
    }
    if (kind === "styles") {
      let k = $("styleSetSel").value;
      $("styleSetSel").innerHTML = '<option value="">\u2014 choose a project preset \u2014</option><option value="b:default">Default settings</option>' + lists.styles.map((p) => `<option value="s:${esc(p.id)}">${esc(p.name)}</option>`).join(""), $("styleSetSel").value = [...$("styleSetSel").options].some((o) => o.value === k) ? k : "";
    }
    kind === "projects" && ($("projSel").innerHTML = '<option value="">Unsaved project</option>' + lists.projects.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join(""), $("projSel").value = projId && lists.projects.some((p) => p.id === projId) ? projId : "");
  }
  var selSaved = (sel) => {
    let v = $(sel).value;
    return v.startsWith("s:") ? v.slice(2) : null;
  };
  $("penSetSel").onchange = () => {
    let v = $("penSetSel").value;
    if (!v) return;
    let d = v.startsWith("b:") ? BUILTIN_PENSETS[v.slice(2)] : (lists.pensets.find((p) => p.id === v.slice(2)) || {}).data;
    let nm = v.startsWith("b:") ? v.slice(2) : (lists.pensets.find((p) => p.id === v.slice(2)) || {}).name || "";
    d && (S.sub = String(d.sub || "#ffffff"), S.pens = (d.pens || []).map(cleanPen), S.pens.length || (S.pens = clone(DEF.pens)), S.penSet = nm, $("sub").value = S.sub, renderPens(), persist(), invalidate(), draw(), setStatus(`Pen set "${nm}" loaded.`));
  };
  var penData = () => ({ sub: S.sub, pens: clone(S.pens) });
  // File-name piece from the current pen set's name ("" when the pens came from nowhere named)
  var penSetFile = () => String(S.penSet || "").replace(/[^\p{L}\p{N} ._-]/gu, "").trim().replace(/\s+/g, " ").slice(0, 60);
  // ---------- Pen files: pens + their calibration + substrate, shareable without image or other settings ----------
  var PEN_FORMAT = "chromahatch-pens", PEN_FORMAT_VERSION = 1, isPenFile = (d) => d && d.format === PEN_FORMAT;
  $("pensExport").onclick = () => {
    let data = { format: PEN_FORMAT, version: PEN_FORMAT_VERSION, app: "chromahatch", savedAt: new Date().toISOString(), name: S.penSet || "", sub: S.sub, pens: clone(S.pens), calRef: S.calRef }, n = penSetFile();
    save2(`${n ? n + " - " : ""}chromahatch-pens-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2));
  };
  async function importPens(d, fname) {
    if (!isPenFile(d)) return setStatus(`"${fname}" is not a Chromahatch pen file.`);
    if (+d.version > PEN_FORMAT_VERSION) return setStatus(`"${fname}" comes from a newer Chromahatch; reload the page to get the latest version, then try again.`);
    let pens = (Array.isArray(d.pens) ? d.pens : []).filter((q) => q && typeof q == "object").slice(0, 24).map(cleanPen);
    if (!pens.length) return setStatus(`"${fname}" contains no usable pens.`);
    let sub = /^#[0-9a-f]{6}$/i.test(d.sub || "") ? d.sub : S.sub;
    let nm = String(d.name || "").trim().slice(0, 80) || String(fname).replace(/\.json$/i, "").replace(/\s*-?\s*chromahatch-pens-\d{4}-\d{2}-\d{2}$/, "").slice(0, 80) || "Imported pens";
    if (lists.pensets.some((p) => p.name === nm)) { let k = 2; while (lists.pensets.some((p) => p.name === `${nm} (${k})`)) k++; nm = `${nm} (${k})`; }
    if (!await askConfirm("Import pens?", `Add the pen set "${nm}" from "${fname}" to your saved pen sets and switch to it: ${pens.length} pen${pens.length > 1 ? "s" : ""} (${pens.map((p) => p.name).join(", ")}) and the substrate colour. The pens you have now are replaced in the pen list; if they are a saved set, they stay saved. The image, filters, style and export settings stay.`, "Import")) return;
    S.pens = pens, S.sub = sub, S.penSet = nm, S.calRef = Number.isInteger(d.calRef) && d.calRef >= 0 && d.calRef < pens.length ? d.calRef : null;
    $("sub").value = S.sub, renderPens(), persist(), invalidate(), draw();
    try {
      let id = await save("pensets", null, nm, penData());
      await refresh("pensets"), $("penSetSel").value = "s:" + id, setStatus(`Imported ${pens.length} pens from "${fname}" as the pen set "${nm}"${storeMode() === "cloud" ? "" : " (saved in this browser)"}.`);
    } catch (e) {
      setStatus(`Imported ${pens.length} pens from "${fname}", but could not keep them as a saved set: ${e.message}`);
    }
  }
  $("pensImport").onclick = () => $("pensFile").click();
  $("pensFile").onchange = async (e) => {
    let f = e.target.files[0];
    if (e.target.value = "", !f) return;
    let d;
    try { d = JSON.parse(await f.text()); } catch { return setStatus(`"${f.name}" is not a Chromahatch pen file.`); }
    importPens(d, f.name);
  };
  $("penSetSaveAs").onclick = async () => {
    let n = await askName("Save pen set as", "");
    if (n)
      try {
        let id = await save("pensets", null, n, penData());
        S.penSet = n, persist(), await refresh("pensets"), $("penSetSel").value = "s:" + id, setStatus(`Pen set "${n}" saved${storeMode() === "cloud" ? "" : " in this browser"}.`);
      } catch (e) {
        setStatus("Could not save: " + e.message);
      }
  };
  $("penSetUpdate").onclick = async () => {
    let id = selSaved("penSetSel");
    if (!id) {
      setStatus("Choose a saved pen set to update, or use Save as.");
      return;
    }
    let p = lists.pensets.find((x) => x.id === id);
    try {
      await save("pensets", id, p.name, penData()), await refresh("pensets"), setStatus(`Pen set "${p.name}" updated.`);
    } catch (e) {
      setStatus("Could not save: " + e.message);
    }
  };
  $("penSetDel").onclick = (e) => {
    let id = selSaved("penSetSel");
    if (!id) {
      setStatus("Choose a saved pen set to delete.");
      return;
    }
    confirmBtn(e.currentTarget, async () => {
      await remove("pensets", id), await refresh("pensets"), setStatus("Pen set deleted.");
    });
  };
  var styleData = () => ({ adj: clone(S.adj), mix: clone(S.mix), style: clone(S.style), recipes: clone(S.recipes), rules: clone(S.rules) });
  function applyStyle(d) {
    let n = normalize({ v: 2, ...clone(S), ...d });
    S.adj = n.adj, S.mix = n.mix, S.style = n.style, d.recipes && (S.recipes = n.recipes), d.rules && (S.rules = n.rules), renderAdj(), renderMix(), renderStyle(), persist(), invalidate(), origAdj = null, draw();
  }
  $("styleSetSel").onchange = () => {
    let v = $("styleSetSel").value;
    if (v) {
      if (v === "b:default") applyStyle({ adj: clone(DEF.adj), mix: clone(DEF.mix), style: clone(DEF.style) });
      else {
        let p = lists.styles.find((x) => x.id === v.slice(2));
        p && applyStyle(p.data);
      }
      setStatus("Style preset loaded.");
    }
  };
  $("styleSetSaveAs").onclick = async () => {
    let n = await askName("Save style preset as", "");
    if (n)
      try {
        let id = await save("styles", null, n, styleData());
        await refresh("styles"), $("styleSetSel").value = "s:" + id, setStatus(`Style "${n}" saved.`);
      } catch (e) {
        setStatus("Could not save: " + e.message);
      }
  };
  $("styleSetUpdate").onclick = async () => {
    let id = selSaved("styleSetSel");
    if (!id) {
      setStatus("Choose a saved style to update, or use Save as.");
      return;
    }
    let p = lists.styles.find((x) => x.id === id);
    try {
      await save("styles", id, p.name, styleData()), await refresh("styles"), setStatus(`Style "${p.name}" updated.`);
    } catch (e) {
      setStatus("Could not save: " + e.message);
    }
  };
  $("styleSetDel").onclick = (e) => {
    let id = selSaved("styleSetSel");
    if (!id) {
      setStatus("Choose a saved style to delete.");
      return;
    }
    confirmBtn(e.currentTarget, async () => {
      await remove("styles", id), await refresh("styles"), setStatus("Style deleted.");
    });
  };
  function imageForStore(maxPx, q) {
    let k = Math.min(1, maxPx / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k), c.height = Math.round(img.naturalHeight * k);
    let x = c.getContext("2d");
    return x.fillStyle = "#ffffff", x.fillRect(0, 0, c.width, c.height), x.drawImage(img, 0, 0, c.width, c.height), c.toDataURL("image/jpeg", q);
  }
  function projData() {
    let image = null;
    img && (image = imageForStore(1600, 0.88), image.length > 85e4 && (image = imageForStore(1200, 0.78)), image.length > 85e4 && (image = imageForStore(900, 0.72)));
    let st = clone(S);
    return delete st.tab, delete st.dock, { state: st, image, imgName };
  }
  async function loadProject(d) {
    let keepTab = S.tab, keepDock = S.dock;
    S = normalize(d.state || d), S.tab = keepTab, S.dock = keepDock, syncAll(), d.image ? await setImage(d.image, d.imgName || "project image") : d.keepImage ? (syncHeight(), invalidate()) : (img = null, result = null, showResults()), persist(), draw();
  }
  async function saveProject(id, name) {
    try {
      projId = await save("projects", id, name, projData()), await refresh("projects"), setStatus(`Project "${name}" saved${storeMode() === "cloud" ? "" : " in this browser"}.`);
    } catch (e) {
      setStatus("Could not save the project here (" + e.message + "). Use Export file instead.");
    }
  }
  $("projSel").onchange = async () => {
    let id = $("projSel").value;
    if (!id) {
      projId = null;
      return;
    }
    let p = lists.projects.find((x) => x.id === id);
    p && (projId = id, await loadProject(p.data), setStatus(`Project "${p.name}" opened.`));
  };
  $("projSave").onclick = async () => {
    if (projId) {
      let p = lists.projects.find((x) => x.id === projId);
      return saveProject(projId, p ? p.name : imgName);
    }
    $("projSaveAs").click();
  };
  $("projSaveAs").onclick = async () => {
    let n = await askName("Save project as", imgName);
    n && saveProject(null, n);
  };
  $("projDel").onclick = (e) => {
    if (!projId) {
      setStatus("Choose a saved project to delete.");
      return;
    }
    confirmBtn(e.currentTarget, async () => {
      await remove("projects", projId), projId = null, await refresh("projects"), setStatus("Project deleted.");
    });
  };
  $("projExport").onclick = () => {
    let st = clone(S);
    delete st.tab, delete st.dock, save2((imgName || "chromahatch") + ".chromahatch.json", JSON.stringify({ app: "chromahatch", v: 2, state: st, image: srcURL, imgName }));
  };
  $("projImport").onclick = () => $("projFile").click();
  $("projFile").onchange = async (e) => {
    let f = e.target.files[0];
    if (e.target.value = "", !!f)
      try {
        let d = JSON.parse(await f.text());
        if (isPenFile(d)) return importPens(d, f.name);
        d.app === "chromahatch" ? await loadProject(d) : await loadProject({ state: d, keepImage: !0 }), projId = null, await refresh("projects"), setStatus("Opened " + f.name + ".");
      } catch {
        setStatus("That file is not a Chromahatch project.");
      }
  };
  var ST = { L: 60, H: 10, pMax: 2, pMin: 0.12, lead: 8, bandY: 6, row: 18 }, pitchAt = (u) => ST.pMax * Math.pow(ST.pMin / ST.pMax, Math.max(0, Math.min(1, u / ST.L)));
  // One pen's strip, in an order that keeps the colour clean: a priming patch on bare paper (gets the ball rolling,
  // doubles as a solid swatch), the zigzag in the clean zone only (stops above the band), then short strokes inside the
  // band at the same places (opacity), then a wipe on a waste spot so the pen doesn't carry the band's ink onward.
  // The photo analysis reads the same zones as before.
  var ZX = () => ST.lead + ST.L + 0.5;
  function zig(x0, x1, y0, y1, pitch) { let s2 = [], prev = null, k = 0; for (let x = x0; x <= x1 + 1e-9; x += pitch, k++) { let a = k % 2 ? y1 : y0, b = k % 2 ? y0 : y1; prev && s2.push([prev[0], prev[1], x, a]), s2.push([x, a, x, b]), prev = [x, b]; } return s2; }
  function stripSegs(oy) {
    let clean = [], band = [], xs = [];
    for (let u = 0; u <= ST.L; u += pitchAt(u)) xs.push(ST.lead + u);
    let yc0 = oy, yc1 = oy + ST.bandY - 0.6, yb0 = oy + ST.bandY + 0.3, yb1 = oy + ST.H, prev = null;
    xs.forEach((x, k) => { let a = k % 2 ? yc1 : yc0, b = k % 2 ? yc0 : yc1; prev && clean.push([prev[0], prev[1], x, a]), clean.push([x, a, x, b]), prev = [x, b]; });
    prev = null;
    xs.forEach((x, k) => { let a = k % 2 ? yb1 : yb0, b = k % 2 ? yb0 : yb1; prev && band.push([prev[0], prev[1], x, a]), band.push([x, a, x, b]), prev = [x, b]; });
    let z = ZX(), prime = zig(z + 6, z + 14, oy, oy + ST.bandY - 1, 0.4), lead = [[1, oy + 0.3, ST.lead - 0.4, oy + 0.3], [ST.lead - 0.4, oy + 0.3, ST.lead, oy]], wipe = zig(z + 17, z + 23, oy + ST.bandY, oy + ST.H, 0.4);
    return [...prime, ...lead, ...clean, ...band, ...wipe];
  }
  function bandSegs(oy) {
    let segs = [], k = 0, prev = null;
    for (let y = oy + ST.bandY; y <= oy + ST.H + 1e-9; y += 0.15) {
      let a = k % 2 ? ST.lead + ST.L + 0.5 : 0, b = k % 2 ? 0 : ST.lead + ST.L + 0.5;
      prev && segs.push([prev[0], prev[1], a, y]), segs.push([a, y, b, y]), prev = [b, y], k++;
    }
    return segs;
  }
  function contrastPen() {
    let lab = (h) => core_default.oklab(...core_default.hex2lin(h), [0, 0, 0]), s = lab(S.sub), best = 0, bd = -1;
    return S.pens.forEach((p, i) => {
      let l = lab(p.hex), d = Math.hypot(l[0] - s[0], l[1] - s[1], l[2] - s[2]);
      d > bd && (bd = d, best = i);
    }), best;
  }
  $("dlCal").onclick = () => {
    let W = ZX() + 24, H = S.pens.length * ST.row - (ST.row - ST.H), ci = contrastPen(), reg = S.out.reg ? core_default.regMarks(W, H, S.out.reg, S.out.regSize, S.out.regGap).segs : [], ref = { name: "reference band (" + S.pens[ci].name + ")", hex: S.pens[ci].hex, width: S.pens[ci].width, segs: [...reg, ...S.pens.flatMap((_, r) => bandSegs(r * ST.row))] }, layers = S.pens.map((p, r) => ({ name: p.name, hex: p.hex, width: p.width, segs: [...reg, ...stripSegs(r * ST.row)] }));
    S.calRef = ci, persist();
    let files = [{ name: "test-sheet.svg", data: core_default.svg([ref, ...layers], W, H, S.sub) }, { name: `00-reference-${slug(S.pens[ci].name)}.gcode`, data: core_default.gcode(ref.segs, gopts(`test sheet \u2014 reference band, pen ${ci + 1}: ${S.pens[ci].name}`, H)) }];
    layers.forEach((l, i) => files.push({ name: `${String(i + 1).padStart(2, "0")}-${slug(l.name)}.gcode`, data: core_default.gcode(l.segs, { ...gopts(`test sheet \u2014 pen ${i + 1}: ${l.name}`, H), feed: Math.round(S.g.feed * (+$("calSpeed").value || 1)) }) })), save2(`${penSetFile() ? penSetFile() + " - " : ""}test-sheet.zip`, new Blob([core_default.zip(files)])), setStatus(`Test sheet: ${S.pens.length} strips, ${W.toFixed(0)} \xD7 ${H.toFixed(0)} mm. Plot 00-reference first with ${S.pens[ci].name}, then the pen files.`);
  };
  function renderCalOpts() {
    let k = $("calTarget").value;
    $("calTarget").innerHTML = S.pens.map((p, i) => `<option value="${i}">${i + 1}. ${esc(p.name)} strip</option>`).join("") + '<option value="sub">Bare paper only</option>', $("calTarget").value = k && [...$("calTarget").options].some((o) => o.value === k) ? k : "0";
  }
  var photoData = null, box = null, cdrag = null, diag = null, done = {};
  $("loadPhoto").onclick = () => $("photoFile").click();
  $("photoFile").onchange = (e) => {
    let f = e.target.files[0];
    if (e.target.value = "", !f) return;
    let im = new Image();
    im.onload = () => {
      let c = $("calcv"), k = Math.min(1, 2400 / Math.max(im.naturalWidth, im.naturalHeight));
      c.width = Math.round(im.naturalWidth * k), c.height = Math.round(im.naturalHeight * k);
      let x = c.getContext("2d", { willReadFrequently: !0 });
      x.drawImage(im, 0, 0, c.width, c.height), photoData = x.getImageData(0, 0, c.width, c.height), box = null, diag = null, done = {}, $("calEmpty").hidden = !0, S.tab !== "cal" && setTab("cal"), calDraw(), setStatus("Photo loaded. Drag a box around the first strip.");
    }, im.src = URL.createObjectURL(f);
  };
  function calDraw() {
    if (!photoData) return;
    let c = $("calcv"), x = c.getContext("2d", { willReadFrequently: !0 });
    x.putImageData(photoData, 0, 0);
    let lw = Math.max(2, c.width / 400), fs = Math.max(12, c.width / 90), rect = (b2, col2) => {
      x.lineWidth = lw * 2, x.strokeStyle = "#000", x.strokeRect(b2[0], b2[1], b2[2] - b2[0], b2[3] - b2[1]), x.lineWidth = lw, x.strokeStyle = col2, x.strokeRect(b2[0], b2[1], b2[2] - b2[0], b2[3] - b2[1]);
    };
    for (let k in done) {
      let d = done[k], [x0, y0, x1, y1] = d.bbox;
      x.fillStyle = "rgba(255,255,255,0.45)", x.fillRect(x0, y0, x1 - x0, y1 - y0), x.font = `600 ${fs}px Inter, sans-serif`;
      let label = "\u2713 " + d.name, tw = x.measureText(label).width;
      x.fillStyle = "rgba(20,120,60,0.9)", x.fillRect(x0, y0 - fs * 1.5, tw + fs, fs * 1.4), x.fillStyle = "#fff", x.fillText(label, x0 + fs / 2, y0 - fs * 0.45);
    }
    let b = cdrag || box;
    if (b && rect(b, "#fff"), diag && !cdrag) {
      rect(diag.bbox, "#2ecc71");
      for (let r of diag.wins) rect(r, "#ffd400");
      x.fillStyle = "#ff2e7e", x.fillRect(diag.kx - lw, diag.bbox[1] - 6 * lw, 2 * lw, diag.bbox[3] - diag.bbox[1] + 12 * lw);
    }
  }
  var calPt = (e) => {
    let c = $("calcv"), r = c.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width * c.width, (e.clientY - r.top) / r.height * c.height];
  }, norm4 = ([a, b], [c, d]) => [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)];
  function calTip(e) {
    let tip = $("calTip"), wrap = $("calwrap").getBoundingClientRect(), sel = $("calTarget"), v = sel.value, p = S.pens[+v];
    tip.innerHTML = (p ? `<span class="sw" style="background:${esc(p.hex)}"></span>` : "") + esc(sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].text : "") + (done[v] ? " (redo)" : "");
    let lx = e.clientX - wrap.left, ly = e.clientY - wrap.top;
    lx > wrap.width - 220 && (lx -= 240), tip.style.left = lx + "px", tip.style.top = ly + "px", tip.hidden = !photoData;
  }
  $("calcv").addEventListener("pointerenter", calTip);
  $("calcv").addEventListener("pointerleave", () => {
    $("calTip").hidden = !0;
  });
  $("calcv").addEventListener("pointerdown", (e) => {
    if (!photoData) return;
    let p = calPt(e);
    cdrag = [...p, ...p], cdrag.p0 = p, $("calcv").setPointerCapture(e.pointerId), calDraw();
  });
  $("calcv").addEventListener("pointermove", (e) => {
    if (calTip(e), !cdrag) return;
    let p0 = cdrag.p0;
    cdrag = norm4(p0, calPt(e)), cdrag.p0 = p0, calDraw();
  });
  $("calcv").addEventListener("pointerup", (e) => {
    if (!cdrag) return;
    let c = $("calcv"), b = norm4(cdrag.p0, calPt(e));
    if (cdrag = null, b[2] - b[0] < 6 && b[3] - b[1] < 6) {
      let R = c.width * 0.025;
      b = [b[0] - R, b[1] - R, b[0] + R, b[1] + R];
    }
    b = [Math.max(0, b[0] | 0), Math.max(0, b[1] | 0), Math.min(c.width, Math.ceil(b[2])), Math.min(c.height, Math.ceil(b[3]))], box = b, diag = null, calDraw(), measure(b, e);
  });
  function measure(b, e0) {
    let W = photoData.width, D = photoData.data, L = core_default.LUT, px = (x, y) => {
      let i2 = (y * W + x) * 4;
      return [L[D[i2]], L[D[i2 + 1]], L[D[i2 + 2]]];
    }, avg = (x0, y0, x1, y1) => {
      let s = [0, 0, 0], n = 0;
      for (let y = Math.max(0, y0 | 0); y < Math.min(photoData.height, y1); y++) for (let x = Math.max(0, x0 | 0); x < Math.min(W, x1); x++) {
        let p2 = px(x, y);
        s[0] += p2[0], s[1] += p2[1], s[2] += p2[2], n++;
      }
      return n ? s.map((v) => v / n) : [0, 0, 0];
    }, hex = (v) => core_default.rgb2hex(...v.map(core_default.l2s)), sw = (v) => `<span class="sw" style="background:${hex(v)}"></span>`, corr = $("calNorm").checked, subNom = core_default.hex2lin(S.sub), t = $("calTarget").value, bw = b[2] - b[0], bh = b[3] - b[1], ring = Math.max(2, Math.round(Math.min(bw, bh) * 0.06)), rs = [[], [], []];
    for (let y = b[1]; y < b[3]; y++) for (let x = b[0]; x < b[2]; x++) {
      if (x >= b[0] + ring && x < b[2] - ring && y >= b[1] + ring && y < b[3] - ring) continue;
      let p2 = px(x, y);
      rs[0].push(p2[0]), rs[1].push(p2[1]), rs[2].push(p2[2]);
    }
    let paper = rs.map((a) => (a.sort((p2, q) => p2 - q), a[a.length >> 1] || 0)), norm2 = (v) => corr ? v.map((c, k) => c * subNom[k] / Math.max(1e-4, paper[k])) : v;
    if (t === "sub") {
      corr || (S.sub = hex(paper), $("sub").value = S.sub, persist(), invalidate()), $("calRes").innerHTML = `${sw(paper)}Paper reads ${hex(paper)} in the photo.` + (corr ? ` Substrate stays ${esc(S.sub)}.` : " Substrate updated.");
      return;
    }
    let lab = [0, 0, 0], pl = core_default.oklab(...paper, [0, 0, 0]), mask = new Uint8Array(bw * bh), rowCnt = new Int32Array(bh);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      let p2 = px(b[0] + x, b[1] + y);
      core_default.oklab(p2[0], p2[1], p2[2], lab), Math.hypot(lab[0] - pl[0], lab[1] - pl[1], lab[2] - pl[2]) > 0.08 && (mask[y * bw + x] = 1, rowCnt[y]++);
    }
    let span = (cnt, n, frac) => {
      let a = -1, z = -1;
      for (let i2 = 0; i2 < cnt.length; i2++) cnt[i2] > n * frac && (a < 0 && (a = i2), z = i2);
      return [a, z];
    }, [cy0, cy1] = span(rowCnt, bw, 0.1);
    if (cy0 < 0 || cy1 - cy0 < 10) {
      setStatus("Could not find the strip in that box. Drag around one whole strip with some bare paper around it.");
      return;
    }
    let sy = (cy1 + 1 - cy0) / ST.H, cols = (yA, yB) => {
      let c = new Int32Array(bw);
      for (let y = Math.max(0, Math.round(yA)); y < Math.min(bh, Math.round(yB)); y++) for (let x = 0; x < bw; x++) c[x] += mask[y * bw + x];
      return [c, Math.max(1, Math.round(yB) - Math.round(yA))];
    }, [ct, nt] = cols(cy0 + sy, cy0 + (ST.bandY - 1) * sy), [sa, sz] = span(ct, nt, 0.15), [cb, nb] = cols(cy0 + (ST.bandY + 1) * sy, cy0 + (ST.H - 1) * sy), [ba] = span(cb, nb, 0.5);
    // the strip ends at the first real gap: the priming patch to its right (newer sheets) is not part of it
    if (sa >= 0) { let gap = 0, lim = Math.max(4, 3 * sy), end = sa; for (let x2 = sa; x2 <= sz; x2++) ct[x2] > nt * 0.15 ? (end = x2, gap = 0) : ++gap > lim && (x2 = sz + 1); sz = end; }
    if (sa < 0 || sz - sa < 40) {
      setStatus("Could not find the strip lines in that box.");
      return;
    }
    let X0 = b[0] + sa, X1 = b[0] + sz + 1, Y0 = b[1] + cy0, Y1 = b[1] + cy1 + 1, sx = (X1 - X0) / ST.L, mx = (mm) => X0 + (mm - ST.lead) * sx, my = (mm) => Y0 + mm * sy, bandX0 = ba < 0 ? 1 / 0 : b[0] + ba;
    if (sx < 4) {
      setStatus(`The strip is only ${sx.toFixed(1)} px per mm in this photo; get closer (aim for 10+).`);
      return;
    }
    let ya = Math.round(my(1)), yb = Math.round(my(ST.bandY - 1)), xs = Math.round(mx(ST.lead)), xe = Math.round(mx(ST.lead + ST.L)), endC = avg(mx(ST.lead + ST.L - 6), ya, mx(ST.lead + ST.L - 1), yb), ch = 0;
    for (let k = 1; k < 3; k++) endC[k] / paper[k] < endC[ch] / paper[ch] && (ch = k);
    let raw = new Float32Array(xe - xs);
    for (let x = xs; x < xe; x++) {
      let s = 0;
      for (let y = ya; y < yb; y++) s += px(x, y)[ch];
      raw[x - xs] = s / Math.max(1, yb - ya);
    }
    let prof = new Float32Array(raw.length);
    for (let i2 = 0; i2 < raw.length; i2++) {
      let h = Math.max(1, Math.round(pitchAt(i2 / sx) * sx * 0.5)), s = 0, n = 0;
      for (let k = Math.max(0, i2 - h); k <= Math.min(raw.length - 1, i2 + h); k++)
        s += raw[k], n++;
      prof[i2] = s / n;
    }
    let pts = [];
    for (let i2 = Math.round(sx); i2 < prof.length - Math.round(sx); i2++) pts.push([1 / pitchAt(i2 / sx), prof[i2]]);
    let det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]), fit = (vk) => {
      let M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], R = [0, 0, 0];
      for (let [v, y] of pts) {
        let f = [1, Math.min(v, vk), Math.max(0, v - vk)];
        for (let r = 0; r < 3; r++) {
          R[r] += f[r] * y;
          for (let c = 0; c < 3; c++) M[r][c] += f[r] * f[c];
        }
      }
      let Dt = det(M);
      if (Math.abs(Dt) < 1e-12) return null;
      let co = [0, 1, 2].map((j) => det(M.map((row, r) => row.map((x, c) => c === j ? R[r] : x))) / Dt), e = 0;
      for (let [v, y] of pts) {
        let d = co[0] + co[1] * Math.min(v, vk) + co[2] * Math.max(0, v - vk) - y;
        e += d * d;
      }
      return { e, co };
    }, best = null;
    for (let p2 = 1.2; p2 >= 0.15; p2 *= 0.985) {
      let r = fit(1 / p2);
      r && r.co[1] < 0 && Math.abs(r.co[2]) < Math.abs(r.co[1]) && (!best || r.e < best.e) && (best = { ...r, p: p2 });
    }
    if (!best) {
      setStatus("Could not find where the lines merge on this strip. Try a sharper, closer photo.");
      return;
    }
    if (1 - endC[ch] / paper[ch] < 0.08) {
      setStatus("This ink barely shows on the paper in the photo, so it cannot be measured reliably.");
      return;
    }
    let uk = ST.L * Math.log(best.p / ST.pMax) / Math.log(ST.pMin / ST.pMax), ki = Math.round(uk * sx), w = best.p, u1 = Math.min(ST.L, uk + 1.5), wTop = [mx(ST.lead + uk), my(1), mx(ST.lead + u1), my(ST.bandY - 1)], wBot = [mx(ST.lead + uk), my(ST.bandY + 1), mx(ST.lead + u1), my(ST.H - 1)], refOK = mx(ST.lead) - 2 * sx - (bandX0 + sx) >= 2 * sx, wRef = refOK ? [bandX0 + sx, my(ST.bandY + 1), mx(ST.lead) - 2 * sx, my(ST.H - 1)] : null, Xs = norm2(avg(...wTop)), Xb = norm2(avg(...wBot)), Sp = norm2(paper), B = refOK ? norm2(avg(...wRef)) : Sp, i = +t, p = S.pens[i], Pfor = (o2) => Xs.map((c, k) => Math.min(1, c / Math.max(1e-4, o2 + (1 - o2) * Sp[k]))), err = (o2) => {
      let P2 = Pfor(o2), e = 0;
      for (let k = 0; k < 3; k++) e += (P2[k] * (o2 + (1 - o2) * B[k]) - Xb[k]) ** 2;
      return e;
    }, o = p.opacity, note = "";
    if (!refOK) note = " Transparency not measured: not enough bare reference band left of the strip.";
    else if (i === S.calRef || Math.hypot(...B.map((c, k) => c - Sp[k])) < 0.1) note = " Transparency not measured (reference pen, or the band does not contrast with the paper).";
    else {
      let lo = 0, hi = 1;
      for (let it = 0; it < 40; it++) {
        let m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
        err(m1) < err(m2) ? hi = m2 : lo = m1;
      }
      o = (lo + hi) / 2;
    }
    let P = Pfor(o);
    p.hex = hex(P), p.opacity = Math.round(o * 100) / 100, p.width = Math.round(w * 100) / 100, corr || (S.sub = hex(paper), $("sub").value = S.sub), renderPens(), persist(), invalidate(), done[i] = { bbox: [X0, Y0, X1, Y1], name: p.name }, diag = { bbox: [X0, Y0, X1, Y1], kx: mx(ST.lead + uk), wins: refOK ? [wTop, wBot, wRef] : [wTop, wBot] }, calDraw(), drawProfile(prof, ki, best, sx), $("calRes").innerHTML = `${sw(P)}<strong>${esc(p.name)}</strong>: width ${p.width} mm \xB7 colour ${p.hex} \xB7 opacity ${Math.round(o * 100)}% \xB7 paper ${sw(paper)}${hex(paper)} \xB7 ${sx.toFixed(0)} px/mm.${note}`, setStatus(`${p.name} measured.`);
    let next = S.pens.findIndex((_, j) => j > i && !done[j]);
    next >= 0 && ($("calTarget").value = String(next)), e0 && calTip(e0);
  }
  function drawProfile(prof, ki, best, sx) {
    let c = $("profcv");
    c.style.display = "block";
    let dpr = window.devicePixelRatio || 1, w = c.clientWidth * dpr, h = 110 * dpr;
    c.width = w, c.height = h;
    let x = c.getContext("2d"), n = prof.length, lo = 1 / 0, hi = -1 / 0;
    for (let v of prof)
      lo = Math.min(lo, v), hi = Math.max(hi, v);
    let Y = (v) => h - 8 - (v - lo) / Math.max(1e-6, hi - lo) * (h - 16);
    x.beginPath();
    for (let i = 0; i < n; i++) {
      let X = i / n * w;
      i ? x.lineTo(X, Y(prof[i])) : x.moveTo(X, Y(prof[i]));
    }
    x.strokeStyle = getComputedStyle(document.body).color, x.lineWidth = 1.5, x.stroke(), x.beginPath();
    let vk = 1 / best.p;
    for (let i = 0; i < n; i++) {
      let v = 1 / pitchAt(i / sx), yv = best.co[0] + best.co[1] * Math.min(v, vk) + best.co[2] * Math.max(0, v - vk), X = i / n * w;
      i ? x.lineTo(X, Y(yv)) : x.moveTo(X, Y(yv));
    }
    x.strokeStyle = "#e8a200", x.lineWidth = 2, x.stroke(), x.fillStyle = "#ff2e7e", x.fillRect(ki / n * w - 1, 0, 2, h);
  }
  var dragDepth = 0, hasFiles = (e) => [...e.dataTransfer && e.dataTransfer.types || []].includes("Files");
  window.addEventListener("dragenter", (e) => {
    hasFiles(e) && (e.preventDefault(), dragDepth++, $("dropOver").hidden = !1);
  });
  window.addEventListener("dragover", (e) => {
    hasFiles(e) && e.preventDefault();
  });
  window.addEventListener("dragleave", () => {
    --dragDepth <= 0 && (dragDepth = 0, $("dropOver").hidden = !0);
  });
  window.addEventListener("drop", async (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault(), dragDepth = 0, $("dropOver").hidden = !0, drop.classList.remove("on");
    let f = e.dataTransfer.files[0];
    if (!f) return;
    if (f.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name)) {
      if (img && !await askConfirm("Replace the image?", `Open "${f.name}" instead of the current image. Pens and settings stay as they are.`, "Replace")) return;
      readImage(f);
      return;
    }
    let d;
    try {
      d = JSON.parse(await f.text());
    } catch {
      setStatus(`"${f.name}" is neither an image nor a Chromahatch file.`);
      return;
    }
    if (isPenFile(d)) return importPens(d, f.name);
    let isProject = d && d.app === "chromahatch" && d.state, isSettings = d && (d.v === 2 || d.app === "colour-plotter" || Array.isArray(d.pens));
    if (!isProject && !isSettings) {
      setStatus(`"${f.name}" is not a Chromahatch project or settings file.`);
      return;
    }
    let what = isProject ? `the project "${f.name}"${d.image ? " with its image" : ""}` : `the settings in "${f.name}" (pens, filters, mix, hatch and export)`;
    await askConfirm("Open this file?", `Load ${what}. Anything not saved in the current work will be replaced.`, "Open") && (isProject ? await loadProject(d) : await loadProject({ state: d, keepImage: !0 }), projId = null, await refresh("projects"), setStatus(`Opened ${f.name}.`));
  });
  window.addEventListener("error", (e) => {
    e instanceof ErrorEvent && setStatus("Error: " + (e.message || "unknown") + (e.filename ? ` (${e.filename.split("/").pop()}:${e.lineno})` : ""));
  });
  window.addEventListener("unhandledrejection", (e) => {
    setStatus("Error: " + (e.reason && e.reason.message || e.reason));
  });
  function syncAll() {
    $("sub").value = S.sub, renderPens(), renderAdj(), renderMix(), renderStyle(), syncOut(), updateRegNote(), placeDock();
  }
  syncAll();
  setTab(S.tab || "orig");
  // Keep Generate reachable: when the header scrolls out of view, the Generate block floats at the bottom of the window.
  try {
    let hd = document.querySelector("header.top"), rb = $("runBox");
    new IntersectionObserver((en) => { for (let e of en) rb.classList.toggle("fl", !e.isIntersecting); }, { threshold: 0 }).observe(hd);
  } catch (e) {}
  renderGuideBar();
  window.__chReady = !0, window.__chResult = () => result, window.__core = core_default;
  Promise.all([refresh("pensets"), refresh("styles"), refresh("projects")]).then(() => {
    storeMode() === "local" && setStatus("Presets are saved in this browser.");
  });
