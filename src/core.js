  var Core = (() => {
    let LUT = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      let v = i / 255;
      LUT[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    }
    let l2s = (v) => (v = v < 0 ? 0 : v > 1 ? 1 : v, Math.round(255 * (v <= 31308e-7 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)));
    function hex2rgb(h) {
      h = String(h).replace("#", ""), h.length === 3 && (h = h.split("").map((c) => c + c).join(""));
      let n = parseInt(h, 16) || 0;
      return [n >> 16 & 255, n >> 8 & 255, n & 255];
    }
    let rgb2hex = (r, g, b) => "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join(""), hex2lin = (h) => hex2rgb(h).map((v) => LUT[v]);
    function oklab(r, g, b, out) {
      let l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
      return out[0] = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, out[1] = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, out[2] = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s, out;
    }
    function mix(sub, pens, cov, out) {
      let r = sub[0], g = sub[1], b = sub[2];
      for (let i = 0; i < pens.length; i++) {
        let k = cov[i];
        if (k <= 0) continue;
        let p = pens[i].lin, o = pens[i].opacity;
        r = (1 - k) * r + k * (o * p[0] + (1 - o) * p[0] * r), g = (1 - k) * g + k * (o * p[1] + (1 - o) * p[1] * g), b = (1 - k) * b + k * (o * p[2] + (1 - o) * p[2] * b);
      }
      return out[0] = r, out[1] = g, out[2] = b, out;
    }
    function makeSolver(pens, sub, opt) {
      let n = pens.length, cMax = opt.cMax, lam = opt.lambda, tmp = [0, 0, 0], lab = [0, 0, 0], T = [0, 0, 0], f = (cov) => {
        mix(sub, pens, cov, tmp), oklab(tmp[0], tmp[1], tmp[2], lab);
        let d0 = lab[0] - T[0], d1 = lab[1] - T[1], d2 = lab[2] - T[2], s = 0;
        for (let i = 0; i < n; i++) s += cov[i];
        let e = d0 * d0 * opt.wL + d1 * d1 + d2 * d2 + lam * s;
        if (kS > 0) {
          // Stripe reduction (after Shaked et al.'s minimum-brightness-variation idea): ink and bare paper far from the target's lightness show as stripes
          let v = 0, bare = 1;
          for (let i = 0; i < n; i++) { let k = cov[i]; if (k > 0) { let dl = Lp[i] - T[0]; v += k * dl * dl, bare *= 1 - k; } }
          e += kS * (v + bare * (Ls - T[0]) * (Ls - T[0]));
        }
        return e;
      }, G = 0.6180339887;
      // lightness of each pen's stroke on the substrate, and of the bare substrate
      let kS = Math.max(0, +opt.stripe || 0) * 1e-2, o3 = [0, 0, 0], Lp = pens.map((p) => { let o = p.opacity; return oklab(o * p.lin[0] + (1 - o) * p.lin[0] * sub[0], o * p.lin[1] + (1 - o) * p.lin[1] * sub[1], o * p.lin[2] + (1 - o) * p.lin[2] * sub[2], o3)[0]; }), Ls = oklab(sub[0], sub[1], sub[2], o3)[0];
      let lock = new Uint8Array(n);
      function descend(cov) {
        for (let sweep = 0; sweep < 4; sweep++)
          for (let i = 0; i < n; i++) {
            if (lock[i]) { cov[i] = 0; continue; }
            let a = 0, b = cMax, x1 = b - G * (b - a), x2 = a + G * (b - a);
            cov[i] = x1;
            let f1 = f(cov);
            cov[i] = x2;
            let f2 = f(cov);
            for (let it = 0; it < 14; it++)
              f1 < f2 ? (b = x2, x2 = x1, f2 = f1, x1 = b - G * (b - a), cov[i] = x1, f1 = f(cov)) : (a = x1, x1 = x2, f1 = f2, x2 = a + G * (b - a), cov[i] = x2, f2 = f(cov));
            let best = (a + b) / 2;
            cov[i] = best;
            let fb = f(cov);
            cov[i] = 0;
            let f0 = f(cov);
            f0 <= fb && (best = 0, fb = f0), cov[i] = cMax;
            let fm = f(cov);
            fm < fb && (best = cMax, fb = fm), cov[i] = best;
          }
        return f(cov);
      }
      let vis = (+opt.vis || 0) / 100, lab2 = [0, 0, 0], tmp2 = [0, 0, 0];
      return function(targetLab) {
        T = targetLab, lock.fill(0);
        let a = new Float64Array(n), fa = descend(a), b = new Float64Array(n).fill(cMax * 0.5), fb = descend(b), c = fa <= fb ? a : b;
        // Unseen ink: drop the pen whose ink changes the result least, if below the threshold; re-fit the rest; repeat.
        for (; vis > 0;) {
          mix(sub, pens, c, tmp2), oklab(tmp2[0], tmp2[1], tmp2[2], lab2);
          let l0 = lab2[0], a0 = lab2[1], b0 = lab2[2], worst = -1, wd = 1e9;
          for (let i = 0; i < n; i++) {
            if (c[i] <= 0 || lock[i]) continue;
            let keep = c[i];
            c[i] = 0, mix(sub, pens, c, tmp2), oklab(tmp2[0], tmp2[1], tmp2[2], lab2), c[i] = keep;
            let d = Math.hypot(lab2[0] - l0, lab2[1] - a0, lab2[2] - b0);
            d < wd && (wd = d, worst = i);
          }
          if (worst < 0 || wd >= vis) break;
          lock[worst] = 1, c[worst] = 0, descend(c);
        }
        return c;
      };
    }
    async function buildMaps(rgba, w, h, pens, subHex, opt, progress) {
      // pens switched off on the Pens tab get empty maps (no lines); the rest are solved without them
      let act = pens.map((p, i) => p.off ? -1 : i).filter((i) => i >= 0), sub = hex2lin(subHex), subRGB = hex2rgb(subHex), n = act.length, N = w * h, maps = pens.map(() => new Float32Array(N)), solve = makeSolver(act.map((i) => pens[i]), sub, opt), cache = /* @__PURE__ */ new Map(), lab = [0, 0, 0], yieldEvery = 4e3;
      for (let p = 0; p < N; p++) {
        let a = rgba[p * 4 + 3] / 255, r = Math.round(rgba[p * 4] * a + subRGB[0] * (1 - a)), g = Math.round(rgba[p * 4 + 1] * a + subRGB[1] * (1 - a)), b = Math.round(rgba[p * 4 + 2] * a + subRGB[2] * (1 - a)), key = r >> 2 << 12 | g >> 2 << 6 | b >> 2, cov = cache.get(key);
        if (!cov) {
          let q = (v) => LUT[Math.min(255, (v >> 2) * 4 + 2)];
          oklab(q(r), q(g), q(b), lab), cov = solve(lab.slice()), cache.set(key, cov);
        }
        for (let i = 0; i < n; i++) maps[act[i]][p] = cov[i];
        progress && p % yieldEvery === 0 && await progress(p / N);
      }
      return { maps, unique: cache.size };
    }
    function blur(map, w, h, r) {
      if (r < 1) return map;
      let tmp = new Float32Array(w * h), out = new Float32Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let s = 0, c = 0;
        for (let k = -r; k <= r; k++) {
          let xx = x + k;
          xx >= 0 && xx < w && (s += map[y * w + xx], c++);
        }
        tmp[y * w + x] = s / c;
      }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let s = 0, c = 0;
        for (let k = -r; k <= r; k++) {
          let yy = y + k;
          yy >= 0 && yy < h && (s += tmp[yy * w + x], c++);
        }
        out[y * w + x] = s / c;
      }
      return out;
    }
    function predict(maps, w, h, pens, subHex) {
      let sub = hex2lin(subHex), out = new Uint8ClampedArray(w * h * 4), cov = new Float64Array(pens.length), c = [0, 0, 0];
      for (let p = 0; p < w * h; p++) {
        for (let i = 0; i < pens.length; i++) cov[i] = maps[i][p];
        mix(sub, pens, cov, c), out[p * 4] = l2s(c[0]), out[p * 4 + 1] = l2s(c[1]), out[p * 4 + 2] = l2s(c[2]), out[p * 4 + 3] = 255;
      }
      return out;
    }
    function sampler(map, mw, mh, W, H) {
      return (x, y) => {
        let u = x / W * mw - 0.5, v = y / H * mh - 0.5;
        u = Math.max(0, Math.min(mw - 1.001, u)), v = Math.max(0, Math.min(mh - 1.001, v));
        let x0 = u | 0, y0 = v | 0, fx = u - x0, fy = v - y0, i = y0 * mw + x0, x1 = Math.min(mw - 1, x0 + 1) - x0, y1 = (Math.min(mh - 1, y0 + 1) - y0) * mw;
        return (map[i] * (1 - fx) + map[i + x1] * fx) * (1 - fy) + (map[i + y1] * (1 - fx) + map[i + y1 + x1] * fx) * fy;
      };
    }
    let bitrev = (i, bits) => {
      let r = 0;
      for (let k = 0; k < bits; k++)
        r = r << 1 | i & 1, i >>= 1;
      return r;
    };
    function hatch(sample, x0, y0, W, H, o) {
      let th = o.angle * Math.PI / 180, dx = Math.cos(th), dy = Math.sin(th), nx = -dy, ny = dx, bits = o.bits || 4, L = 1 << bits, cs = [[x0, y0], [x0 + W, y0], [x0, y0 + H], [x0 + W, y0 + H]], tmin = 1 / 0, tmax = -1 / 0;
      for (let [x, y] of cs) {
        let t = x * nx + y * ny;
        tmin = Math.min(tmin, t), tmax = Math.max(tmax, t);
      }
      let p = o.pitch, ds = Math.min(0.25, p / 2), hy = o.hyst ?? 0.02, nLines = Math.ceil((tmax - tmin) / p), segs = [], emitted = 0;
      // o.global: line positions and tone order are fixed to the page origin, so separate regions hatched at the same angle line up.
      let ph = o.phase || 0.5, iA = o.global ? Math.floor(tmin / p - ph) : 0, iB = o.global ? Math.ceil(tmax / p) + 1 : nLines;
      for (let i = iA; i < iB; i++) {
        let t = o.global ? (i + ph) * p : tmin + (i + ph) * p;
        if (t > tmax) break;
        if (t < tmin) continue;
        let tau = (bitrev((i % L + L) % L, bits) + 0.5) / L, px = t * nx, py = t * ny, s0 = -1 / 0, s1 = 1 / 0, clip = (pc, dc, lo, hi) => {
          if (Math.abs(dc) < 1e-12) {
            (pc < lo || pc > hi) && (s0 = 1, s1 = 0);
            return;
          }
          let a = (lo - pc) / dc, b = (hi - pc) / dc;
          a > b && ([a, b] = [b, a]), s0 = Math.max(s0, a), s1 = Math.min(s1, b);
        };
        if (clip(px, dx, x0, x0 + W), clip(py, dy, y0, y0 + H), !(s1 > s0)) continue;
        let runs = [], on = !1, start = 0;
        for (let s = s0; s <= s1 + 1e-9; s += ds) {
          let c = sample(px + s * dx, py + s * dy);
          !on && c > tau + hy ? (on = !0, start = s) : on && c < tau - hy && (on = !1, runs.push([start, s]));
        }
        on && runs.push([start, s1]);
        let merged = [];
        for (let r of runs) {
          let last = merged[merged.length - 1];
          last && r[0] - last[1] < o.minGap ? last[1] = r[1] : merged.push(r.slice());
        }
        let kept = merged.filter((r) => r[1] - r[0] >= o.minLen);
        if (!kept.length) continue;
        let line = kept.map(([a, b]) => [px + a * dx, py + a * dy, px + b * dx, py + b * dy]);
        if (emitted % 2 === 1) {
          line.reverse();
          for (let sg of line)
            [sg[0], sg[2]] = [sg[2], sg[0]], [sg[1], sg[3]] = [sg[3], sg[1]];
        }
        for (let sg of line) segs.push(sg);
        emitted++;
      }
      return segs;
    }
    function regMarks(W, H, style, size, gap) {
      let out = [], r = size / 2, g = gap + r, circle = (cx, cy, rr) => {
        for (let i = 0; i < 36; i++) {
          let a0 = i / 36 * 2 * Math.PI, a1 = (i + 1) / 36 * 2 * Math.PI;
          out.push([cx + rr * Math.cos(a0), cy + rr * Math.sin(a0), cx + rr * Math.cos(a1), cy + rr * Math.sin(a1)]);
        }
      }, cross = (cx, cy) => out.push([cx - r, cy, cx + r, cy], [cx, cy - r, cx, cy + r]);
      if (style === 4) {
        for (let [x, y, sx, sy] of [[0, 0, -1, -1], [W, 0, 1, -1], [W, H, 1, 1], [0, H, -1, 1]])
          out.push([x + sx * gap, y, x + sx * (gap + size), y], [x, y + sy * gap, x, y + sy * (gap + size)]);
        return { segs: out, ref: [0, H], refName: "the bottom-left crop mark lines (if extended) meet at the image corner" };
      }
      if (style === 7) {
        let a = -gap, b = W + gap, d = H + gap;
        for (let [x, y, sx, sy] of [[a, a, 1, 1], [b, a, -1, 1], [b, d, -1, -1], [a, d, 1, -1]])
          out.push([x, y + sy * size, x, y], [x, y, x + sx * size, y]);
        return { segs: out, ref: [a, d], refName: "the bottom-left corner bracket" };
      }
      if (style === 6) {
        let a = -gap, b = W + gap, d = H + gap;
        return out.push([a, a, b, a], [b, a, b, d], [b, d, a, d], [a, d, a, a]), { segs: out, ref: [a, d], refName: "the bottom-left frame corner" };
      }
      for (let [cx, cy] of [[-g, -g], [W + g, -g], [W + g, H + g], [-g, H + g]])
        if (cross(cx, cy), style === 2 && circle(cx, cy, r * 0.6), style === 3 && (circle(cx, cy, r * 0.35), circle(cx, cy, r * 0.7)), style === 5) {
          let q = r * 0.6;
          out.push([cx - q, cy - q, cx + q, cy - q], [cx + q, cy - q, cx + q, cy + q], [cx + q, cy + q, cx - q, cy + q], [cx - q, cy + q, cx - q, cy - q]);
        }
      return { segs: out, ref: [-g, H + g], refName: "the bottom-left mark centre" };
    }
    function stats(segs, feed, travel, dwellS) {
      // A lift happens only where a segment does not start at the previous end (same 0.05 mm rule as the G-code writer).
      let draw2 = 0, move = 0, cx = 0, cy = 0, lifts = 0, first = !0;
      for (let [a, b, c, d] of segs) {
        let g = Math.hypot(a - cx, b - cy);
        (first || g >= 0.05) && (lifts++, move += g), first = !1, draw2 += Math.hypot(c - a, d - b), cx = c, cy = d;
      }
      let tDraw = draw2 / feed * 60, tMove = move / travel * 60, tLift = lifts * dwellS;
      return { draw: draw2, move, secs: tDraw + tMove + tLift, n: segs.length, lifts, tDraw, tMove, tLift };
    }
    let fmt = (v, d) => (Math.round(v * 10 ** d) / 10 ** d).toFixed(d).replace(/\.?0+$/, "") || "0";
    function gcode(segs, o) {
      let X = (x) => fmt(o.offX + x, 2), Y = (y) => fmt(o.offY + (o.H - y), 2), L = [];
      L.push("; " + o.title), L.push(`; segments: ${segs.length}`), L.push(o.header.trim());
      let px = null, py = null, every = (+o.pauseEvery || 0) * 1e3, acc = 0, nP = 0, up = !0;
      for (let [a, b, c, d] of segs) {
        let gap = px === null || Math.hypot(a - px, b - py) >= 0.05;
        // refill pauses: at a gap between strokes once 97% of a refill is used, or mid-stroke when it is all used
        if (every > 0 && (gap && acc >= every * 0.97 || acc >= every)) {
          up || L.push(o.up.trim()), nP++, L.push(`; ---- refill pause ${nP}: ${(acc / 1e3).toFixed(1)} m drawn since the last one. Swap the refill, then resume (cycle start).`), L.push(o.pauseCmd || "M0"), acc = 0, up = !0, gap = !0;
        }
        gap && (up || L.push(o.up.trim()), L.push(`G0 X${X(a)} Y${Y(b)}`), L.push(o.down.trim()), up = !1), L.push(`G1 X${X(c)} Y${Y(d)} F${o.feed}`), px = c, py = d, acc += Math.hypot(c - a, d - b);
      }
      return px !== null && !up && L.push(o.up.trim()), L.push(o.footer.trim()), L.filter((s) => s !== "").join(`
`) + `
`;
    }
    let esc2 = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
    function svg(layers, W, H, subHex) {
      let out = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${fmt(W, 2)}mm" height="${fmt(H, 2)}mm" viewBox="0 0 ${fmt(W, 2)} ${fmt(H, 2)}">`,
        `<!-- substrate ${esc2(subHex)} -->`
      ];
      return layers.forEach((ly, i) => {
        out.push(`<g inkscape:groupmode="layer" inkscape:label="${i + 1} ${esc2(ly.name)}" id="pen${i + 1}" fill="none" stroke="${esc2(ly.hex)}" stroke-width="${fmt(ly.width, 3)}" stroke-linecap="round">`);
        let d = "";
        for (let [a, b, c, e] of ly.segs) d += `M${fmt(a, 2)} ${fmt(b, 2)}L${fmt(c, 2)} ${fmt(e, 2)}`;
        d && out.push(`<path d="${d}"/>`), out.push("</g>");
      }), out.push("</svg>"), out.join(`
`);
    }
    let CRC = (() => {
      let t = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
        t[n] = c >>> 0;
      }
      return t;
    })(), crc32 = (u8) => {
      let c = 4294967295;
      for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ c >>> 8;
      return (c ^ 4294967295) >>> 0;
    };
    function zip(files) {
      let enc = new TextEncoder(), parts = [], central = [], off = 0;
      for (let f of files) {
        let name = enc.encode(f.name), data = typeof f.data == "string" ? enc.encode(f.data) : f.data, crc = crc32(data), lh = new DataView(new ArrayBuffer(30));
        lh.setUint32(0, 67324752, !0), lh.setUint16(4, 20, !0), lh.setUint16(6, 2048, !0), lh.setUint32(14, crc, !0), lh.setUint32(18, data.length, !0), lh.setUint32(22, data.length, !0), lh.setUint16(26, name.length, !0), parts.push(new Uint8Array(lh.buffer), name, data);
        let ch = new DataView(new ArrayBuffer(46));
        ch.setUint32(0, 33639248, !0), ch.setUint16(4, 20, !0), ch.setUint16(6, 20, !0), ch.setUint16(8, 2048, !0), ch.setUint32(16, crc, !0), ch.setUint32(20, data.length, !0), ch.setUint32(24, data.length, !0), ch.setUint16(28, name.length, !0), ch.setUint32(42, off, !0), central.push(new Uint8Array(ch.buffer), name), off += 30 + name.length + data.length;
      }
      let csize = central.reduce((s, a) => s + a.length, 0), end = new DataView(new ArrayBuffer(22));
      end.setUint32(0, 101010256, !0), end.setUint16(8, files.length, !0), end.setUint16(10, files.length, !0), end.setUint32(12, csize, !0), end.setUint32(16, off, !0);
      let all = [...parts, ...central, new Uint8Array(end.buffer)], out = new Uint8Array(all.reduce((s, a) => s + a.length, 0)), p = 0;
      for (let a of all)
        out.set(a, p), p += a.length;
      return out;
    }
    return { regMarks, hex2rgb, rgb2hex, hex2lin, oklab, mix, makeSolver, buildMaps, blur, predict, sampler, hatch, stats, gcode, svg, zip, l2s, LUT };
  })(), core_default = Core;
