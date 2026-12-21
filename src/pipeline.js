  async function runPipeline(m, progress) {
    let pens = m.pens.map((p) => ({ ...p, lin: core_default.hex2lin(p.hex) })), last = 0, r = await core_default.buildMaps(m.rgba, m.mw, m.mh, pens, m.sub, m.mix, async (v) => {
      v - last > 0.02 && (last = v, await progress(v * 0.7, "Solving pen coverages", v));
    }), maps = r.maps.map((x) => core_default.blur(x, m.mw, m.mh, m.mix.smooth | 0)), ideal = core_default.predict(maps, m.mw, m.mh, pens, m.sub), comp = Compose.resolve(m.style), layers = [], field = null, dist = null;
    comp.dir.field && (await progress(0.7, "Finding edges and patches", 0), field = Field.patchField(m.rgba, m.mw, m.mh, comp.dir.fieldOpts(m.style.params[comp.dir.id], m.pens, m.W, m.mw, m.guides, m.mh)), dist = Compose.edgeDistance(field));
    // Direction "Fixed angle" inside patch regions: every region takes the top pen's dial angle
    field && field.angles && +m.style.params.patches.fixed && field.angles.fill(m.pens.length ? m.pens[0].angle : 45);
    comp.dir.flow && (await progress(0.7, "Following edges", 0), field = Field.flowField(m.rgba, m.mw, m.mh, comp.dir.fieldOpts(m.style.params[comp.dir.id], m.pens, m.W, m.mw, m.guides, m.mh)));
    for (let i = 0; i < pens.length; i++) {
      let lbl = `Drawing ${pens[i].name} (${i + 1} of ${pens.length})`, lastT = 0;
      await progress(0.72 + 0.28 * i / pens.length, lbl, 0);
      let tick = (f) => { let now = Date.now(); now - lastT > 80 && (lastT = now, progress(0.72 + 0.28 * (i + f) / pens.length, lbl, f)); };
      let segs = Compose.generate({ sample: core_default.sampler(maps[i], m.mw, m.mh, m.W, m.H), W: m.W, H: m.H, pen: pens[i], index: i, pens, style: m.style, field, dist, tick }), flat = new Float32Array(segs.length * 4);
      segs.forEach((s, k) => flat.set(s, k * 4)), layers.push(flat);
    }
    return { maps, ideal, layers, unique: r.unique, field };
  }
