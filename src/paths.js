  // Path optimisation for one pen layer: strokes are walked nearest-first (each may be drawn in either direction),
  // and the pen stays down between strokes when the gap is tiny (merge) or short and over this pen's own ink (connect).
  var Paths = (() => {
    // Split a segment list into strokes: runs of segments where each starts where the previous ended.
    function strokes(segs) {
      let out = [], cur = null;
      for (let s of segs) {
        if (cur) {
          let p = cur[cur.length - 1];
          if (Math.abs(p[2] - s[0]) < 1e-3 && Math.abs(p[3] - s[1]) < 1e-3) { cur.push(s); continue; }
        }
        cur = [s], out.push(cur);
      }
      return out;
    }
    const rev = (st) => st.slice().reverse().map(([a, b, c, d]) => [c, d, a, b]);
    // Spatial grid over stroke endpoints for nearest-free-endpoint queries.
    function grid(list, cell) {
      let G = new Map(), key = (x, y) => (Math.floor(x / cell) + 1e5) * 4e5 + Math.floor(y / cell) + 1e5;
      list.forEach((st, i) => {
        let a = st[0], b = st[st.length - 1];
        for (let [x, y, end] of [[a[0], a[1], 0], [b[2], b[3], 1]]) {
          let k = key(x, y), c = G.get(k);
          c || G.set(k, c = []), c.push(i * 2 + end, x, y);
        }
      });
      return {
        nearest(x, y, used) {
          let cx = Math.floor(x / cell), cy = Math.floor(y / cell), best = -1, bd = Infinity;
          for (let r = 0; r < 4096; r++) {
            if (best >= 0 && (r - 1) * cell > bd) break;
            for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j += (i === -r || i === r || r === 0) ? 1 : 2 * r) {
              let c = G.get((cx + i + 1e5) * 4e5 + cy + j + 1e5);
              if (!c) continue;
              for (let q = 0; q < c.length; q += 3) {
                if (used[c[q] >> 1]) continue;
                let d = Math.hypot(c[q + 1] - x, c[q + 2] - y);
                d < bd && (bd = d, best = c[q]);
              }
            }
            if (r > 2 && best < 0 && r * cell > 1e4) break;
          }
          return [best, bd];
        }
      };
    }
    // o: { order: 'near'|'keep', merge mm, join mm, ink 0..1 (0 = connect anywhere), inkAt(x,y) -> 0..1, start [x,y] }
    function optimise(segs, o) {
      let list = strokes(segs);
      if (!list.length) return { segs: [], joins: 0, merges: 0, twoOpt: 0 };
      let used = new Uint8Array(list.length), out = [], pos = o.start || [0, 0], joins = 0, merges = 0, G = o.order === "near" ? grid(list, 2) : null, next = 0;
      let okInk = (x0, y0, x1, y1) => {
        if (!(o.ink > 0)) return !0;
        let n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.25));
        for (let k = 0; k <= n; k++) if (o.inkAt(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n) < o.ink) return !1;
        return !0;
      };
      // 1) visiting order: nearest-first (or the style's own order), each stroke drawn in either direction
      let n = list.length, seq = new Int32Array(n), fl = new Uint8Array(n), p0 = pos;
      for (let done = 0; done < n; done++) {
        let idx, flip;
        if (G) { let [e] = G.nearest(p0[0], p0[1], used); idx = e >> 1, flip = (e & 1) === 1; }
        else {
          for (; used[next]; next++);
          idx = next;
          let st = list[idx], a = st[0], b = st[st.length - 1];
          flip = Math.hypot(b[2] - p0[0], b[3] - p0[1]) < Math.hypot(a[0] - p0[0], a[1] - p0[1]);
        }
        used[idx] = 1, seq[done] = idx, fl[done] = flip ? 1 : 0;
        let st = list[idx], e = flip ? st[0] : st[st.length - 1];
        p0 = flip ? [e[0], e[1]] : [e[2], e[3]];
      }
      // 2) 2-opt: reverse a run of strokes (and flip each) when that shortens the two pen-up moves at its ends
      let twoOpt = 0;
      if (o.twoOpt && n > 3) {
        let SX = new Float64Array(n), SY = new Float64Array(n), EX = new Float64Array(n), EY = new Float64Array(n);
        for (let i = 0; i < n; i++) { let st = list[i], a = st[0], b = st[st.length - 1]; SX[i] = a[0], SY[i] = a[1], EX[i] = b[2], EY[i] = b[3]; }
        let at = new Int32Array(n);
        for (let k = 0; k < n; k++) at[seq[k]] = k;
        // start/end of the stroke at position k in its current direction
        const sx = (k) => fl[k] ? EX[seq[k]] : SX[seq[k]], sy = (k) => fl[k] ? EY[seq[k]] : SY[seq[k]], ex = (k) => fl[k] ? SX[seq[k]] : EX[seq[k]], ey = (k) => fl[k] ? SY[seq[k]] : EY[seq[k]];
        const d = (x0, y0, x1, y1) => Math.hypot(x1 - x0, y1 - y0);
        let cell = 4, EG = new Map(), key = (x, y) => (Math.floor(x / cell) + 1e5) * 4e5 + Math.floor(y / cell) + 1e5;
        for (let i = 0; i < n; i++) for (let [x, y] of [[SX[i], SY[i]], [EX[i], EY[i]]]) { let k = key(x, y), c = EG.get(k); c || EG.set(k, c = []), c.indexOf(i) < 0 && c.push(i); }
        let t0 = Date.now(), budget = o.budget || 400, improved = !0, sx0 = o.start ? o.start[0] : 0, sy0 = o.start ? o.start[1] : 0;
        for (let pass = 0; improved && pass < 8 && Date.now() - t0 < budget; pass++) {
          improved = !1;
          for (let i = 0; i < n; i++) {
            if ((i & 63) === 0 && Date.now() - t0 > budget) break;
            // pen-up move into position i comes from (ax, ay)
            let ax = i ? ex(i - 1) : sx0, ay = i ? ey(i - 1) : sy0, cin = d(ax, ay, sx(i), sy(i));
            if (cin < 0.5) continue;
            let cx = Math.floor(ax / cell), cy = Math.floor(ay / cell), bestJ = -1, bestG = 1e-6;
            for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) {
              let c = EG.get((gx + 1e5) * 4e5 + gy + 1e5);
              if (!c) continue;
              for (let s of c) {
                let j = at[s];
                if (j <= i) continue;
                // reversing i..j puts stroke j first (drawn from its current end) and stroke i last (ending at its current start)
                let cout = j + 1 < n ? d(ex(j), ey(j), sx(j + 1), sy(j + 1)) : 0, nin = d(ax, ay, ex(j), ey(j)), nout = j + 1 < n ? d(sx(i), sy(i), sx(j + 1), sy(j + 1)) : 0, g = cin + cout - nin - nout;
                g > bestG && (bestG = g, bestJ = j);
              }
            }
            if (bestJ < 0) continue;
            for (let a2 = i, b2 = bestJ; a2 < b2; a2++, b2--) { let t = seq[a2]; seq[a2] = seq[b2], seq[b2] = t; let f = fl[a2]; fl[a2] = fl[b2] ^ 1, fl[b2] = f ^ 1; }
            (i + bestJ) % 2 === 0 && (fl[(i + bestJ) >> 1] ^= 1);
            for (let k = i; k <= bestJ; k++) at[seq[k]] = k;
            twoOpt++, improved = !0;
          }
        }
      }
      // 3) emit, keeping the pen down over tiny gaps (merge) or short gaps over this pen's own ink (connect)
      for (let k = 0; k < n; k++) {
        let idx = seq[k], st = fl[k] ? rev(list[idx]) : list[idx], s0 = st[0], gap = Math.hypot(s0[0] - pos[0], s0[1] - pos[1]);
        if (out.length && gap > 1e-3) {
          if (gap <= o.merge) out.push([pos[0], pos[1], s0[0], s0[1]]), merges++;
          else if (gap <= o.join && okInk(pos[0], pos[1], s0[0], s0[1])) out.push([pos[0], pos[1], s0[0], s0[1]]), joins++;
        }
        for (let s of st) out.push(s);
        let e = st[st.length - 1];
        pos = [e[2], e[3]];
      }
      return { segs: out, joins, merges, twoOpt };
    }
    return { optimise, strokes };
  })();
