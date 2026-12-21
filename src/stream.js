  // Evenly spaced streamlines (Jobard & Lefer 1997) through a direction field, with a separation that may vary over the page.
  var Stream = (() => {
    // dirAt(x, y) -> angle in radians (line direction, 180° ambiguous); sepAt(x, y) -> separation in mm.
    // o: { W, H, sepMax, step, minLen, maxLen, test (fraction of separation at which a line stops) }
    function trace(dirAt, sepAt, o) {
      let { W, H } = o, cell = Math.max(0.25, Math.min(o.sepMax / 2, (o.sepMin || o.sepMax) * 1.5)), gw = Math.ceil(W / cell) + 1, gh = Math.ceil(H / cell) + 1, grid = new Map(), lines = [];
      let h = o.step, test = o.test ?? 0.5, maxLen = o.maxLen || 1e9;
      const key = (x, y) => Math.floor(y / cell) * gw + Math.floor(x / cell);
      // grid entries: x, y, line id, arc position (mm, signed: forward +, backward -)
      function near(x, y, r, self, arc, skip) {
        let r2 = r * r, ci = Math.floor(x / cell), cj = Math.floor(y / cell), R = Math.ceil(r / cell);
        for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) {
          let c = grid.get(j * gw + i);
          if (!c) continue;
          for (let k = 0; k < c.length; k += 4) {
            if (c[k + 2] === self && Math.abs(c[k + 3] - arc) < skip) continue;
            let dx = c[k] - x, dy = c[k + 1] - y;
            if (dx * dx + dy * dy < r2) return !0;
          }
        }
        return !1;
      }
      const inside = (x, y) => x >= 0 && y >= 0 && x <= W && y <= H;
      function dir(x, y, px, py) {
        let a = dirAt(x, y), dx = Math.cos(a), dy = Math.sin(a);
        return dx * px + dy * py < 0 ? [-dx, -dy] : [dx, dy];
      }
      let added = [];
      function put(x, y, id, arc) { let k = key(x, y), c = grid.get(k); c || grid.set(k, c = []), c.push(x, y, id, arc), added.push(k); }
      // follow the field from a seed in one direction, registering points as we go so the line also avoids itself
      function half(sx, sy, d0x, d0y, id, sign) {
        let x = sx, y = sy, px = d0x * sign, py = d0y * sign, L = 0, out = [];
        for (;;) {
          let [k1x, k1y] = dir(x, y, px, py), mx = x + k1x * h / 2, my = y + k1y * h / 2;
          if (!inside(mx, my)) break;
          let [k2x, k2y] = dir(mx, my, k1x, k1y), nx = x + k2x * h, ny = y + k2y * h;
          if (!inside(nx, ny)) break;
          let sp = sepAt(nx, ny);
          if (near(nx, ny, sp * test, id, sign * (L + h), 3 * sp)) break;
          L += h, out.push([nx, ny]), put(nx, ny, id, sign * L), x = nx, y = ny, px = k2x, py = k2y;
          if (L > maxLen / 2) break;
        }
        return out;
      }
      function unput(id) {
        for (let k of new Set(added)) { let c = grid.get(k), d = []; for (let q = 0; q < c.length; q += 4) c[q + 2] !== id && d.push(c[q], c[q + 1], c[q + 2], c[q + 3]); grid.set(k, d); }
      }
      let queue = [], qi = 0, covered = 0, nTick = 0, scanJ = 0, syN = 1;
      function tryLine(sx, sy) {
        if (!inside(sx, sy)) return;
        let sp = sepAt(sx, sy);
        if (near(sx, sy, sp, -1, 0, 0)) return;
        let a = dirAt(sx, sy), dx = Math.cos(a), dy = Math.sin(a), id = lines.length;
        added = [], put(sx, sy, id, 0);
        let f = half(sx, sy, dx, dy, id, 1), b = half(sx, sy, dx, dy, id, -1), line = [...b.reverse(), [sx, sy], ...f];
        if ((line.length - 1) * h < o.minLen) { unput(id); return; }
        lines.push(line), covered += (line.length - 1) * h * sp;
        if (o.tick && ++nTick % 64 === 0) o.tick(Math.min(0.97, Math.max(scanJ / (syN + 1), covered / (o.W * o.H))));
        // seeds one separation to each side, every half separation along the line
        let every = Math.max(1, Math.round(sp / 2 / h));
        for (let i = 0; i < line.length; i += every) {
          let p = line[i], q = line[Math.min(line.length - 1, i + 1)], r = line[Math.max(0, i - 1)], tx = q[0] - r[0], ty = q[1] - r[1], tl = Math.hypot(tx, ty) || 1, s2 = sepAt(p[0], p[1]);
          queue.push([p[0] - ty / tl * s2, p[1] + tx / tl * s2], [p[0] + ty / tl * s2, p[1] - tx / tl * s2]);
        }
      }
      // grow from neighbours first (keeps lines evenly spaced and nearby in plotting order); scan the page for missed areas
      let scan = Math.max(0.5, o.sepMax / 2), sxN = Math.ceil(W / scan);
      syN = Math.ceil(H / scan);
      for (let j = 0; j <= syN; j++) for (let ii = 0; ii <= sxN; ii++) {
        scanJ = j;
        let i = j % 2 ? sxN - ii : ii;
        tryLine(Math.min(W, (i + 0.5) * scan), Math.min(H, (j + 0.5) * scan));
        for (; qi < queue.length;) { let [x, y] = queue[qi++]; tryLine(x, y); }
        qi > 4096 && (queue = queue.slice(qi), qi = 0);
      }
      return lines;
    }
    // Resample a polyline at a fixed arc step: [[x, y, tx, ty, arc], ...] with unit tangents.
    function resample(line, step) {
      let out = [], acc = 0, next = 0;
      for (let i = 1; i < line.length; i++) {
        let a = line[i - 1], b = line[i], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
        if (!L) continue;
        for (; next <= acc + L;) { let t = (next - acc) / L; out.push([a[0] + dx * t, a[1] + dy * t, dx / L, dy / L, next]), next += step; }
        acc += L;
      }
      return out;
    }
    // Measured line density (mm of line per mm², i.e. 1 / local spacing), on a grid of `cell` mm, smoothed over ~`blur` mm.
    function density(lines, W, H, cell, blur) {
      let gw = Math.ceil(W / cell) + 1, gh = Math.ceil(H / cell) + 1, D = new Float32Array(gw * gh);
      for (let L of lines) for (let i = 1; i < L.length; i++) {
        let a = L[i - 1], b = L[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        D[Math.min(gh - 1, my / cell | 0) * gw + Math.min(gw - 1, mx / cell | 0)] += len;
      }
      for (let i = 0; i < D.length; i++) D[i] /= cell * cell;
      let r = Math.max(1, Math.round(blur / cell)), tmp = new Float32Array(D.length);
      for (let pass = 0; pass < 2; pass++) {
        for (let y = 0; y < gh; y++) { let s2 = 0, n = 0; for (let x = -r; x < gw + r; x++) { x + r < gw && (s2 += D[y * gw + x + r], n++), x - r - 1 >= 0 && (s2 -= D[y * gw + x - r - 1], n--); x >= 0 && x < gw && (tmp[y * gw + x] = s2 / n); } }
        for (let x = 0; x < gw; x++) { let s2 = 0, n = 0; for (let y = -r; y < gh + r; y++) { y + r < gh && (s2 += tmp[(y + r) * gw + x], n++), y - r - 1 >= 0 && (s2 -= tmp[(y - r - 1) * gw + x], n--); y >= 0 && y < gh && (D[y * gw + x] = s2 / n); } }
      }
      return (x, y) => D[Math.min(gh - 1, Math.max(0, y / cell | 0)) * gw + Math.min(gw - 1, Math.max(0, x / cell | 0))];
    }
    return { trace, resample, density };
  })();
