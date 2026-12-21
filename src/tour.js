  // One continuous line through tone-placed dots (TSP art), optionally preferring a direction.
  // Dots: variable-radius Poisson disk (Bridson) at spacing d = K·w/c, or dots along streamlines.
  // Tour: greedy nearest neighbour, then 2-opt with neighbour lists. With "follow" k > 1 the cost of a hop is
  // sqrt(along² + (k·across)²) measured against the local direction, so the line prefers running along it.
  var Tour = (() => {
    const rng = (seed) => { let s = seed >>> 0 || 1; return () => (s ^= s << 13, s ^= s >>> 17, s ^= s << 5, (s >>> 0) / 4294967296); };
    // rad(x,y): wanted spacing, or 0 for no dots. Returns kept points (flat x,y).
    function stipple(rad, keep, W, H, rMin, rand) {
      let cs = rMin / Math.SQRT2, gw = Math.ceil(W / cs) + 1, gh = Math.ceil(H / cs) + 1, grid = new Int32Array(gw * gh).fill(-1), X = [], Y = [], out = [], active = [];
      const fits = (x, y, r) => {
        let n = Math.ceil(r / cs), gx = x / cs | 0, gy = y / cs | 0, r2 = r * r;
        for (let j = Math.max(0, gy - n); j <= Math.min(gh - 1, gy + n); j++) for (let i = Math.max(0, gx - n); i <= Math.min(gw - 1, gx + n); i++) {
          let k = grid[j * gw + i];
          if (k >= 0) { let dx = X[k] - x, dy = Y[k] - y; if (dx * dx + dy * dy < r2) return !1; }
        }
        return !0;
      };
      const add = (x, y) => { let k = X.length; X.push(x), Y.push(y), grid[(y / cs | 0) * gw + (x / cs | 0)] = k, active.push(k); keep(x, y, rand()) && out.push(x, y); };
      const grow = () => {
        for (; active.length;) {
          let ai = rand() * active.length | 0, k = active[ai], r = rad(X[k], Y[k]), ok = !1;
          for (let t = 0; t < 12 && r > 0; t++) {
            let a = rand() * 2 * Math.PI, d = r * (1 + rand()), x = X[k] + Math.cos(a) * d, y = Y[k] + Math.sin(a) * d;
            if (x < 0 || y < 0 || x >= W || y >= H) continue;
            let rq = rad(x, y);
            if (rq > 0 && fits(x, y, rq)) { add(x, y), ok = !0; break; }
          }
          ok || (active[ai] = active[active.length - 1], active.pop());
        }
      };
      // seeds everywhere, so areas separated by white still get dots
      let S = Math.max(2, rMin * 6), cells = [];
      for (let y = 0; y < H; y += S) for (let x = 0; x < W; x += S) cells.push([x, y]);
      for (let i = cells.length - 1; i > 0; i--) { let j = rand() * (i + 1) | 0, t = cells[i]; cells[i] = cells[j], cells[j] = t; }
      for (let [cx, cy] of cells) for (let t = 0; t < 4; t++) {
        let x = Math.min(W - 1e-3, cx + rand() * S), y = Math.min(H - 1e-3, cy + rand() * S), r = rad(x, y);
        r > 0 && fits(x, y, r) && (add(x, y), grow());
      }
      return out;
    }
    // Dots along given lines at spacing rad(x,y).
    function onLines(lines, rad, keep, rand) {
      let out = [];
      for (let line of lines) {
        let R = Stream.resample(line, 0.2), next = 0;
        for (let [x, y, , , arc] of R) {
          if (arc < next) continue;
          let r = rad(x, y);
          if (r <= 0) { next = arc + 0.2; continue; }
          keep(x, y, rand()) && out.push(x, y), next = arc + r;
        }
      }
      return out;
    }
    function solve(xy, dir, k, budget, tick = () => {}) {
      let n = xy.length / 2;
      if (n < 2) return n ? [0] : [];
      let X = new Float64Array(n), Y = new Float64Array(n), U = new Float64Array(n), V = new Float64Array(n);
      for (let i = 0; i < n; i++) { X[i] = xy[2 * i], Y[i] = xy[2 * i + 1]; let a = dir(X[i], Y[i]); U[i] = Math.cos(a), V[i] = Math.sin(a); }
      let k2 = k * k, aniso = k > 1.001;
      const cost = aniso ? (i, j) => {
        let dx = X[j] - X[i], dy = Y[j] - Y[i], s = U[i] * U[j] + V[i] * V[j] < 0 ? -1 : 1, tx = U[i] + s * U[j], ty = V[i] + s * V[j], tl = Math.hypot(tx, ty) || 1;
        tx /= tl, ty /= tl;
        let al = dx * tx + dy * ty, ac = dx * ty - dy * tx;
        return Math.sqrt(al * al + k2 * ac * ac);
      } : (i, j) => Math.hypot(X[j] - X[i], Y[j] - Y[i]);
      // spatial grid
      let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
      for (let i = 0; i < n; i++) X[i] < minX && (minX = X[i]), Y[i] < minY && (minY = Y[i]), X[i] > maxX && (maxX = X[i]), Y[i] > maxY && (maxY = Y[i]);
      let cs = Math.max(0.2, Math.sqrt((maxX - minX + 1) * (maxY - minY + 1) / n) * 1.5), gw = Math.ceil((maxX - minX) / cs) + 1, gh = Math.ceil((maxY - minY) / cs) + 1;
      let cellOf = (i) => Math.min(gh - 1, (Y[i] - minY) / cs | 0) * gw + Math.min(gw - 1, (X[i] - minX) / cs | 0);
      let head = new Int32Array(gw * gh + 1);
      for (let i = 0; i < n; i++) head[cellOf(i) + 1]++;
      for (let c = 0; c < gw * gh; c++) head[c + 1] += head[c];
      let items = new Int32Array(n), fill = head.slice(0, gw * gh);
      for (let i = 0; i < n; i++) items[fill[cellOf(i)]++] = i;
      // ring search around point i; visit(j) for every point in ring r (Chebyshev rings of cells)
      const ring = (i, r, visit) => {
        let cx = Math.min(gw - 1, (X[i] - minX) / cs | 0), cy = Math.min(gh - 1, (Y[i] - minY) / cs | 0);
        for (let y = cy - r; y <= cy + r; y++) {
          if (y < 0 || y >= gh) continue;
          let step = y === cy - r || y === cy + r ? 1 : 2 * r || 1;
          for (let x = cx - r; x <= cx + r; x += step) {
            if (x < 0 || x >= gw) continue;
            let c = y * gw + x;
            for (let q = head[c]; q < fill[c]; q++) visit(items[q]);
          }
        }
      };
      let maxR = Math.max(gw, gh);
      // greedy nearest neighbour (visited points are removed from their cells)
      let where = new Int32Array(n);
      for (let c = 0; c < gw * gh; c++) for (let q = head[c]; q < fill[c]; q++) where[items[q]] = q;
      const remove = (i) => { let c = cellOf(i), q = where[i], last = fill[c] - 1, j = items[last]; items[q] = j, where[j] = q, items[last] = i, where[i] = last, fill[c]--; };
      let start = 0;
      for (let i = 1; i < n; i++) X[i] + Y[i] < X[start] + Y[start] && (start = i);
      let T = new Int32Array(n), cur = start;
      remove(cur), T[0] = cur;
      for (let t = 1; t < n; t++) {
        let best = -1, bc = 1e18;
        for (let r = 0; r <= maxR; r++) {
          if (best >= 0 && (r - 1) * cs > bc) break;
          ring(cur, r, (j) => { let c = cost(cur, j); c < bc && (bc = c, best = j); });
        }
        remove(best), T[t] = best, cur = best;
        t % 4096 || tick(0.2 + 0.3 * t / n);
      }
      // restore cells for neighbour lists
      fill = head.slice(1, gw * gh + 1);
      let K = 8, NB = new Int32Array(n * K).fill(-1);
      for (let i = 0; i < n; i++) {
        let cand = [];
        for (let r = 0; r <= maxR; r++) {
          if (cand.length >= K && (r - 1) * cs > cand[K - 1][0]) break;
          ring(i, r, (j) => { j !== i && cand.push([cost(i, j), j]); });
          cand.length >= K && (cand.sort((a, b) => a[0] - b[0]), cand.length = Math.min(cand.length, 3 * K));
        }
        cand.sort((a, b) => a[0] - b[0]);
        for (let q = 0; q < Math.min(K, cand.length); q++) NB[i * K + q] = cand[q][1];
        i % 4096 || tick(0.5 + 0.1 * i / n);
      }
      // 2-opt on the closed cycle with don't-look bits
      let pos = new Int32Array(n);
      for (let t = 0; t < n; t++) pos[T[t]] = t;
      const succ = (i) => T[pos[i] + 1 === n ? 0 : pos[i] + 1], pred = (i) => T[pos[i] === 0 ? n - 1 : pos[i] - 1];
      const reverse = (a, b) => { // reverse the path from city a forward to city b
        let i = pos[a], j = pos[b], len = (j - i + n) % n + 1;
        if (2 * len > n) { let ii = (j + 1) % n, jj = (i - 1 + n) % n; i = ii, j = jj, len = n - len; }
        for (let s = 0; s < len >> 1; s++) {
          let p = (i + s) % n, q = (j - s + n) % n, cp = T[p], cq = T[q];
          T[p] = cq, pos[cq] = p, T[q] = cp, pos[cp] = q;
        }
      };
      let queue = Array.from(T), inQ = new Uint8Array(n).fill(1), t0 = Date.now(), it = 0;
      const push = (i) => { inQ[i] || (inQ[i] = 1, queue.push(i)); };
      for (let qi = 0; qi < queue.length; qi++) {
        if ((++it & 255) === 0) { let el = Date.now() - t0; if (el > budget) break; (it & 4095) || tick(0.6 + 0.4 * Math.max(Math.min(1, qi / queue.length), el / budget)); }
        let a = queue[qi];
        inQ[a] = 0;
        let improved = !1;
        for (let dirn = 0; dirn < 2 && !improved; dirn++) {
          let b = dirn ? pred(a) : succ(a), dab = cost(a, b);
          for (let q = 0; q < K; q++) {
            let c = NB[a * K + q];
            if (c < 0) break;
            let dac = cost(a, c);
            if (dac >= dab) break;
            let d = dirn ? pred(c) : succ(c);
            if (c === b || d === a) continue;
            let gain = dab + cost(c, d) - dac - cost(b, d);
            if (gain > 1e-9) {
              dirn ? reverse(a, d) : reverse(b, c);
              push(a), push(b), push(c), push(d), improved = !0;
              break;
            }
          }
        }
        improved && push(a);
        if (queue.length > 8 * n) { queue = queue.slice(qi + 1), qi = -1; }
      }
      // open the cycle at its longest hop
      let cut = 0, cl = -1;
      for (let t = 0; t < n; t++) { let a = T[t], b = T[(t + 1) % n], l = Math.hypot(X[b] - X[a], Y[b] - Y[a]); l > cl && (cl = l, cut = t); }
      let order = [];
      for (let s = 1; s <= n; s++) order.push(T[(cut + s) % n]);
      return order.map((i) => [X[i], Y[i]]);
    }
    // P: tour layout params. Ink model: a tour through dots spaced d lays about one hop (≈ d) per dot, so coverage c ≈ K·w/d.
    function draw({ sample, W, H, pen, index, P, dirAt, tick = () => {} }) {
      let w = Math.max(0.05, pen.width), rows = +P.place === 1, K = kOf(rows ? KR : KS, Math.max(1, +P.follow || 1)), dMin = K * w, dCap = Math.max(dMin * 1.5, +P.maxsep || 6), cCap = K * w / dCap, rand = rng(9301 + index * 7919);
      let rad = (x, y) => { let c = sample(Math.min(W - 1e-3, x), Math.min(H - 1e-3, y)); return c < 0.005 ? 0 : Math.min(dCap, Math.max(dMin, K * w / c)); };
      let keep = (x, y, u) => { let c = sample(Math.min(W - 1e-3, x), Math.min(H - 1e-3, y)); return c >= cCap || u < (c / cCap) * (c / cCap); };
      let xy;
      if (rows) {
        let lines = Stream.trace(dirAt, (x, y) => rad(x, y) || dCap, { W, H, sepMax: dCap, sepMin: dMin, step: 0.3, minLen: 0.5, test: 0.5 });
        xy = onLines(lines, rad, keep, rand);
      } else xy = stipple(rad, keep, W, H, dMin, rand);
      tick(0.2);
      let pts = solve(xy, dirAt, Math.max(1, +P.follow || 1), 2500, tick), segs = [], hop = +P.hop || 0;
      for (let i = 1; i < pts.length; i++) {
        let [ax, ay] = pts[i - 1], [bx, by] = pts[i];
        hop > 0 && Math.hypot(bx - ax, by - ay) > hop || segs.push([ax, ay, bx, by]);
      }
      return segs;
    }
    // Measured: ink laid per unit of K·w/d, by follow strength (tours that follow a direction take longer hops).
    const KS = [[1, 0.74], [2, 0.822], [3, 0.907], [4, 0.985], [6, 1.13]], KR = [[1, 0.885], [2, 1.02], [3, 1.075], [4, 1.105], [6, 1.15]];
    const kOf = (T, f) => { if (f <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (f <= T[i][0]) { let [a, ka] = T[i - 1], [b, kb] = T[i]; return ka + (kb - ka) * (f - a) / (b - a); } return T[T.length - 1][1]; };
    return { draw, solve, stipple };
  })();
