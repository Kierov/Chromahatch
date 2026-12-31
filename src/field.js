  // Direction field: per-pixel edge structure (structure tensor) grouped into patches (SLIC superpixels).
  // Angles are in degrees, image/mm space, y down, same convention as Core.hatch: 0° = +x, 90° = +y.
  var Field = (() => {
    function labPlanes(rgba, w, h) {
      let N = w * h, L = new Float32Array(N), A = new Float32Array(N), B = new Float32Array(N), o = [0, 0, 0], LUT = core_default.LUT;
      for (let p = 0; p < N; p++) {
        core_default.oklab(LUT[rgba[p * 4]], LUT[rgba[p * 4 + 1]], LUT[rgba[p * 4 + 2]], o);
        L[p] = o[0], A[p] = o[1], B[p] = o[2];
      }
      return [L, A, B];
    }
    function boxBlur(src, w, h, r) {
      if (r < 1) return src;
      let tmp = new Float32Array(w * h), out = new Float32Array(w * h);
      for (let y = 0; y < h; y++) {
        let row = y * w, s = 0, n = 0;
        for (let x = -r; x < w + r; x++) {
          let a = x + r, b = x - r - 1;
          a < w && a >= 0 && (s += src[row + a], n++), b >= 0 && b < w && (s -= src[row + b], n--);
          x >= 0 && x < w && (tmp[row + x] = s / n);
        }
      }
      for (let x = 0; x < w; x++) {
        let s = 0, n = 0;
        for (let y = -r; y < h + r; y++) {
          let a = y + r, b = y - r - 1;
          a < h && a >= 0 && (s += tmp[a * w + x], n++), b >= 0 && b < h && (s -= tmp[b * w + x], n--);
          y >= 0 && y < h && (out[y * w + x] = s / n);
        }
      }
      return out;
    }
    // Multichannel structure tensor (Di Zenzo): sum over L, a, b of gradient outer products, then smoothed.
    function tensor(planes, w, h, r) {
      let N = w * h, xx = new Float32Array(N), xy = new Float32Array(N), yy = new Float32Array(N);
      for (let c = 0; c < planes.length; c++) {
        let P = planes[c], k = c === 0 ? 1 : 1.5;
        for (let y = 0; y < h; y++) {
          let y0 = Math.max(0, y - 1) * w, y1 = y * w, y2 = Math.min(h - 1, y + 1) * w;
          for (let x = 0; x < w; x++) {
            let x0 = Math.max(0, x - 1), x2 = Math.min(w - 1, x + 1);
            let gx = P[y0 + x2] + 2 * P[y1 + x2] + P[y2 + x2] - P[y0 + x0] - 2 * P[y1 + x0] - P[y2 + x0];
            let gy = P[y2 + x0] + 2 * P[y2 + x] + P[y2 + x2] - P[y0 + x0] - 2 * P[y0 + x] - P[y0 + x2];
            gx *= k, gy *= k;
            let i = y1 + x;
            xx[i] += gx * gx, xy[i] += gx * gy, yy[i] += gy * gy;
          }
        }
      }
      for (let pass = 0; pass < 2; pass++) xx = boxBlur(xx, w, h, r), xy = boxBlur(xy, w, h, r), yy = boxBlur(yy, w, h, r);
      return { xx, xy, yy };
    }
    // SLIC superpixels on Oklab. step = target patch size in px, m = compactness (higher = rounder, lower = hugs edges).
    function slic(planes, w, h, step, m, iters = 8) {
      let [L, A, B] = planes, N = w * h, S = Math.max(2, step), C = [];
      for (let y = S / 2; y < h; y += S) for (let x = S / 2; x < w; x += S) {
        let xi = Math.min(w - 1, x | 0), yi = Math.min(h - 1, y | 0), i = yi * w + xi;
        C.push([L[i], A[i], B[i], xi, yi]);
      }
      let K = C.length, lab = new Int32Array(N).fill(-1), dist = new Float32Array(N), q = (m / S) ** 2;
      for (let it = 0; it < iters; it++) {
        dist.fill(1e30);
        for (let k = 0; k < K; k++) {
          let [cl, ca, cb, cx, cy] = C[k], xa = Math.max(0, Math.floor(cx - S)), xb = Math.min(w - 1, Math.ceil(cx + S)), ya = Math.max(0, Math.floor(cy - S)), yb = Math.min(h - 1, Math.ceil(cy + S));
          for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
            let i = y * w + x, dl = L[i] - cl, da = A[i] - ca, db = B[i] - cb, dx = x - cx, dy = y - cy;
            let d = dl * dl + da * da + db * db + q * (dx * dx + dy * dy);
            d < dist[i] && (dist[i] = d, lab[i] = k);
          }
        }
        let acc = new Float64Array(K * 6);
        for (let i = 0; i < N; i++) {
          let k = lab[i];
          if (k < 0) continue;
          let o = k * 6;
          acc[o] += L[i], acc[o + 1] += A[i], acc[o + 2] += B[i], acc[o + 3] += i % w, acc[o + 4] += i / w | 0, acc[o + 5]++;
        }
        for (let k = 0; k < K; k++) {
          let o = k * 6, n = acc[o + 5];
          n > 0 && (C[k] = [acc[o] / n, acc[o + 1] / n, acc[o + 2] / n, acc[o + 3] / n, acc[o + 4] / n]);
        }
      }
      // Connectivity: relabel connected components; tiny fragments join a neighbour.
      let out = new Int32Array(N).fill(-1), n = 0, stack = new Int32Array(N), minSz = Math.max(4, S * S / 6 | 0), comp = [];
      for (let s = 0; s < N; s++) {
        if (out[s] >= 0) continue;
        let k = lab[s], top = 0, members = [s], adj = -1;
        out[s] = n, stack[top++] = s;
        while (top) {
          let i = stack[--top], x = i % w, y = i / w | 0;
          for (let j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) {
            if (j < 0) continue;
            if (lab[j] === k && out[j] < 0) out[j] = n, stack[top++] = j, members.push(j);
            else if (out[j] >= 0 && out[j] !== n) adj = out[j];
          }
        }
        if (members.length < minSz && adj >= 0) { for (let i of members) out[i] = adj; comp[adj] += members.length; }
        else comp[n] = members.length, n++;
      }
      return { labels: out, n };
    }
    // Average a fill value (doubled-angle vector) into flat patches from their neighbours.
    function adjacency(labels, w, h, n) {
      let set = Array.from({ length: n }, () => new Set());
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let i = y * w + x, a = labels[i];
        if (x < w - 1 && labels[i + 1] !== a) set[a].add(labels[i + 1]), set[labels[i + 1]].add(a);
        if (y < h - 1 && labels[i + w] !== a) set[a].add(labels[i + w]), set[labels[i + w]].add(a);
      }
      return set.map((s) => [...s]);
    }
    const dang = (a, b) => { let d = Math.abs(a - b) % 180; return d > 90 ? 180 - d : d; };
    // opts: { sizePx, compact, group (deg), snap (deg, 0 = free), across (bool), flat ('fill'|'base'), base (deg) }
    function patchField(rgba, w, h, o) {
      let planes = labPlanes(rgba, w, h), T = tensor(planes, w, h, Math.max(1, Math.round(o.sizePx / 6))), sp = o.labels ? { labels: o.labels, n: o.n } : slic(planes, w, h, o.sizePx, o.compact), { labels, n } = sp;
      let sxx = new Float64Array(n), sxy = new Float64Array(n), syy = new Float64Array(n), cnt = new Float64Array(n), cx = new Float64Array(n), cy = new Float64Array(n);
      for (let i = 0; i < w * h; i++) {
        let k = labels[i];
        sxx[k] += T.xx[i], sxy[k] += T.xy[i], syy[k] += T.yy[i], cnt[k]++, cx[k] += i % w, cy[k] += i / w | 0;
      }
      // Per patch: doubled-angle vector of the edge tangent, weighted by edge energy * coherence.
      let vx = new Float64Array(n), vy = new Float64Array(n), wt = new Float64Array(n), energy = [];
      for (let k = 0; k < n; k++) {
        let a = sxx[k] / cnt[k], b = sxy[k] / cnt[k], c = syy[k] / cnt[k], tr = a + c, coh = tr > 1e-12 ? Math.sqrt((a - c) ** 2 + 4 * b * b) / tr : 0;
        // gradient doubled angle = atan2(2b, a-c); tangent = gradient + 90° -> doubled + 180° -> negate the vector
        let g = Math.atan2(2 * b, a - c);
        vx[k] = -Math.cos(g), vy[k] = -Math.sin(g), wt[k] = tr * coh, energy.push(tr * coh), cx[k] /= cnt[k], cy[k] /= cnt[k];
      }
      let sorted = energy.slice().sort((p, q2) => p - q2), med = sorted[sorted.length >> 1] || 0, weak = (k) => wt[k] < 0.25 * med || wt[k] <= 1e-9;
      let adj = adjacency(labels, w, h, n), ang = new Float64Array(n), known = new Uint8Array(n), bx = Math.cos(o.base * Math.PI / 90), by = Math.sin(o.base * Math.PI / 90);
      for (let k = 0; k < n; k++) if (!weak(k)) known[k] = 1, ang[k] = Math.atan2(vy[k], vx[k]);
      if (o.flat === "base") { for (let k = 0; k < n; k++) known[k] || (vx[k] = bx, vy[k] = by, ang[k] = Math.atan2(by, bx), known[k] = 1); }
      else {
        for (let round = 0; round < 200; round++) {
          let changed = 0, next = [];
          for (let k = 0; k < n; k++) {
            if (known[k]) continue;
            let sx = 0, sy = 0;
            for (let j of adj[k]) known[j] && (sx += Math.cos(ang[j]) * (wt[j] + 1e-9), sy += Math.sin(ang[j]) * (wt[j] + 1e-9));
            (sx || sy) && next.push([k, Math.atan2(sy, sx)]);
          }
          for (let [k, a] of next) ang[k] = a, known[k] = 1, vx[k] = Math.cos(a), vy[k] = Math.sin(a), changed++;
          if (!changed) break;
        }
        for (let k = 0; k < n; k++) known[k] || (ang[k] = Math.atan2(by, bx), vx[k] = bx, vy[k] = by);
      }
      // Hand-drawn guides (o.guides: arrays of [x, y, tangent] samples in px). Each patch centre takes the guide direction,
      // weighted by distance, and blends it in by strength: 1 near a guide, fading over o.reach px.
      // gmode 1: blend by strength; 2: blend only as far as edges are weak; 3: guides decide everywhere.
      if (o.gmode && o.guides && o.guides.length) {
        let R = Math.max(1, o.reach);
        for (let k = 0; k < n; k++) {
          let sx = 0, sy = 0, strength = 0;
          for (let G of o.guides) {
            let best = 1e18, th = 0;
            for (let q of G) { let d = (q[0] - cx[k]) ** 2 + (q[1] - cy[k]) ** 2; d < best && (best = d, th = q[2]); }
            let d = Math.sqrt(best) / R, w = 1 / (1 + d ** 4);
            sx += w * Math.cos(2 * th), sy += w * Math.sin(2 * th), strength = Math.max(strength, Math.exp(-d * d));
          }
          let ga = Math.atan2(sy, sx), conf = Math.min(1, wt[k] / (med + 1e-12)), st = o.gmode === 3 ? 1 : o.gmode === 2 ? strength * (1 - conf) : strength;
          if (st <= 0.001) continue;
          let bx2 = Math.cos(ang[k]) * (1 - st) + Math.cos(ga) * st, by2 = Math.sin(ang[k]) * (1 - st) + Math.sin(ga) * st;
          ang[k] = Math.atan2(by2, bx2), wt[k] = Math.max(wt[k], st * med);
        }
      }
      // Grouping: merge neighbours whose directions differ by less than o.group degrees (greedy, closest first).
      let parent = Int32Array.from({ length: n }, (_, i) => i), find = (i) => { for (; parent[i] !== i; i = parent[i] = parent[parent[i]]); return i; };
      let gx = new Float64Array(n), gy = new Float64Array(n), gw = new Float64Array(n), deg = (k) => (Math.atan2(gy[k], gx[k]) * 90 / Math.PI + 180) % 180;
      for (let k = 0; k < n; k++) { let m = Math.max(wt[k], 0.05 * med + 1e-12) * cnt[k]; gx[k] = Math.cos(ang[k]) * m, gy[k] = Math.sin(ang[k]) * m, gw[k] = cnt[k]; }
      if (o.group > 0 && !o.labels) {
        let pairs = [];
        for (let k = 0; k < n; k++) for (let j of adj[k]) j > k && pairs.push([dang(deg(k), deg(j)), k, j]);
        pairs.sort((p, q2) => p[0] - q2[0]);
        for (let [d0, a, b] of pairs) {
          if (d0 >= o.group) break;
          let ra = find(a), rb = find(b);
          if (ra === rb || dang(deg(ra), deg(rb)) >= o.group) continue;
          parent[rb] = ra, gx[ra] += gx[rb], gy[ra] += gy[rb], gw[ra] += gw[rb];
        }
      }
      let remap = new Int32Array(n).fill(-1), m = 0, angles = [], cxs = [], cys = [], sizes = [];
      for (let k = 0; k < n; k++) {
        let r = find(k);
        if (remap[r] < 0) {
          remap[r] = m++;
          let a = deg(r);
          o.across && (a = (a + 90) % 180), o.snap > 0 && (a = Math.round(a / o.snap) * o.snap % 180);
          angles.push(a), cxs.push(0), cys.push(0), sizes.push(0);
        }
        let g = remap[r];
        cxs[g] += cx[k] * cnt[k], cys[g] += cy[k] * cnt[k], sizes[g] += cnt[k];
      }
      let lab2 = new Int32Array(w * h);
      for (let i = 0; i < w * h; i++) lab2[i] = remap[find(labels[i])];
      for (let g = 0; g < m; g++) cxs[g] /= sizes[g], cys[g] /= sizes[g];
      return { labels: lab2, n: m, angles: Float32Array.from(angles), cx: Float32Array.from(cxs), cy: Float32Array.from(cys), size: Float32Array.from(sizes), w, h, raw: n };
    }
    // Smooth per-pixel direction field for streamlines. Returns unit doubled-angle vectors (cos 2θ, sin 2θ) of the line direction.
    // o: { blurPx, across, base (deg), flat 'fill'|'base', gmode, reach (px), guides (px samples with tangent) }
    function flowField(rgba, w, h, o) {
      let planes = labPlanes(rgba, w, h), T = tensor(planes, w, h, Math.max(1, Math.round(o.blurPx))), N = w * h, vx = new Float32Array(N), vy = new Float32Array(N), wt = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        let a = T.xx[i], b = T.xy[i], c = T.yy[i], tr = a + c, coh = tr > 1e-12 ? Math.sqrt((a - c) ** 2 + 4 * b * b) / tr : 0, g = Math.atan2(2 * b, a - c);
        vx[i] = -Math.cos(g), vy[i] = -Math.sin(g), wt[i] = tr * coh;
      }
      let sorted = Float32Array.from(wt).sort(), med = sorted[N >> 1] || 1e-9, conf = new Float32Array(N);
      for (let i = 0; i < N; i++) conf[i] = Math.min(1, wt[i] / (2 * med + 1e-12));
      // flat areas: blend in the field smoothed at growing scales (weighted by confidence), or the dial angle
      let fx = new Float32Array(N), fy = new Float32Array(N);
      for (let i = 0; i < N; i++) fx[i] = vx[i] * conf[i], fy[i] = vy[i] * conf[i];
      let bx = Math.cos(o.base * Math.PI / 90), by = Math.sin(o.base * Math.PI / 90);
      if (o.flat === "base") for (let i = 0; i < N; i++) vx[i] = fx[i] + bx * (1 - conf[i]), vy[i] = fy[i] + by * (1 - conf[i]);
      else {
        let ax = fx, ay = fy, acc = Float32Array.from(conf), cx2 = new Float32Array(N), cy2 = new Float32Array(N);
        for (let i = 0; i < N; i++) cx2[i] = fx[i], cy2[i] = fy[i];
        for (let r of [4, 12, 36, 108]) {
          ax = boxBlur(boxBlur(ax, w, h, r), w, h, r), ay = boxBlur(boxBlur(ay, w, h, r), w, h, r);
          for (let i = 0; i < N; i++) { let need = Math.max(0, 1 - acc[i]), m = Math.hypot(ax[i], ay[i]); if (need > 0 && m > 1e-9) { let k = need * Math.min(1, m * 4); cx2[i] += ax[i] / m * k, cy2[i] += ay[i] / m * k, acc[i] += k; } }
        }
        for (let i = 0; i < N; i++) { let need = Math.max(0, 1 - acc[i]); vx[i] = cx2[i] + bx * need, vy[i] = cy2[i] + by * need; }
      }
      // guides, evaluated on a coarse grid and interpolated
      if (o.gmode && o.guides && o.guides.length) {
        let step = 4, gw = Math.ceil(w / step) + 1, gh = Math.ceil(h / step) + 1, GX = new Float32Array(gw * gh), GY = new Float32Array(gw * gh), GS = new Float32Array(gw * gh), R = Math.max(1, o.reach);
        for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
          let x = i * step, y = j * step, sx = 0, sy = 0, st = 0;
          for (let G of o.guides) {
            let best = 1e18, th = 0;
            for (let q of G) { let d = (q[0] - x) ** 2 + (q[1] - y) ** 2; d < best && (best = d, th = q[2]); }
            let d = Math.sqrt(best) / R, ww = 1 / (1 + d ** 4);
            sx += ww * Math.cos(2 * th), sy += ww * Math.sin(2 * th), st = Math.max(st, Math.exp(-d * d));
          }
          let m = Math.hypot(sx, sy) || 1, k = j * gw + i;
          GX[k] = sx / m, GY[k] = sy / m, GS[k] = st;
        }
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          let u = x / step, v = y / step, i0 = Math.min(gw - 2, u | 0), j0 = Math.min(gh - 2, v | 0), fu = u - i0, fv = v - j0, k = j0 * gw + i0;
          let L = (A) => (A[k] * (1 - fu) + A[k + 1] * fu) * (1 - fv) + (A[k + gw] * (1 - fu) + A[k + gw + 1] * fu) * fv;
          let gx = L(GX), gy = L(GY), sg = L(GS), p = y * w + x, m0 = Math.hypot(vx[p], vy[p]) || 1, c = conf[p];
          let st = o.gmode === 3 ? 1 : o.gmode === 2 ? sg * (1 - c) : sg;
          vx[p] = vx[p] / m0 * (1 - st) + gx * st, vy[p] = vy[p] / m0 * (1 - st) + gy * st;
        }
      }
      for (let i = 0; i < N; i++) {
        let m = Math.hypot(vx[i], vy[i]) || 1, x = vx[i] / m, y = vy[i] / m;
        o.across && (x = -x, y = -y), vx[i] = x, vy[i] = y;
      }
      return { kind: "flow", w, h, vx, vy };
    }
    return { patchField, flowField, slic, tensor, labPlanes };
  })();
