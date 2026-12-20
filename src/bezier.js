  // Cubic Bézier helpers: fitting a freehand stroke (Schneider, Graphics Gems 1990) and flattening for sampling.
  // A guide is a poly-Bézier: [p0, c1, c2, p1, c1, c2, p2, ...] (3n+1 points).
  var Bez = (() => {
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b) => [a[0] + b[0], a[1] + b[1]], mul = (a, s) => [a[0] * s, a[1] * s];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1], len = (a) => Math.hypot(a[0], a[1]), norm = (a) => { let l = len(a) || 1; return [a[0] / l, a[1] / l]; };
    function point(b, t) {
      let u = 1 - t;
      return [u * u * u * b[0][0] + 3 * u * u * t * b[1][0] + 3 * u * t * t * b[2][0] + t * t * t * b[3][0], u * u * u * b[0][1] + 3 * u * u * t * b[1][1] + 3 * u * t * t * b[2][1] + t * t * t * b[3][1]];
    }
    function deriv(b, t) {
      let u = 1 - t;
      return [3 * u * u * (b[1][0] - b[0][0]) + 6 * u * t * (b[2][0] - b[1][0]) + 3 * t * t * (b[3][0] - b[2][0]), 3 * u * u * (b[1][1] - b[0][1]) + 6 * u * t * (b[2][1] - b[1][1]) + 3 * t * t * (b[3][1] - b[2][1])];
    }
    function deriv2(b, t) {
      let u = 1 - t;
      return [6 * u * (b[2][0] - 2 * b[1][0] + b[0][0]) + 6 * t * (b[3][0] - 2 * b[2][0] + b[1][0]), 6 * u * (b[2][1] - 2 * b[1][1] + b[0][1]) + 6 * t * (b[3][1] - 2 * b[2][1] + b[1][1])];
    }
    function chord(P, a, b) {
      let u = [0];
      for (let i = a + 1; i <= b; i++) u.push(u[u.length - 1] + len(sub(P[i], P[i - 1])));
      let L = u[u.length - 1] || 1;
      return u.map((x) => x / L);
    }
    function generate(P, a, b, u, t1, t2) {
      let C = [[0, 0], [0, 0]], X = [0, 0], p0 = P[a], p3 = P[b];
      for (let i = 0; i <= b - a; i++) {
        let t = u[i], s = 1 - t, b1 = 3 * t * s * s, b2 = 3 * t * t * s, A1 = mul(t1, b1), A2 = mul(t2, b2);
        C[0][0] += dot(A1, A1), C[0][1] += dot(A1, A2), C[1][1] += dot(A2, A2);
        let tmp = sub(P[a + i], add(mul(p0, s * s * s + b1), mul(p3, b2 + t * t * t)));
        X[0] += dot(A1, tmp), X[1] += dot(A2, tmp);
      }
      C[1][0] = C[0][1];
      let det = C[0][0] * C[1][1] - C[1][0] * C[0][1], a1 = det ? (X[0] * C[1][1] - X[1] * C[0][1]) / det : 0, a2 = det ? (C[0][0] * X[1] - C[1][0] * X[0]) / det : 0, seg = len(sub(p3, p0)), eps = 1e-6 * seg;
      if (a1 < eps || a2 < eps) a1 = a2 = seg / 3;
      return [p0, add(p0, mul(t1, a1)), add(p3, mul(t2, a2)), p3];
    }
    function maxErr(P, a, b, bz, u) {
      let m = 0, at = (a + b) >> 1;
      for (let i = a + 1; i < b; i++) { let d = len(sub(point(bz, u[i - a]), P[i])); d > m && (m = d, at = i); }
      return [m, at];
    }
    function reparam(P, a, b, u, bz) {
      return u.map((t, i) => {
        let d = sub(point(bz, t), P[a + i]), q1 = deriv(bz, t), q2 = deriv2(bz, t), den = dot(q1, q1) + dot(d, q2);
        return den ? Math.min(1, Math.max(0, t - dot(d, q1) / den)) : t;
      });
    }
    function fitCubic(P, a, b, t1, t2, err, out) {
      if (b - a === 1) { let d = len(sub(P[b], P[a])) / 3; out.push([P[a], add(P[a], mul(t1, d)), add(P[b], mul(t2, d)), P[b]]); return; }
      let u = chord(P, a, b), bz = generate(P, a, b, u, t1, t2), [e, split] = maxErr(P, a, b, bz, u);
      if (e < err) { out.push(bz); return; }
      if (e < err * 4) for (let k = 0; k < 4; k++) {
        u = reparam(P, a, b, u, bz), bz = generate(P, a, b, u, t1, t2), [e, split] = maxErr(P, a, b, bz, u);
        if (e < err) { out.push(bz); return; }
      }
      let tc = norm(sub(P[split - 1], P[split + 1]));
      fitCubic(P, a, split, t1, tc, err, out), fitCubic(P, split, b, mul(tc, -1), t2, err, out);
    }
    // Freehand points -> poly-Bézier control list, or null if the stroke is too short.
    function fit(raw, err) {
      let P = [];
      for (let p of raw) (!P.length || len(sub(p, P[P.length - 1])) > err * 0.25) && P.push(p);
      if (P.length < 2) return null;
      let n = P.length - 1, out = [];
      fitCubic(P, 0, n, norm(sub(P[Math.min(n, 2)], P[0])), norm(sub(P[Math.max(0, n - 2)], P[n])), err, out);
      let pts = [out[0][0]];
      for (let s of out) pts.push(s[1], s[2], s[3]);
      return pts;
    }
    // Sample a poly-Bézier: [[x, y, tangentAngleRad], ...], about `per` samples per segment.
    function flatten(pts, per = 24) {
      let out = [];
      for (let i = 0; i + 3 < pts.length; i += 3) {
        let b = [pts[i], pts[i + 1], pts[i + 2], pts[i + 3]];
        for (let k = i ? 1 : 0; k <= per; k++) { let t = k / per, p = point(b, t), d = deriv(b, t); out.push([p[0], p[1], Math.atan2(d[1], d[0])]); }
      }
      return out;
    }
    const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    // Nearest point on a poly-Bézier: { seg (index of its first point), t, d }.
    function nearest(pts, p) {
      let best = { seg: 0, t: 0, d: 1e18 };
      for (let i = 0; i + 3 < pts.length; i += 3) {
        let b = [pts[i], pts[i + 1], pts[i + 2], pts[i + 3]], bt = 0, bd = 1e18;
        for (let k = 0; k <= 64; k++) { let t = k / 64, d = len(sub(point(b, t), p)); d < bd && (bd = d, bt = t); }
        for (let h = 1 / 128; h > 1e-5; h /= 2) for (let t of [bt - h, bt + h]) if (t >= 0 && t <= 1) { let d = len(sub(point(b, t), p)); d < bd && (bd = d, bt = t); }
        bd < best.d && (best = { seg: i, t: bt, d: bd });
      }
      return best;
    }
    // Add an anchor at parameter t of the segment starting at index i (de Casteljau: the shape is unchanged).
    function split(pts, i, t) {
      let [p0, c1, c2, p3] = pts.slice(i, i + 4), a = lerp(p0, c1, t), b = lerp(c1, c2, t), c = lerp(c2, p3, t), d = lerp(a, b, t), e = lerp(b, c, t), m = lerp(d, e, t);
      return [...pts.slice(0, i), p0, a, d, m, e, c, p3, ...pts.slice(i + 4)];
    }
    // Remove the anchor at index k (multiple of 3). Inner anchor: the two segments are refitted as one, keeping the outer tangents.
    // End anchor: its segment is dropped. Returns null when nothing would be left.
    function removeAnchor(pts, k) {
      let n = (pts.length - 1) / 3;
      if (n <= 1) return null;
      if (k === 0) return pts.slice(3);
      if (k === pts.length - 1) return pts.slice(0, -3);
      let S = [];
      for (let s of [k - 3, k]) { let b = pts.slice(s, s + 4); for (let j = s === k - 3 ? 0 : 1; j <= 32; j++) S.push(point(b, j / 32)); }
      let p0 = pts[k - 3], p3 = pts[k + 3], t1 = norm(sub(len(sub(pts[k - 2], p0)) > 1e-9 ? pts[k - 2] : pts[k - 1], p0)), t2 = norm(sub(len(sub(pts[k + 2], p3)) > 1e-9 ? pts[k + 2] : pts[k + 1], p3));
      let m = S.length - 1, u = chord(S, 0, m), bz = generate(S, 0, m, u, t1, t2);
      for (let it = 0; it < 6; it++) u = reparam(S, 0, m, u, bz), bz = generate(S, 0, m, u, t1, t2);
      return [...pts.slice(0, k - 3), ...bz, ...pts.slice(k + 4)];
    }
    return { fit, flatten, point, nearest, split, removeAnchor };
  })();
