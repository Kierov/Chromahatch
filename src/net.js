  // Region net: junction points and the curves between them. Points may join any number of curves.
  // net = { pts: [[u, v]], edges: [{ a, b, p: [[u, v], ...] }] } in image-normalised units; p is a poly-Bézier,
  // p[0] sits on pts[a] and p[last] on pts[b]. Regions are whatever the curves enclose (found on a raster, so
  // crossings without a junction still split regions).
  var Net = (() => {
    // Raster labels (w x h): curve pixels are boundaries, the rest is split into 4-connected regions,
    // regions smaller than minPx are dropped, then boundary pixels join a neighbouring region.
    function labels(net, w, h, minPx = 8) {
      let B = new Uint8Array(w * h);
      for (let e of net.edges || []) {
        let F = Bez.flatten(e.p.map(([u, v]) => [u * w, v * h]), 24);
        for (let i = 1; i < F.length; i++) {
          let [x0, y0] = F[i - 1], [x1, y1] = F[i], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
          for (let k = 0; k <= n; k++) {
            let x = Math.round(x0 + (x1 - x0) * k / n), y = Math.round(y0 + (y1 - y0) * k / n);
            x >= 0 && y >= 0 && x < w && y < h && (B[y * w + x] = 1);
          }
        }
      }
      let L = new Int32Array(w * h).fill(-1), n = 0, stack = new Int32Array(w * h), sizes = [];
      for (let s = 0; s < w * h; s++) {
        if (B[s] || L[s] >= 0) continue;
        let top = 0, cnt = 0;
        stack[top++] = s, L[s] = n;
        while (top) {
          let i = stack[--top], x = i % w;
          cnt++;
          for (let j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) j >= 0 && j < w * h && !B[j] && L[j] < 0 && (L[j] = n, stack[top++] = j);
        }
        sizes.push(cnt), n++;
      }
      // drop specks (curves crossing very close together), then grow regions over boundary pixels
      for (let i = 0; i < w * h; i++) L[i] >= 0 && sizes[L[i]] < minPx && (L[i] = -1);
      let q = [];
      for (let i = 0; i < w * h; i++) if (L[i] < 0) { let x = i % w; for (let j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && L[j] >= 0) { q.push(i); break; } }
      for (let qi = 0; qi < q.length; qi++) {
        let i = q[qi];
        if (L[i] >= 0) continue;
        let x = i % w, best = -1;
        for (let j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) j >= 0 && j < w * h && (L[j] >= 0 ? best < 0 && (best = L[j]) : q.push(j));
        best >= 0 ? L[i] = best : q.push(i);
        if (q.length > 8 * w * h) break;
      }
      let remap = new Int32Array(n).fill(-1), m = 0;
      for (let i = 0; i < w * h; i++) { let l = L[i]; l < 0 ? L[i] = 0 : (remap[l] < 0 && (remap[l] = m++), L[i] = remap[l]); }
      return { labels: L, n: Math.max(1, m) };
    }
    // Pixels within gap/2 of a region border (gap in px); returns a mask.
    function gapMask(L, w, h, gapPx) {
      let r = gapPx / 2, M = new Uint8Array(w * h);
      if (r <= 0) return M;
      let D = new Float32Array(w * h).fill(1e9), q = [];
      for (let i = 0; i < w * h; i++) { let x = i % w; if (x < w - 1 && L[i] !== L[i + 1] || i + w < w * h && L[i] !== L[i + w] || x > 0 && L[i] !== L[i - 1] || i >= w && L[i] !== L[i - w]) D[i] = 0.5, q.push(i); }
      for (let qi = 0; qi < q.length; qi++) {
        let i = q[qi], x = i % w;
        if (D[i] >= r) continue;
        for (let j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) j >= 0 && j < w * h && D[j] > D[i] + 1 && (D[j] = D[i] + 1, q.push(j));
      }
      for (let i = 0; i < w * h; i++) M[i] = D[i] < r ? 1 : 0;
      return M;
    }
    // Curves as plot segments (mm).
    function segments(net, W, H, passes = 1) {
      let out = [];
      for (let e of net.edges || []) {
        let F = Bez.flatten(e.p.map(([u, v]) => [u * W, v * H]), 24), run = [];
        for (let i = 1; i < F.length; i++) run.push([F[i - 1][0], F[i - 1][1], F[i][0], F[i][1]]);
        run = run.filter((s) => Math.max(s[0], s[2]) >= 0 && Math.min(s[0], s[2]) <= W && Math.max(s[1], s[3]) >= 0 && Math.min(s[1], s[3]) <= H)
          .map(([a, b, c, d]) => [Math.min(W, Math.max(0, a)), Math.min(H, Math.max(0, b)), Math.min(W, Math.max(0, c)), Math.min(H, Math.max(0, d))]);
        for (let k = 0; k < passes; k++) out.push(...(k % 2 ? run.slice().reverse().map(([a, b, c, d]) => [c, d, a, b]) : run));
      }
      return out;
    }
    // ---- mosaics ----
    const rng = (seed) => { let s = seed >>> 0 || 1; return () => (s ^= s << 13, s ^= s >>> 17, s ^= s << 5, (s >>> 0) / 4294967296); };
    // shape: squares | hexagons | triangles | bricks; size mm (cell width); jitter and bend 0..1
    function mosaic(shape, size, jitter, bend, W, H, seed = 7) {
      let s = Math.max(2, size), P = [], key = new Map(), E = new Set(), edges = [];
      const pt = (x, y) => { let k = Math.round(x * 64) + "," + Math.round(y * 64); if (!key.has(k)) key.set(k, P.length), P.push([x, y]); return key.get(k); };
      const ed = (x0, y0, x1, y1) => { let a = pt(x0, y0), b = pt(x1, y1); if (a === b) return; let k = a < b ? a + "_" + b : b + "_" + a; E.has(k) || (E.add(k), edges.push([a, b])); };
      let m = s * 1.5;
      if (shape === "hexagons") {
        let R = s / Math.sqrt(3), dy = s * Math.sqrt(3) / 2;
        for (let r = -1, y = -dy; y < H + 2 * dy; y += dy, r++) for (let x = (r & 1 ? s / 2 : 0) - s; x < W + 2 * s; x += s) {
          let v = [];
          for (let k = 0; k < 6; k++) { let a = Math.PI / 6 + k * Math.PI / 3; v.push([x + R * Math.cos(a), y + R * Math.sin(a)]); }
          for (let k = 0; k < 6; k++) ed(...v[k], ...v[(k + 1) % 6]);
        }
      } else if (shape === "triangles") {
        let dy = s * Math.sqrt(3) / 2;
        for (let r = -1, y = -dy; y < H + 2 * dy; y += dy, r++) for (let x = (r & 1 ? s / 2 : 0) - s; x < W + 2 * s; x += s) {
          ed(x, y, x + s, y), ed(x, y, x + s / 2, y + dy), ed(x + s, y, x + s / 2, y + dy);
        }
      } else if (shape === "bricks") {
        let hh = s / 2;
        for (let r = -1, y = -hh; y < H + 2 * hh; y += hh, r++) {
          for (let x = -s; x < W + 2 * s; x += s / 2) ed(x, y, x + s / 2, y);
          for (let x = (r & 1 ? s / 2 : 0) - s; x < W + 2 * s; x += s) ed(x, y, x, y + hh);
        }
      } else for (let y = -s; y < H + 2 * s; y += s) for (let x = -s; x < W + 2 * s; x += s) ed(x, y, x + s, y), ed(x, y, x, y + s);
      let rand = rng(seed + Math.round(s * 10)), J = P.map(([x, y]) => [x + (rand() - 0.5) * jitter * s * 0.6, y + (rand() - 0.5) * jitter * s * 0.6]);
      let inside = (x, y) => x > -m && y > -m && x < W + m && y < H + m;
      let keep = edges.filter(([a, b]) => inside(...J[a]) || inside(...J[b])), used = new Map(), pts = [];
      const id = (a) => (used.has(a) || (used.set(a, pts.length), pts.push([J[a][0] / W, J[a][1] / H])), used.get(a));
      let out = keep.map(([a, b]) => {
        let [x0, y0] = J[a], [x1, y1] = J[b], dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, b1 = (rand() - 0.5) * bend * L * 0.6, b2 = (rand() - 0.5) * bend * L * 0.6;
        let p = [[x0, y0], [x0 + dx / 3 + nx * b1, y0 + dy / 3 + ny * b1], [x0 + 2 * dx / 3 + nx * b2, y0 + 2 * dy / 3 + ny * b2], [x1, y1]].map(([x, y]) => [x / W, y / H]);
        return { a: id(a), b: id(b), p };
      });
      return { pts, edges: out };
    }
    // ---- Gradient Vector Flow (Xu & Prince 1998) ----
    // Edge map f = smoothed gradient magnitude of lightness, scaled 0..1. GVF (u, v) minimises
    // mu*|grad u|^2 + |grad f|^2 * |u - fx|^2: near edges it equals grad f, elsewhere it is diffused from them,
    // so every point "feels" the nearest strong edge.
    function gvf(rgba, w, h, iters = 160, mu = 0.2) {
      let N = w * h, Y = new Float32Array(N);
      for (let i = 0; i < N; i++) Y[i] = 0.299 * rgba[4 * i] + 0.587 * rgba[4 * i + 1] + 0.114 * rgba[4 * i + 2];
      let blur = (A) => {
        let T = new Float32Array(N), O = new Float32Array(N);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let i = y * w + x; T[i] = (A[i - (x > 0)] + 2 * A[i] + A[i + (x < w - 1)]) / 4; }
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let i = y * w + x; O[i] = (T[i - (y > 0) * w] + 2 * T[i] + T[i + (y < h - 1) * w]) / 4; }
        return O;
      };
      Y = blur(blur(Y));
      let f = new Float32Array(N);
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        let i = y * w + x, gx = Y[i - w + 1] + 2 * Y[i + 1] + Y[i + w + 1] - Y[i - w - 1] - 2 * Y[i - 1] - Y[i + w - 1], gy = Y[i + w - 1] + 2 * Y[i + w] + Y[i + w + 1] - Y[i - w - 1] - 2 * Y[i - w] - Y[i - w + 1];
        f[i] = Math.hypot(gx, gy);
      }
      let srt = Float32Array.from(f).sort(), top = srt[Math.floor(N * 0.98)] || 1;
      for (let i = 0; i < N; i++) f[i] = Math.min(1, f[i] / top);
      f = blur(f);
      let fx = new Float32Array(N), fy = new Float32Array(N), b = new Float32Array(N);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let i = y * w + x;
        fx[i] = ((x < w - 1 ? f[i + 1] : f[i]) - (x > 0 ? f[i - 1] : f[i])) / 2, fy[i] = ((y < h - 1 ? f[i + w] : f[i]) - (y > 0 ? f[i - w] : f[i])) / 2, b[i] = fx[i] * fx[i] + fy[i] * fy[i];
      }
      let u = Float32Array.from(fx), v = Float32Array.from(fy), u2 = new Float32Array(N), v2 = new Float32Array(N);
      for (let it = 0; it < iters; it++) {
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          let i = y * w + x, l = x > 0 ? i - 1 : i, r = x < w - 1 ? i + 1 : i, t = y > 0 ? i - w : i, d = y < h - 1 ? i + w : i;
          u2[i] = u[i] + mu * (u[l] + u[r] + u[t] + u[d] - 4 * u[i]) - b[i] * (u[i] - fx[i]);
          v2[i] = v[i] + mu * (v[l] + v[r] + v[t] + v[d] - 4 * v[i]) - b[i] * (v[i] - fy[i]);
        }
        let t = u; u = u2, u2 = t, t = v, v = v2, v2 = t;
      }
      return { u, v, f, w, h };
    }
    // ---- snake on the net ----
    // Working form: junction coordinates J (px) and, per curve, its inner sample points (px). Junctions outside
    // the image stay put.
    function snakeStart(net, w, h, spacing = 3) {
      let J = net.pts.map(([u, v]) => [u * w, v * h]), chains = net.edges.map((e) => {
        let F = Bez.flatten(e.p.map(([u, v]) => [u * w, v * h]), 32).map((q) => [q[0], q[1]]);
        let q = resample(F, spacing).slice(1, -1);
        return { a: e.a, b: e.b, q, n: q.length };
      });
      return { J, chains, w, h, spacing, steps: 0 };
    }
    function resampleN(F, n) {
      let L = [0];
      for (let i = 1; i < F.length; i++) L.push(L[i - 1] + Math.hypot(F[i][0] - F[i - 1][0], F[i][1] - F[i - 1][1]));
      let T = L[L.length - 1], out = [], j = 1;
      for (let k = 0; k < n; k++) {
        let d = n > 1 ? T * k / (n - 1) : 0;
        for (; j < F.length - 1 && L[j] < d; j++);
        let t = L[j] - L[j - 1] > 1e-9 ? (d - L[j - 1]) / (L[j] - L[j - 1]) : 0;
        out.push([F[j - 1][0] + (F[j][0] - F[j - 1][0]) * t, F[j - 1][1] + (F[j][1] - F[j - 1][1]) * t]);
      }
      return out;
    }
    function resample(F, sp) {
      let out = [F[0]], acc = 0;
      for (let i = 1; i < F.length; i++) {
        let [x0, y0] = F[i - 1], [x1, y1] = F[i], L = Math.hypot(x1 - x0, y1 - y0), t = 0;
        for (; acc + L * (1 - t) >= sp;) { let need = sp - acc; t += need / L; out.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]), acc = 0; }
        acc += L * (1 - t);
      }
      let last = F[F.length - 1], pl = out[out.length - 1];
      return Math.hypot(last[0] - pl[0], last[1] - pl[1]) < sp * 0.4 && out.length > 1 ? (out[out.length - 1] = last, out) : (out.push(last), out);
    }
    // One step: each point moves along the normalised GVF (strength px per step, damped where the field is weak)
    // plus a pull towards the middle of its neighbours (alpha) that keeps curves smooth and evenly spaced.
    function snakeStep(S, G, strength = 0.5, alpha = 0.25) {
      let { w, h } = S, at = (x, y) => {
        let xi = Math.min(w - 1, Math.max(0, x | 0)), yi = Math.min(h - 1, Math.max(0, y | 0)), i = yi * w + xi, fu = G.u[i], fv = G.v[i], m = Math.hypot(fu, fv);
        return m < 1e-6 ? [0, 0] : [fu / m * strength * (m / (m + 0.004)), fv / m * strength * (m / (m + 0.004))];
      }, inImg = (x, y) => x >= 0 && y >= 0 && x <= w - 1 && y <= h - 1;
      let sum = S.J.map(() => [0, 0, 0]);
      for (let c of S.chains) {
        let A = S.J[c.a], B = S.J[c.b], first = c.q.length ? c.q[0] : B, last = c.q.length ? c.q[c.q.length - 1] : A;
        sum[c.a][0] += first[0], sum[c.a][1] += first[1], sum[c.a][2]++, sum[c.b][0] += last[0], sum[c.b][1] += last[1], sum[c.b][2]++;
        let Q = c.q, nQ = Q.map((p, k) => {
          if (!inImg(p[0], p[1])) return p;
          let prev = k ? Q[k - 1] : A, next = k < Q.length - 1 ? Q[k + 1] : B, [fx, fy] = at(p[0], p[1]);
          return [p[0] + fx + alpha * ((prev[0] + next[0]) / 2 - p[0]), p[1] + fy + alpha * ((prev[1] + next[1]) / 2 - p[1])];
        });
        c.q = nQ;
      }
      S.J = S.J.map((p, j) => {
        // junctions outside the picture or on its border stay where they are, so the frame stays put
        if (!inImg(p[0], p[1]) || !sum[j][2] || p[0] <= 0.5 || p[1] <= 0.5 || p[0] >= w - 1.5 || p[1] >= h - 1.5) return p;
        let [fx, fy] = at(p[0], p[1]), mx = sum[j][0] / sum[j][2], my = sum[j][1] / sum[j][2], k = sum[j][2] >= 3 ? alpha * 0.3 : alpha;
        let x = p[0] + fx + k * (mx - p[0]), y = p[1] + fy + k * (my - p[1]);
        return [Math.min(w - 1, Math.max(0, x)), Math.min(h - 1, Math.max(0, y))];
      });
      // keep each line's point count fixed (even spacing along it), so the neighbour pull acts as elastic tension
      if (++S.steps % 8 === 0) for (let c of S.chains) c.q = resampleN([S.J[c.a], ...c.q, S.J[c.b]], c.n + 2).slice(1, -1);
      return S;
    }
    // Back to curves: each chain is fitted with Béziers (tolerance px), end points pinned to the junctions.
    function snakeEnd(S, net, tol = 0.8) {
      let { w, h } = S, pts = S.J.map(([x, y]) => [x / w, y / h]), edges = S.chains.map((c) => {
        let poly = [S.J[c.a], ...c.q, S.J[c.b]], fit = poly.length > 2 ? Bez.fit(poly, tol) : null;
        fit && fit.length >= 4 || (fit = [poly[0], [poly[0][0] + (poly[poly.length - 1][0] - poly[0][0]) / 3, poly[0][1] + (poly[poly.length - 1][1] - poly[0][1]) / 3], [poly[0][0] + 2 * (poly[poly.length - 1][0] - poly[0][0]) / 3, poly[0][1] + 2 * (poly[poly.length - 1][1] - poly[0][1]) / 3], poly[poly.length - 1]]);
        fit[0] = S.J[c.a], fit[fit.length - 1] = S.J[c.b];
        return { a: c.a, b: c.b, p: fit.map(([x, y]) => [x / w, y / h]) };
      });
      return { pts, edges };
    }
    return { labels, gapMask, segments, mosaic, gvf, snakeStart, snakeStep, snakeEnd };
  })();
