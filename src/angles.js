  var axSep = (a, b) => {
    let d = Math.abs(a - b) % 180;
    return Math.min(d, 180 - d);
  };
  function suggestAngles(pens, subHex, mode2, group = !1) {
    let n = pens.length;
    if (n < 2) return pens.map((p) => p.angle);
    let col2 = pens.map((p) => {
      let [L, a, b] = core_default.oklab(...core_default.hex2lin(p.hex), [0, 0, 0]);
      return { L, C: Math.hypot(a, b), h: Math.atan2(b, a) * 180 / Math.PI };
    }), [Ls] = core_default.oklab(...core_default.hex2lin(subHex), [0, 0, 0]), Cmax = Math.max(0.05, ...col2.map((c) => c.C)), hueSim = (p, q) => {
      if (p.C < 0.04 || q.C < 0.04) return 0;
      let dh = Math.min(Math.abs(p.h - q.h), 360 - Math.abs(p.h - q.h));
      return Math.exp(-((dh / 45) ** 2)) * Math.sqrt(p.C * q.C) / Cmax;
    }, lightSim = (p, q) => Math.exp(-(((p.L - q.L) / 0.12) ** 2)), W = [];
    for (let i = 0; i < n; i++) {
      W.push([]);
      for (let j = 0; j < n; j++) W[i][j] = i === j ? 0 : mode2 === "hue" ? hueSim(col2[i], col2[j]) + 0.15 * lightSim(col2[i], col2[j]) : lightSim(col2[i], col2[j]) + 0.15 * hueSim(col2[i], col2[j]);
    }
    let slots = Array.from({ length: n }, (_, k) => k * 180 / n), sgn = group ? -1 : 1, score = (perm) => {
      let s = 0;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) s += W[i][j] * axSep(slots[perm[i]], slots[perm[j]]);
      return sgn * s;
    }, best = [...Array(n).keys()], bs = score(best);
    if (n <= 8) {
      let p = [...Array(n).keys()], c = new Array(n).fill(0), i = 0;
      for (; i < n; )
        if (c[i] < i) {
          let k = i % 2 ? c[i] : 0;
          [p[k], p[i]] = [p[i], p[k]];
          let s = score(p);
          s > bs && (bs = s, best = p.slice()), c[i]++, i = 0;
        } else
          c[i] = 0, i++;
    } else {
      let p = best.slice(), s = bs, T = 20;
      for (let it = 0; it < 4e4; it++, T *= 0.9998) {
        let a = Math.random() * n | 0, b = Math.random() * n | 0;
        if (a === b) continue;
        [p[a], p[b]] = [p[b], p[a]];
        let s2 = score(p);
        s2 >= s || Math.random() < Math.exp((s2 - s) / T) ? (s = s2, s > bs && (bs = s, best = p.slice())) : [p[a], p[b]] = [p[b], p[a]];
      }
    }
    let vis = 0;
    col2.forEach((c, i) => {
      Math.abs(c.L - Ls) + c.C > Math.abs(col2[vis].L - Ls) + col2[vis].C && (vis = i);
    });
    let rot = 45 - slots[best[vis]];
    return best.map((k) => Math.round(((slots[k] + rot) % 180 + 180) % 180));
  }
