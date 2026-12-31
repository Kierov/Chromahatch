  async function runPipeline(m, progress) {
    let pens = m.pens.map((p) => ({ ...p, lin: core_default.hex2lin(p.hex) })), last = 0, r = await core_default.buildMaps(m.rgba, m.mw, m.mh, pens, m.sub, m.mix, async (v) => {
      v - last > 0.02 && (last = v, await progress(v * 0.7, "Solving pen coverages", v));
    }), maps = r.maps.map((x) => core_default.blur(x, m.mw, m.mh, m.mix.smooth | 0)), comp = Compose.resolve(m.style), layers = [], field = null, dist = null;
    // Regions from the drawn / mosaic net: raster labels; a gap between regions is left empty by clearing every pen's coverage there
    let netLab = comp.dir.field && +m.style.params.patches.src === 1 ? Net.labels(m.net || { pts: [], edges: [] }, m.mw, m.mh) : null, NO = m.netOpt || {};
    if (netLab && +NO.gap > 0) { let M = Net.gapMask(netLab.labels, m.mw, m.mh, NO.gap * m.mw / m.W); for (let x of maps) for (let i = 0; i < M.length; i++) M[i] && (x[i] = 0); }
    let ideal = core_default.predict(maps, m.mw, m.mh, pens, m.sub);
    comp.dir.field && (await progress(0.7, netLab ? "Reading regions" : "Finding edges and patches", 0), field = Field.patchField(m.rgba, m.mw, m.mh, { ...comp.dir.fieldOpts(m.style.params[comp.dir.id], m.pens, m.W, m.mw, m.guides, m.mh), ...netLab ? { labels: netLab.labels, n: netLab.n } : {} }), dist = Compose.edgeDistance(field));
    // Direction "Fixed angle" inside regions: every region takes the top pen's dial angle (kept separate, recipes may follow edges)
    let edgeField = field, fixedField = (f) => f && f.angles ? { ...f, angles: Float32Array.from(f.angles).fill(m.pens.length ? m.pens[0].angle : 45) } : f;
    field && field.angles && comp.dir.field && +m.style.params.patches.fixed && (field = fixedField(field));
    // Per-region recipes: each region gets the default (the stages, -1) or one recipe, from rules, then clicks / painting
    let plan = null;
    if (field && field.labels && m.recipes && m.recipes.length) {
      let L = field.labels, n = field.n, rr = new Int32Array(n).fill(-1);
      if (m.rules && m.rules.length) {
        let lum = new Float64Array(n), grad = new Float64Array(n), cnt = new Float64Array(n), w = m.mw, h = m.mh, Y = (i) => 0.299 * m.rgba[4 * i] + 0.587 * m.rgba[4 * i + 1] + 0.114 * m.rgba[4 * i + 2];
        for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) { let i = y * w + x, g = L[i], v = Y(i); lum[g] += v, grad[g] += Math.abs(Y(i + 1) - v) + Math.abs(Y(i + w) - v), cnt[g]++; }
        let gmax = 1e-9;
        for (let g = 0; g < n; g++) cnt[g] && (lum[g] /= cnt[g] * 2.55, grad[g] /= cnt[g], gmax = Math.max(gmax, grad[g]));
        for (let r of m.rules) for (let g = 0; g < n; g++) {
          if (!cnt[g]) continue;
          let busy = grad[g] / gmax * 100, t = +r.t;
          (r.k === "dark" ? lum[g] < t : r.k === "light" ? lum[g] > t : r.k === "busy" ? busy > t : busy < t) && (rr[g] = r.r);
        }
      }
      for (let a of m.assign || []) { let x = Math.min(m.mw - 1, Math.max(0, a.u * m.mw | 0)), y = Math.min(m.mh - 1, Math.max(0, a.v * m.mh | 0)); rr[L[y * m.mw + x]] = a.r; }
      rr.some((v) => v >= 0) && (plan = { rr, n });
    }
    // a recipe inside regions: no-region directions become their region forms
    let regionStyle = (st) => {
      let e = JSON.parse(JSON.stringify(st));
      e.dir === "dial" && (e.dir = "patches", e.params.patches = { ...e.params.patches || {}, fixed: 1 });
      return e;
    }, flowCache = new Map(), fieldFor = (st) => {
      let c = Compose.resolve(st);
      if (c.dir.flow) { let key = JSON.stringify(st.params.flow); flowCache.has(key) || flowCache.set(key, Field.flowField(m.rgba, m.mw, m.mh, c.dir.fieldOpts(st.params.flow, m.pens, m.W, m.mw, m.guides, m.mh))); return flowCache.get(key); }
      return c.dir.field ? +st.params.patches.fixed ? fixedField(edgeField) : edgeField : null;
    }, clip = (segs, mask) => {
      let out = [], sx = m.mw / m.W, sy = m.mh / m.H, inside = (x, y) => mask[Math.min(m.mh - 1, Math.max(0, y * sy | 0)) * m.mw + Math.min(m.mw - 1, Math.max(0, x * sx | 0))];
      for (let [a, b, c, d] of segs) {
        let L = Math.hypot(c - a, d - b), k = Math.max(1, Math.ceil(L / 0.25)), s0 = -1;
        for (let j = 0; j <= k; j++) {
          let t = j / k, ins = j < k ? inside(a + (c - a) * (t + 0.5 / k), b + (d - b) * (t + 0.5 / k)) : 0;
          ins && s0 < 0 ? s0 = t : !ins && s0 >= 0 && (out.push([a + (c - a) * s0, b + (d - b) * s0, a + (c - a) * t, b + (d - b) * t]), s0 = -1);
        }
      }
      return out;
    }, parts = null;
    if (plan) {
      parts = [];
      for (let k of [-1, ...m.recipes.map((_, j) => j)]) {
        let mask = new Uint8Array(m.mw * m.mh), any = !1;
        for (let i = 0; i < mask.length; i++) plan.rr[field.labels[i]] === k && (mask[i] = 1, any = !0);
        if (!any) continue;
        let st = k < 0 ? m.style : regionStyle(m.recipes[k]);
        parts.push({ k, mask, st, f: k < 0 ? field : fieldFor(st) });
      }
    }
    comp.dir.flow && (await progress(0.7, "Following edges", 0), field = Field.flowField(m.rgba, m.mw, m.mh, comp.dir.fieldOpts(m.style.params[comp.dir.id], m.pens, m.W, m.mw, m.guides, m.mh)));
    for (let i = 0; i < pens.length; i++) {
      let lbl = `Drawing ${pens[i].name} (${i + 1} of ${pens.length})`, lastT = 0;
      await progress(0.72 + 0.28 * i / pens.length, lbl, 0);
      let tick = (f) => { let now = Date.now(); now - lastT > 80 && (lastT = now, progress(0.72 + 0.28 * (i + f) / pens.length, lbl, f)); };
      let segs;
      if (parts) {
        segs = [];
        parts.forEach((pt, j) => {
          let mp = Float32Array.from(maps[i]);
          for (let q = 0; q < mp.length; q++) pt.mask[q] || (mp[q] = 0);
          let sub = (f) => tick((j + f) / parts.length), g = Compose.generate({ sample: core_default.sampler(mp, m.mw, m.mh, m.W, m.H), W: m.W, H: m.H, pen: pens[i], index: i, pens, style: pt.st, field: pt.f, dist, tick: sub });
          segs = segs.concat(clip(g, pt.mask));
        });
      } else segs = Compose.generate({ sample: core_default.sampler(maps[i], m.mw, m.mh, m.W, m.H), W: m.W, H: m.H, pen: pens[i], index: i, pens, style: m.style, field, dist, tick });
      netLab && m.net && +NO.outPen === i && (segs = segs.concat(Net.segments(m.net, m.W, m.H, Math.max(1, NO.passes | 0))));
      let flat = new Float32Array(segs.length * 4);
      segs.forEach((s, k) => flat.set(s, k * 4)), layers.push(flat);
    }
    return { maps, ideal, layers, unique: r.unique, field, regionRecipe: plan ? plan.rr : null };
  }
