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
      if (!list.length) return { segs: [], joins: 0, merges: 0 };
      let used = new Uint8Array(list.length), out = [], pos = o.start || [0, 0], joins = 0, merges = 0, G = o.order === "near" ? grid(list, 2) : null, next = 0;
      let okInk = (x0, y0, x1, y1) => {
        if (!(o.ink > 0)) return !0;
        let n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.25));
        for (let k = 0; k <= n; k++) if (o.inkAt(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n) < o.ink) return !1;
        return !0;
      };
      for (let done = 0; done < list.length; done++) {
        let idx, flip;
        if (G) { let [e] = G.nearest(pos[0], pos[1], used); idx = e >> 1, flip = (e & 1) === 1; }
        else {
          for (; used[next]; next++);
          idx = next;
          let st = list[idx], a = st[0], b = st[st.length - 1];
          flip = Math.hypot(b[2] - pos[0], b[3] - pos[1]) < Math.hypot(a[0] - pos[0], a[1] - pos[1]);
        }
        used[idx] = 1;
        let st = flip ? rev(list[idx]) : list[idx], s0 = st[0], gap = Math.hypot(s0[0] - pos[0], s0[1] - pos[1]);
        if (out.length && gap > 1e-3) {
          if (gap <= o.merge) out.push([pos[0], pos[1], s0[0], s0[1]]), merges++;
          else if (gap <= o.join && okInk(pos[0], pos[1], s0[0], s0[1])) out.push([pos[0], pos[1], s0[0], s0[1]]), joins++;
        }
        for (let s of st) out.push(s);
        let e = st[st.length - 1];
        pos = [e[2], e[3]];
      }
      return { segs: out, joins, merges };
    }
    return { optimise, strokes };
  })();
