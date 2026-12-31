  // Styles as three slots: Direction (which way lines go), Layout (where marks go), Mark (what is drawn).
  // Every mark keeps tone: it lays ink so that the pen's coverage matches its target map.
  var Compose = (() => {
    // ---------- Direction ----------
    const DIRS = [
      {
        id: "dial", name: "Dial angle", blurb: "One fixed angle per pen, as set on the dial.",
        regions: !1, params: []
      },
      {
        id: "patches", name: "Edge patches",
        blurb: "The image is cut into patches along its edges; each patch turns to follow its strongest edges. The top pen in your list follows the edges exactly; every other pen keeps its offset from the top pen as set on the dial.",
        regions: !0, field: !0,
        params: [
          { key: "size", stage: "regions", label: "Patch size mm", type: "number", min: 1, step: 0.5, def: 6, tip: "Typical patch width before grouping. Smaller = more directions and more detail, more pen lifts." },
          { key: "group", stage: "regions", label: "Grouping", type: "range", min: 0, max: 60, step: 1, def: 15, unit: "°", tip: "Neighbouring patches whose directions differ by less than this are merged into one. 0 = keep every patch; higher = fewer, larger areas." },
          { key: "compact", stage: "regions", label: "Patch shape", type: "select", options: [[0.02, "Hug edges"], [0.05, "Balanced"], [0.12, "Regular"]], def: 0.05, tip: "How closely patch borders follow colour edges versus staying round and even." },
          { key: "across", label: "Lines run", type: "select", options: [[0, "Along edges"], [1, "Across edges"]], def: 0, tip: "Along: lines run parallel to the nearby edges (engraving look). Across: lines cross them." },
          { key: "snap", label: "Angle steps", type: "select", options: [[0, "Free"], [5, "5°"], [15, "15°"], [30, "30°"], [45, "45°"]], def: 0, tip: "Rounds every patch direction to this step. Coarser steps give a more graphic, woodcut-like result." },
          { key: "flat", label: "Flat areas", type: "select", options: [[0, "Follow neighbours"], [1, "Use dial angle"]], def: 0, tip: "Patches with no clear edge either take the direction of the patches around them, or the top pen's dial angle." },
          { key: "guide", label: "Drawn guides", type: "select", options: [[1, "Steer nearby patches"], [2, "Only where edges are weak"], [3, "Decide everywhere"], [0, "Ignore"]], def: 1, tip: "How the guide curves you draw on the preview turn the patches. Steer: patches near a guide follow it, fading with distance. Weak edges only: guides fill in where the image has no clear direction, strong edges win. Everywhere: every patch follows the nearest guides, edges ignored." },
          { key: "reach", label: "Guide reach mm", type: "number", min: 1, step: 1, def: 15, tip: "How far a guide's influence reaches before it fades out." },
          { key: "fixed", hidden: !0, type: "number", def: 0 },
          { key: "src", hidden: !0, type: "number", def: 0 }
        ],
        fieldOpts: (P, pens, W, mw, guides, mh) => ({ sizePx: Math.max(3, P.size / W * mw), compact: +P.compact, group: +P.group, snap: +P.snap, across: !!+P.across, flat: +P.flat ? "base" : "fill", base: pens.length ? pens[0].angle : 45,
          gmode: +P.guide, reach: (+P.reach || 15) / W * mw, guides: guideSamples(guides, mw, mh) })
      }
      ,
      {
        id: "flow", name: "Edge flow", flow: !0, layouts: ["stream", "tour", "intaglio"],
        blurb: "A smooth direction at every point, following the image's edges and your drawn guides. Lines bend continuously instead of turning patch by patch. Works with the Streamlines and One-line tour layouts.",
        params: [
          { key: "smooth", label: "Smoothness mm", type: "number", min: 0.5, step: 0.5, def: 3, tip: "How far edge directions are averaged. Small = lines hug every detail; large = calm, sweeping curves." },
          { key: "across", label: "Lines run", type: "select", options: [[0, "Along edges"], [1, "Across edges"]], def: 0, tip: "Along: lines run parallel to the nearby edges. Across: they cross them. Applies to drawn guides too." },
          { key: "flat", label: "Flat areas", type: "select", options: [[0, "Follow surroundings"], [1, "Use dial angle"]], def: 0, tip: "Where the image has no clear direction: continue the directions around it, or use the top pen's dial angle." },
          { key: "guide", label: "Drawn guides", type: "select", options: [[1, "Steer nearby lines"], [2, "Only where edges are weak"], [3, "Decide everywhere"], [0, "Ignore"]], def: 1, tip: "How your guide curves bend the lines. Pink guides: lines follow them. Purple guides: lines cross them." },
          { key: "reach", label: "Guide reach mm", type: "number", min: 1, step: 1, def: 15, tip: "How far a guide's influence reaches before it fades out." }
        ],
        fieldOpts: (P, pens, W, mw, guides, mh) => ({ blurPx: Math.max(1, (+P.smooth || 3) / W * mw), across: !!+P.across, flat: +P.flat ? "base" : "fill", base: pens.length ? pens[0].angle : 45,
          gmode: +P.guide, reach: (+P.reach || 15) / W * mw, guides: guideSamples(guides, mw, mh) })
      }
      ,
      {
        id: "spiral", name: "Spiral / concentric", centre: !0, layouts: ["rows", "stream", "tour", "intaglio"],
        blurb: "Rings or one spiral around a centre point, in the shape you choose. With Parallel rows and Intaglio the rings are exact; with Streamlines and One-line tour the lines follow the ring direction.",
        params: [
          { key: "kind", label: "Lines", type: "select", options: [[0, "Rings"], [1, "Spiral"]], def: 0, tip: "Rings: closed loops one inside the other. Spiral: one line winding out from the centre (with Parallel rows and Intaglio it is truly one line per pen)." },
          { key: "shape", label: "Shape", type: "select", options: [[0, "Circle"], [1, "Square"], [2, "Hexagon"], [3, "Octagon"], [4, "Superformula"]], def: 0, tip: "Outline of each ring. Superformula uses the four numbers below." },
          { key: "cx", label: "Centre across %", type: "number", min: -50, max: 150, step: 1, def: 50, tip: "Centre position from the left edge, in % of the picture width. Values outside 0\u2013100 put the centre off the paper (arcs instead of rings)." },
          { key: "cy", label: "Centre down %", type: "number", min: -50, max: 150, step: 1, def: 50, tip: "Centre position from the top edge, in % of the picture height." },
          { key: "rot", label: "Shape turn", type: "range", min: 0, max: 180, step: 1, def: 0, unit: "\u00b0", tip: "Turns the ring shape (no effect on circles)." },
          { key: "twist", label: "Spiral angle", type: "range", min: 2, max: 80, step: 1, def: 12, unit: "\u00b0", layouts: ["stream", "tour"], tip: "Only for Spiral with Streamlines or One-line tour: how steeply the lines wind outwards. Small = nearly rings, large = nearly straight rays." },
          { key: "m", label: "Superformula m", type: "number", min: 0, max: 24, step: 1, def: 5, tip: "Only for the Superformula shape: number of lobes (symmetry)." },
          { key: "n1", label: "Superformula n1", type: "number", min: 0.1, max: 40, step: 0.1, def: 2, tip: "Only for Superformula: overall pinch. Small = spiky star, large = round." },
          { key: "n2", label: "Superformula n2", type: "number", min: 0.1, max: 40, step: 0.1, def: 7, tip: "Only for Superformula: shape of the lobes (with n3)." },
          { key: "n3", label: "Superformula n3", type: "number", min: 0.1, max: 40, step: 0.1, def: 7, tip: "Only for Superformula: shape of the lobes (with n2). Different from n2 makes it lopsided." }
        ]
      }
    ];
    // ---------- Shapes: superformula (Gielis 2003) and the ring geometry built on it ----------
    const superR = (phi, m, n1, n2, n3) => { let t = m * phi / 4, a = Math.pow(Math.abs(Math.cos(t)), n2) + Math.pow(Math.abs(Math.sin(t)), n3); return a > 1e-12 ? Math.pow(a, -1 / n1) : 1e6; };
    // R(theta) for a ring shape, scaled so the typical gap between neighbouring rings (measured square to the ring) equals the ring spacing
    function shapeFn(P) {
      let sh = +P.shape || 0, rot = (+P.rot || 0) * Math.PI / 180, poly = (n) => (t) => { let k = 2 * Math.PI / n, u = ((t % k) + k) % k; return Math.cos(Math.PI / n) / Math.cos(u - Math.PI / n); };
      let base = sh === 1 ? poly(4) : sh === 2 ? poly(6) : sh === 3 ? poly(8) : sh === 4 ? (t) => superR(t, +P.m || 0, Math.max(0.05, +P.n1 || 1), Math.max(0.05, +P.n2 || 1), Math.max(0.05, +P.n3 || 1)) : () => 1;
      let N = 720, T = new Float64Array(N + 1);
      for (let i = 0; i <= N; i++) T[i] = Math.min(1e3, base(i / N * 2 * Math.PI));
      let mx = Math.max(...T);
      for (let i = 0; i <= N; i++) T[i] = Math.max(T[i], mx * 0.02);
      // gap square to the ring: R cos(beta), tan(beta) = R'/R; take its median as the unit
      let g = [];
      for (let i = 0; i < N; i++) { let d = (T[i + 1] - T[(i + N - 1) % N]) / (2 * 2 * Math.PI / N), R = T[i]; g.push(R / Math.hypot(1, d / R)); }
      g.sort((a, b) => a - b);
      let unit = g[N >> 1] || 1;
      for (let i = 0; i <= N; i++) T[i] /= unit;
      return (th) => { let u = ((th - rot) / (2 * Math.PI) % 1 + 1) % 1 * N, i = u | 0, f = u - i; return T[i] * (1 - f) + T[Math.min(N, i + 1)] * f; };
    }
    // Rings (kind 0) or one spiral (kind 1) at spacing s around the centre, clipped to [0,W]x[0,H]; ph shifts rings per pen
    function ringLines(P, W, H, s, ph) {
      let R = shapeFn(P), cx = +(P.cx ?? 50) / 100 * W, cy = +(P.cy ?? 50) / 100 * H, rhoMax = 0;
      for (let i = 0; i <= 400; i++) {
        let t = i / 100, x = t < 1 ? t * W : t < 2 ? W : t < 3 ? (3 - t) * W : 0, y = t < 1 ? 0 : t < 2 ? (t - 1) * H : t < 3 ? H : (4 - t) * H, dx = x - cx, dy = y - cy;
        rhoMax = Math.max(rhoMax, Math.hypot(dx, dy) / R(Math.atan2(dy, dx)));
      }
      let rhoMin = cx >= 0 && cx <= W && cy >= 0 && cy <= H ? 0 : (() => { let m = 1e9; for (let i = 0; i <= 400; i++) { let t = i / 100, x = t < 1 ? t * W : t < 2 ? W : t < 3 ? (3 - t) * W : 0, y = t < 1 ? 0 : t < 2 ? (t - 1) * H : t < 3 ? H : (4 - t) * H, dx = x - cx, dy = y - cy; m = Math.min(m, Math.hypot(dx, dy) / R(Math.atan2(dy, dx))); } return m * 0.5; })();
      let lines = [], run = [], inR = (x, y) => x >= 0 && y >= 0 && x <= W && y <= H, flush = () => { run.length > 1 && lines.push(run), run = []; };
      let walk = (rhoAt, th0, th1) => {
        let th = th0;
        for (; th <= th1;) {
          let rho = rhoAt(th), r = rho * R(th), x = cx + r * Math.cos(th), y = cy + r * Math.sin(th);
          inR(x, y) ? run.push([x, y]) : flush();
          th += Math.min(0.2, 0.3 / Math.max(0.3, r));
        }
        flush();
      };
      if (+P.kind === 1) {
        let k0 = Math.max(0, rhoMin / s - 1);
        walk((th) => (th / (2 * Math.PI) + ph) * s, k0 * 2 * Math.PI, (rhoMax / s + 1) * 2 * Math.PI);
      } else for (let k = Math.max(0, Math.floor(rhoMin / s)); (k + ph) * s <= rhoMax; k++) {
        let rho = (k + ph) * s;
        if (rho <= 0) continue;
        let n0 = lines.length;
        let th0 = k * 2.39996323; // golden angle: ring starts (and their dash phases) don't line up into a seam
        walk(() => rho, th0, th0 + 2 * Math.PI + 1e-9);
        // join a ring cut at angle 0 when both ends are inside
        if (lines.length - n0 >= 2) { let a = lines[n0], b = lines[lines.length - 1], A = a[0], B = b[b.length - 1]; Math.hypot(A[0] - B[0], A[1] - B[1]) < 0.5 && (lines[n0] = b.concat(a), lines.pop()); }
      }
      return lines;
    }
    // ring direction at a point (tangent to the ring through it), turned by twist for a spiral
    function ringDir(P) {
      let R = shapeFn(P), cx = +(P.cx ?? 50) / 100, cy = +(P.cy ?? 50) / 100, tw = +P.kind === 1 ? (+P.twist || 0) * Math.PI / 180 : 0;
      return (W, H) => (x, y) => {
        let px = cx * W, py = cy * H, f = (u, v) => Math.hypot(u - px, v - py) / R(Math.atan2(v - py, u - px)), e = 0.05, gx = f(x + e, y) - f(x - e, y), gy = f(x, y + e) - f(x, y - e);
        return Math.atan2(gy, gx) + Math.PI / 2 - tw;
      };
    }
    // straight rows across a rectangle at an angle, spacing s; global = phase tied to the page so neighbouring regions line up
    function straightLines([x0, y0, RW, RH], angle, s, ph, global) {
      let th = angle * Math.PI / 180, ux = Math.cos(th), uy = Math.sin(th), nx = -uy, ny = ux, X1 = x0 + RW, Y1 = y0 + RH, out = [];
      let proj = [[x0, y0], [X1, y0], [x0, Y1], [X1, Y1]].map(([x, y]) => x * nx + y * ny), n0 = Math.min(...proj), n1 = Math.max(...proj);
      let kA = global ? Math.floor(n0 / s - ph) : 0, kB = global ? Math.ceil(n1 / s) : Math.ceil((n1 - n0) / s);
      for (let k = kA; k <= kB; k++) {
        let o = global ? (k + ph) * s : n0 + (k + ph) * s, bx = o * nx, by = o * ny, tA = -1e9, tB = 1e9;
        for (let [p, d, lo, hi] of [[bx, ux, x0, X1], [by, uy, y0, Y1]]) {
          if (Math.abs(d) < 1e-12) { if (p < lo || p > hi) tA = 1, tB = 0; continue; }
          let a = (lo - p) / d, b = (hi - p) / d;
          tA = Math.max(tA, Math.min(a, b)), tB = Math.min(tB, Math.max(a, b));
        }
        tB - tA > 0.05 && out.push([[bx + tA * ux, by + tA * uy], [bx + tB * ux, by + tB * uy]]);
      }
      return out;
    }
    // guide samples in field pixels; purple (crossing) guides are turned 90° here, so later steps treat all guides alike
    function guideSamples(guides, mw, mh) {
      return (guides || []).map((g) => Bez.flatten(g.p.map(([u, v]) => [u * mw, v * mh])).map(([x, y, t]) => [x, y, g.t === 1 ? t + Math.PI / 2 : t]));
    }
    // ---------- Layout ----------
    const LAYOUTS = [
      { id: "rows", name: "Parallel rows", blurb: "Straight rows across the area (or across each patch).", params: [] },
      { id: "stream", name: "Streamlines", blurb: "Evenly spaced lines that bend with the direction field, like an engraving. With Dashes, darker areas get lines closer together; with Waves, lines keep their spacing and the waves grow.",
        params: [
          { key: "maxsep", label: "Max line spacing mm", type: "number", min: 0.5, step: 0.1, def: 2, marks: ["dashes"], tip: "Widest gap between lines in the lightest areas. Lighter than that, lines turn into dashes so the tone stays right." },
          { key: "minLine", label: "Shortest line mm", type: "number", min: 0.5, step: 0.5, def: 3, tip: "Lines shorter than this are not drawn. Higher = calmer image, fewer pen lifts." },
          { key: "stop", label: "Line ends", type: "select", options: [[0.5, "Close (dense)"], [0.7, "Balanced"], [0.9, "Early (open)"]], def: 0.5, tip: "How close a line may come to its neighbour before it stops, as a share of the spacing. Closer = fewer gaps where lines converge, but bunched ends." }
        ] },
      { id: "tour", name: "One-line tour (TSP)", ownMark: !0,
        blurb: "Dots placed by tone, joined into one continuous line per pen (travelling-salesman art). Follow direction above 1 makes the line prefer running along the Direction: dial angle, patches or edge flow.",
        params: [
          { key: "place", label: "Dots", type: "select", options: [[0, "Free (stipple)"], [1, "On flow rows"]], def: 0, tip: "Free: dots scattered evenly by tone, the classic look. On flow rows: dots sit on evenly spaced lines that follow the Direction, so the tour runs in ordered rows and hops between them." },
          { key: "follow", label: "Follow direction", type: "range", min: 1, max: 6, step: 0.5, def: 1, unit: "×", tip: "How much more a hop across the direction costs than one along it. 1 = classic TSP, any direction; 3 = the line mostly runs with the edges." },
          { key: "maxsep", label: "Max dot spacing mm", type: "number", min: 1, step: 0.5, def: 6, tip: "Widest dot spacing in light areas. Lighter than that, dots are dropped at random so tone stays right; the line then makes longer jumps there." },
          { key: "hop", label: "Lift over jumps mm", type: "number", min: 0, step: 1, def: 0, tip: "0 = never lift: one unbroken line per pen (true TSP art; long jumps across light areas add some ink). Otherwise jumps longer than this are travelled with the pen up." }
        ] },
      { id: "intaglio", name: "Intaglio (engraving)", ownMark: !0,
        blurb: "Engraving look: lines at a fixed spacing that swell where the image is dark. A pen can't change its width, so each line is built from parallel strokes one pen-width apart, added from the middle outwards as the tone darkens.",
        params: [
          { key: "space", label: "Line spacing mm", type: "number", min: 0.5, step: 0.1, def: 2.5, tip: "Distance between engraved lines. It holds this many strokes side by side (spacing \u00f7 pen width): more strokes = smoother swelling. With a 1 mm pen, 3\u20134 mm works well." },
          { key: "light", label: "Lightest areas", type: "select", options: [[1, "Dashed centre line"], [0, "Leave blank"]], def: 1, tip: "Below one stroke's worth of tone: break the centre line into dashes so the tone stays right, or leave the paper blank (cleaner, highlights too light)." },
          { key: "minLen", label: "Shortest stroke mm", type: "number", min: 0, step: 0.1, def: 0.8, tip: "Strokes shorter than this are dropped (fewer pen lifts)." }
        ] }
    ];
    // ---------- Marks ----------
    // rows(sample, rect, angle, ctx): rect = [x0, y0, w, h] mm; ctx = { pen, index, P (mark params), global, edgeDist }
    const zigF = (a) => Math.sqrt(1 + 16 * a * a);
    const sineTab = (() => {
      let t = [];
      for (let i = 0; i <= 200; i++) {
        let a = i / 100, L = 0, px = 0, py = 0;
        for (let k = 1; k <= 64; k++) { let x = k / 64, y = a * Math.sin(2 * Math.PI * x); L += Math.hypot(x - px, y - py), px = x, py = y; }
        t.push(L);
      }
      return t;
    })();
    const sineF = (a) => { let u = Math.min(200, Math.max(0, a * 100)), i = Math.min(199, u | 0), f = u - i; return sineTab[i] * (1 - f) + sineTab[i + 1] * f; };
    function invert(F, f, aMax) {
      if (f <= 1) return 0;
      if (F(aMax) <= f) return aMax;
      let lo = 0, hi = aMax;
      for (let k = 0; k < 24; k++) { let m = (lo + hi) / 2; F(m) < f ? lo = m : hi = m; }
      return hi;
    }
    function waveRows(sample, [x0, y0, RW, RH], angle, { pen, index, P, global, edgeDist, inside, raw }) {
      // Ink model: a row drawn as a wave with path-length factor f lays f·w ink per s of width -> coverage = f·w/s.
      let s = Math.max(0.1, +P.row), lam = Math.max(0.2, +P.wave), w = Math.max(0.05, pen.width), sine = +P.shape === 1, F = sine ? sineF : zigF;
      let aMax = Math.max(0, +P.height) * s / lam, dash = +P.light === 1, onT = 0.5, offT = 0.35, Pd = Math.max(4 * lam, 3), mode = inside ? 1 + (+P.edge === 1 ? 1 : 0) : 0, tone = raw || sample, boost = Math.max(0, +P.boost || 0) / 100, ext = Math.max(0, +P.overlap || 0) * lam / 2, mar = +P.margin || 0, lmin = Math.max(2 * w, 0.3);
      let th = angle * Math.PI / 180, ux = Math.cos(th), uy = Math.sin(th), nx = -uy, ny = ux, X1 = x0 + RW, Y1 = y0 + RH;
      let proj = [[x0, y0], [X1, y0], [x0, Y1], [X1, Y1]].map(([x, y]) => x * nx + y * ny), n0 = Math.min(...proj), n1 = Math.max(...proj);
      let step = sine ? lam / 8 : lam / 2, out = [], ph = (0.5 + index * 0.37) % 1;
      const cx_ = (x) => Math.min(X1, Math.max(x0, x)), cy_ = (y) => Math.min(Y1, Math.max(y0, y));
      // row k sits at offset (k + ph)·s from the page origin in global mode (so patches line up), else from the rectangle edge
      let kA = global ? Math.floor(n0 / s - ph) : 0, kB = global ? Math.ceil(n1 / s) : Math.ceil((n1 - n0) / s);
      for (let k = kA; k <= kB; k++) {
        let o = global ? (k + ph) * s : n0 + (k + ph) * s;
        if (o < n0 || o > n1) continue;
        let row = global ? k : k, tA = -1e9, tB = 1e9, bx = o * nx, by = o * ny;
        for (let [p, d, lo, hi] of [[bx, ux, x0, X1], [by, uy, y0, Y1]]) {
          if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) tA = 1e9; continue; }
          let a = (lo - p) / d, b = (hi - p) / d;
          tA = Math.max(tA, Math.min(a, b)), tB = Math.min(tB, Math.max(a, b));
        }
        if (tB - tA < step) continue;
        let odd = (row % 2 + 2) % 2 === 1, shift = +P.stag && odd ? lam / 2 : 0, pts = [], on = !1, run = [];
        let j0 = Math.ceil((tA - shift) / step), j1 = Math.floor((tB - shift) / step), flush = () => { run.length > 1 && pts.push(run), run = []; };
        // Patches: rows start and end exactly at the patch border, tone is read from the unmasked map (so samples just across the
        // border don't count as blank), and with "stay inside" each wave tip is limited by the border distance in its own direction.
        let at = (tt) => [bx + tt * ux, by + tt * uy], prevT = null, prevIn = !1, pre = [], tExit = null;
        // a full-tone wave vertex at grid point j (used for the overlap past the border), or null where the tone is too light
        let vert = (j, t, cx, cy) => {
          let c = (tone(cx_(cx - ux * step / 2), cy_(cy - uy * step / 2)) + 2 * tone(cx, cy) + tone(cx_(cx + ux * step / 2), cy_(cy + uy * step / 2))) / 4, f = c * s / w;
          if (f < 1) return f >= onT ? [cx, cy] : null;
          let A = invert(F, f * (1 + boost), aMax * (1 + boost)) * lam, wv = sine ? Math.sin(2 * Math.PI * (t - shift) / lam) : (j % 2 ? 1 : -1);
          return [cx_(cx + nx * A * wv), cy_(cy + ny * A * wv)];
        };
        let border = (ta, tb) => { for (let k = 0; k < 14; k++) { let m = (ta + tb) / 2; inside(...at(m)) ? ta = m : tb = m; } return at(ta); };
        let ray = (x, y, sx, sy, max) => { let d = 0, st = Math.max(0.05, max / 24); for (; d < max; d += st) if (!inside(x + sx * (d + st), y + sy * (d + st))) return d; return max; };
        for (let j = j0; j <= j1; j++) {
          let t = j * step + shift, cx = bx + t * ux, cy = by + t * uy;
          if (mode && !inside(cx, cy)) {
            // past the border: with an overlap set, rows continue up to that far into the neighbouring patch (Cross mode)
            if (mode === 1 && ext > 0) {
              let vtx = vert(j, t, cx, cy);
              if (on && run.length && tExit == null && prevIn) tExit = t;
              if (on && run.length && tExit != null && t - tExit <= ext && vtx) { run.push(vtx); prevT = t; continue; }
              pre.push([t, vtx]);
              for (; pre.length && t - pre[0][0] > ext; ) pre.shift();
            }
            on && run.length && prevT != null && prevIn && run.push(border(prevT, t)), flush(), on = !1, prevIn = !1, prevT = t, tExit = null;
            continue;
          }
          tExit = null;
          let c = (tone(cx_(cx - ux * step / 2), cy_(cy - uy * step / 2)) + 2 * tone(cx, cy) + tone(cx_(cx + ux * step / 2), cy_(cy + uy * step / 2))) / 4, f = c * s / w;
          if (dash && f < 1) { let u = ((t / Pd + row * 0.618) % 1 + 1) % 1; on = u < f && f > 0.02; }
          else on = on ? f >= offT : f >= onT;
          if (!on) { flush(), prevIn = !0, prevT = t; continue; }
          if (mode && !run.length && prevT != null && !prevIn) {
            if (mode === 1 && ext > 0 && pre.length) { for (let [, v2] of pre) v2 && run.push(v2); }
            else run.push(border(t, prevT));
          }
          pre = [];
          // seam boost: where waves of neighbouring patches cross they overlap and cover less paper; lay a little more ink there
          let aM = aMax;
          if (mode === 1 && boost > 0 && edgeDist) { let d = edgeDist(cx, cy), k = 1 + boost * Math.max(0, 1 - d / s); f *= k, aM *= k; }
          let A = invert(F, f, aM) * lam, wv = sine ? Math.sin(2 * Math.PI * (t - shift) / lam) : (j % 2 ? 1 : -1);
          if (mode === 2 && A > 0) {
            // stay inside: the tip may swing only as far as the patch border in its own direction (minus the margin)
            let sg = wv >= 0 ? 1 : -1;
            A = Math.min(A, Math.max(0, ray(cx, cy, nx * sg, ny * sg, A + Math.max(0, mar)) - mar));
          }
          run.push([cx_(cx + nx * A * wv), cy_(cy + ny * A * wv)]), prevIn = !0, prevT = t;
        }
        mode && on && run.length && prevT != null && prevT + step > tB && run.push(at(tB).map((q, i) => i ? cy_(q) : cx_(q)));
        flush();
        odd && pts.reverse();
        for (let Pp of pts) {
          odd && Pp.reverse();
          let a = Pp[0];
          for (let i = 1; i < Pp.length; i++) {
            let b = Pp[i], c = Pp[i + 1];
            if (c) { let cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(cr) < 1e-4 && (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) > 0) continue; }
            out.push([a[0], a[1], b[0], b[1]]), a = b;
          }
        }
      }
      return out;
    }
    // Ramer-Douglas-Peucker: drop points within tol of the simplified line (keeps wave tips, removes curve oversampling)
    function rdp(P, tol) {
      if (P.length < 3) return P;
      let keep = new Uint8Array(P.length), st = [[0, P.length - 1]];
      keep[0] = keep[P.length - 1] = 1;
      for (; st.length;) {
        let [a, b] = st.pop(), ax = P[a][0], ay = P[a][1], dx = P[b][0] - ax, dy = P[b][1] - ay, L = Math.hypot(dx, dy) || 1e-9, m = -1, mi = -1;
        for (let i = a + 1; i < b; i++) { let d = Math.abs((P[i][0] - ax) * dy - (P[i][1] - ay) * dx) / L; d > m && (m = d, mi = i); }
        m > tol && (keep[mi] = 1, st.push([a, mi], [mi, b]));
      }
      return P.filter((_, i) => keep[i]);
    }
    const runsToSegs = (runs, out) => { for (let R of runs) { R = rdp(R, 0.03); for (let i = 1; i < R.length; i++) out.push([R[i - 1][0], R[i - 1][1], R[i][0], R[i][1]]); } };
    // Waves along curved lines (same ink model as waveRows: coverage = f·w/s with s the line spacing)
    function wavesAlong(lines, sample, { pen, P, W, H, rho }) {
      let s = Math.max(0.1, +P.row), lam = Math.max(0.2, +P.wave), w = Math.max(0.05, pen.width), sine = +P.shape === 1, F = sine ? sineF : zigF;
      let aMax = Math.max(0, +P.height) * s / lam, dash = +P.light === 1, Pd = Math.max(4 * lam, 3), step = sine ? lam / 8 : lam / 2, out = [];
      const cl = (v, m) => Math.min(m, Math.max(0, v));
      lines.forEach((line, li) => {
        let R = Stream.resample(line, step), runs = [], run = [], on = !1;
        R.forEach(([x, y, tx, ty, arc], j) => {
          let c = (sample(cl(x - tx * step / 2, W), cl(y - ty * step / 2, H)) + 2 * sample(x, y) + sample(cl(x + tx * step / 2, W), cl(y + ty * step / 2, H))) / 4, sp = rho ? 1 / Math.max(1 / (3 * s), rho(x, y)) : s, f = c * sp / w;
          if (dash && f < 1) { let u = ((arc / Pd + li * 0.618) % 1 + 1) % 1; on = u < f && f > 0.02; }
          else on = on ? f >= 0.35 : f >= 0.5;
          if (!on) { run.length > 1 && runs.push(run), run = []; return; }
          let A = invert(F, f, Math.max(0, +P.height) * Math.min(sp, s * 1.5) / lam) * lam, wv = sine ? Math.sin(2 * Math.PI * arc / lam) : (j % 2 ? 1 : -1);
          run.push([cl(x - ty * A * wv, W), cl(y + tx * A * wv, H)]);
        });
        run.length > 1 && runs.push(run), runsToSegs(runs, out);
      });
      return out;
    }
    // Dashes along curved lines: line spacing already follows the tone (spacing = pen width / coverage); where the spacing hits
    // its maximum, lines break into dashes so the tone stays right.
    function dashesAlong(lines, sample, { pen, P, sepAt, rho }) {
      let w = Math.max(0.05, pen.width), Pd = 2, minLen = Math.max(0, +P.minLen || 0), out = [];
      lines.forEach((line, li) => {
        let R = Stream.resample(line, 0.25), runs = [], run = [], runLen = 0, ph = li * 0.618;
        let close = () => { run.length > 1 && runLen >= minLen && runs.push(run), run = [], runLen = 0; };
        R.forEach(([x, y], k) => {
          let sp = rho ? 1 / Math.max(1 / (3 * sepAt(x, y)), rho(x, y)) : sepAt(x, y), f = sample(x, y) * sp / w;
          // dash period: 2 mm, stretched where a dash (f x period) would be shorter than Min dash, so dashes survive and tone holds
          k && (ph += 0.25 / Math.max(Pd, minLen > 0 && f > 0.02 && f < 0.98 ? minLen * 1.15 / f : Pd));
          let u = (ph % 1 + 1) % 1, on = f >= 0.98 || u < f && f > 0.02;
          if (!on) return close();
          run.length && (runLen += 0.25), run.push([x, y]);
        });
        close(), runsToSegs(runs, out);
      });
      return out;
    }
    // ---------- Intaglio: swelling lines from parallel strokes ----------
    function intaglioAlong(lines, sample, { pen, index, P, W, H }) {
      let w = Math.max(0.05, pen.width), S = Math.max(w, +P.space || 2.5), N = Math.max(1, Math.round(S / w)), out = [], minLen = Math.max(0, +P.minLen || 0), dashLight = +P.light !== 0;
      // stroke offsets from the line's middle, nearest the middle first
      let offs = Array.from({ length: N }, (_, i) => (i - (N - 1) / 2) * w).sort((a, b) => Math.abs(a) - Math.abs(b) || b - a);
      const cl = (v, m) => Math.min(m, Math.max(0, v));
      lines.forEach((line, li) => {
        let R = Stream.resample(line, 0.25);
        if (R.length < 2) return;
        let nrm = R.map((p, i) => { let a = R[Math.max(0, i - 1)], b = R[Math.min(R.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; return [-dy / L, dx / L]; });
        let tone = R.map(([x, y]) => sample(cl(x, W), cl(y, H)) * N), arc = 0, ph = (li * 0.618 + index * 0.37) % 1;
        for (let r = 0; r < N; r++) {
          let runs = [], run = [], len = 0, close = () => { run.length > 1 && len >= minLen && runs.push(run), run = [], len = 0; };
          arc = 0;
          for (let i = 0; i < R.length; i++) {
            i && (arc += Math.hypot(R[i][0] - R[i - 1][0], R[i][1] - R[i - 1][1]));
            let n = tone[i], on = r === 0 ? n >= 1 || dashLight && n > 0.02 && (((arc / 2 + ph) % 1 + 1) % 1) < n : n - r >= 0.5;
            if (on) { let q = [R[i][0] + nrm[i][0] * offs[r], R[i][1] + nrm[i][1] * offs[r]]; run.length && (len += Math.hypot(q[0] - run[run.length - 1][0], q[1] - run[run.length - 1][1])), run.push(q); } else close();
          }
          close(), runsToSegs(runs, out);
        }
      });
      return out;
    }
    const intaglioRows = (sample, rect, angle, { pen, index, P, global }) => intaglioAlong(straightLines(rect, angle, Math.max(0.1, +P.space || 2.5), (0.5 + index * 0.37) % 1, global), sample, { pen, index, P, W: rect[0] + rect[2], H: rect[1] + rect[3] });
    // ---------- Superformula loops: each line becomes a chain of loops shaped by the superformula ----------
    const LOOPS = [[0, 1, 1, 1], [3, 4.5, 10, 10], [4, 12, 15, 15], [5, 2, 7, 7], [6, 1, 1, 1], [8, 0.6, 1, 1]];
    function loopShape(P) {
      let [m, n1, n2, n3] = +P.shape === 6 ? [+P.m || 0, Math.max(0.05, +P.n1 || 1), Math.max(0.05, +P.n2 || 1), Math.max(0.05, +P.n3 || 1)] : LOOPS[+P.shape || 0] || LOOPS[0];
      let N = 256, T = new Float64Array(N + 1);
      for (let i = 0; i <= N; i++) T[i] = Math.min(1e3, superR(i / N * 2 * Math.PI, m, n1, n2, n3));
      let mx = Math.max(...T);
      for (let i = 0; i <= N; i++) T[i] /= mx;
      let r = (ph) => { let u = ((ph / (2 * Math.PI)) % 1 + 1) % 1 * N, i = u | 0, f = u - i; return T[i] * (1 - f) + T[Math.min(N, i + 1)] * f; };
      // ink length per unit of advance for loop radius a (in wavelengths): table for inverting tone -> loop size
      let tab = [];
      for (let k = 0; k <= 300; k++) {
        let a = k / 100, L = 0, px = 0, py = a * 0, q = 128;
        let x0 = a * r(0), y0 = 0;
        px = x0, py = y0;
        for (let j = 1; j <= q; j++) { let ph = j / q * 2 * Math.PI, rr = a * r(ph), x = j / q + rr * Math.cos(ph), y = rr * Math.sin(ph); L += Math.hypot(x - px, y - py), px = x, py = y; }
        tab.push(L);
      }
      let F = (a) => { let u = Math.min(300, Math.max(0, a * 100)), i = Math.min(299, u | 0), f = u - i; return tab[i] * (1 - f) + tab[i + 1] * f; };
      return { r, F };
    }
    function curlsAlong(lines, sample, { pen, index, P, W, H, rho }) {
      let s = Math.max(0.1, +P.row), lam = Math.max(0.3, +P.loop), w = Math.max(0.05, pen.width), { r, F } = loopShape(P), step = lam / 24, out = [], Pd = Math.max(4 * lam, 3);
      const cl = (v, m) => Math.min(m, Math.max(0, v));
      lines.forEach((line, li) => {
        let R = Stream.resample(line, step), runs = [], run = [], arc = 0, prevOn = !1;
        for (let i = 0; i < R.length; i++) {
          let [x, y] = R[i], a = R[Math.max(0, i - 1)], b = R[Math.min(R.length - 1, i + 1)], tx = b[0] - a[0], ty = b[1] - a[1], tl = Math.hypot(tx, ty) || 1;
          tx /= tl, ty /= tl, i && (arc += Math.hypot(x - R[i - 1][0], y - R[i - 1][1]));
          let c = sample(cl(x, W), cl(y, H)), sp = rho ? 1 / Math.max(1 / (3 * s), rho(x, y)) : s, f = c * sp / w, on = f >= 1 || f > 0.02 && (((arc / Pd + li * 0.618) % 1 + 1) % 1) < f;
          if (!on) { run.length > 1 && runs.push(run), run = []; continue; }
          let A = f > 1 ? invert(F, f, Math.max(0, +P.height) * Math.min(sp, 1.5 * s) / lam) * lam : 0, ph = 2 * Math.PI * arc / lam, rr = A * r(ph);
          run.push([x + rr * (Math.cos(ph) * tx - Math.sin(ph) * ty), y + rr * (Math.cos(ph) * ty + Math.sin(ph) * tx)]);
        }
        run.length > 1 && runs.push(run), runsToSegs(runs, out);
      });
      return out;
    }
    const MARKS = [
      {
        id: "dashes", name: "Dashes", blurb: "Straight lines one pen-width apart; tone comes from how many of them are drawn.",
        params: [
          { key: "bits", label: "Density levels", layouts: ["rows"], type: "select", options: [[3, "8"], [4, "16"], [5, "32"]], def: 4, tip: "How many tone steps the hatching can show. Fewer = longer, calmer lines. At 16 the lightest tone has one line every 16 spacings." },
          { key: "minLen", label: "Min dash mm", type: "number", min: 0, step: 0.1, def: 1, tip: "Dashes shorter than this are dropped, which saves pen lifts." },
          { key: "minGap", label: "Bridge gap mm", layouts: ["rows"], type: "number", min: 0, step: 0.1, def: 0.8, tip: "Gaps shorter than this are drawn through, joining dashes into longer lines." }
        ],
        rows: (sample, [x0, y0, w, h], angle, { pen, index, P, global }) => core_default.hatch(sample, x0, y0, w, h, {
          angle, pitch: Math.max(0.1, pen.width), phase: (0.5 + index * 0.37) % 1, global, bits: P.bits | 0, minLen: P.minLen, minGap: P.minGap
        }),
        along: dashesAlong,
        sepFor: (sample, pen, L) => { let w = Math.max(0.05, pen.width), mx = Math.max(w, +L.maxsep || 2); return [(x, y) => Math.min(mx, Math.max(w, w / Math.max(1e-3, sample(x, y)))), mx, w]; }
      },
      {
        id: "waves", name: "Waves (squiggle)", blurb: "Each row is one wavy line; darker = taller waves. Very few pen lifts.",
        params: [
          { key: "row", label: "Row spacing mm", type: "number", min: 0.3, step: 0.1, def: 2.5, tip: "Distance between rows. Wider = bolder, more graphic waves; narrower = finer tone." },
          { key: "wave", label: "Wavelength mm", type: "number", min: 0.4, step: 0.1, def: 1.2, tip: "Length of one wave. Shorter = denser, smoother tone but more G-code lines and slower sharp turns." },
          { key: "shape", label: "Wave shape", type: "select", options: [[0, "Zigzag"], [1, "Sine"]], def: 0, tip: "Zigzag gives far fewer G-code lines (one per half wave). Sine is smoother but uses about three times as many." },
          { key: "height", label: "Max wave height", type: "range", min: 0.3, max: 1.5, step: 0.05, def: 0.75, unit: "× rows", tip: "Tallest allowed wave (each side of the row) as a share of the row spacing. Above 0.5 neighbouring rows overlap in the darkest areas." },
          { key: "light", label: "Light areas", type: "select", options: [[1, "Dashes (accurate)"], [0, "Straight, then gaps"]], def: 1, tip: "A straight row is the least ink a row can lay (pen width ÷ row spacing). Lighter than that: Dashes breaks the row into dashes so the tone stays right (more pen lifts); Straight, then gaps keeps rows whole down to half that tone and leaves the rest blank (fewest lifts, highlights too dark)." },
          { key: "stag", label: "Row phase", type: "select", options: [[0, "Aligned"], [1, "Alternating"]], def: 0, tip: "Aligned waves line up from row to row (ribbed look); alternating shifts every other row by half a wave (woven look)." },
          { key: "edge", label: "At patch borders", type: "select", options: [[0, "Cross borders"], [1, "Stay inside"]], def: 0, regions: !0, tip: "Cross: full waves, tips may reach into the neighbouring patch; tone stays right up to the border. Stay inside: tips stop at the border (cleaner, more separated patches, lighter seams)." },
          { key: "overlap", label: "Seam overlap", type: "range", min: 0, max: 4, step: 1, def: 1, unit: " half-waves", regions: !0, tip: "Only with Cross borders: rows keep going this many half-waves past the patch border, filling the wedge-shaped gaps where rows of two directions meet. 1 measured best; 0 leaves lighter seams, 2+ darker ones." },
          { key: "boost", label: "Seam boost %", type: "number", min: 0, max: 60, step: 1, def: 0, regions: !0, tip: "Only with Cross borders: extra ink within one row spacing of a patch border, where crossing waves overlap and cover less paper. Raise it if borders still look lighter, lower it if they look darker." },
          { key: "margin", label: "Border margin mm", type: "number", min: -3, max: 3, step: 0.1, def: 0, regions: !0, tip: "Only with Stay inside: space kept between wave tips and the border. Negative values let tips reach that far into the neighbouring patch, softening the seam." }
        ],
        rows: waveRows,
        along: wavesAlong,
        sepFor: (sample, pen, L, P) => { let s = Math.max(0.1, +P.row); return [() => s, s, s]; }
      },
      {
        id: "curls", name: "Superformula loops", blurb: "Each row becomes a chain of loops; darker = bigger loops. The loop outline comes from the superformula: round curls, triangles, squares, stars or flowers.",
        params: [
          { key: "row", label: "Row spacing mm", type: "number", min: 0.3, step: 0.1, def: 2.5, tip: "Distance between rows of loops." },
          { key: "loop", label: "Loop length mm", type: "number", min: 0.3, step: 0.1, def: 1.5, tip: "How far the line moves forward per loop. Shorter = tighter, denser loops." },
          { key: "height", label: "Max loop size", type: "range", min: 0.2, max: 1.5, step: 0.05, def: 0.6, unit: "\u00d7 rows", tip: "Largest loop radius as a share of the row spacing. Above 0.5 loops of neighbouring rows overlap in dark areas." },
          { key: "shape", label: "Loop shape", type: "select", options: [[0, "Round curls"], [1, "Triangles"], [2, "Squares"], [3, "Stars"], [4, "Hexagons"], [5, "Flowers"], [6, "Custom (m, n1, n2, n3)"]], def: 0, tip: "Outline of each loop. Custom uses the four superformula numbers below." },
          { key: "m", label: "Custom m", type: "number", min: 0, max: 24, step: 1, def: 5, tip: "Only for Custom: number of lobes." },
          { key: "n1", label: "Custom n1", type: "number", min: 0.1, max: 40, step: 0.1, def: 2, tip: "Only for Custom: small = spiky, large = round." },
          { key: "n2", label: "Custom n2", type: "number", min: 0.1, max: 40, step: 0.1, def: 7, tip: "Only for Custom: lobe shape." },
          { key: "n3", label: "Custom n3", type: "number", min: 0.1, max: 40, step: 0.1, def: 7, tip: "Only for Custom: lobe shape (different from n2 = lopsided)." }
        ],
        rows: (sample, rect, angle, { pen, index, P, global }) => curlsAlong(straightLines(rect, angle, Math.max(0.1, +P.row), (0.5 + index * 0.37) % 1, global), sample, { pen, index, P, W: rect[0] + rect[2], H: rect[1] + rect[3] }),
        along: curlsAlong,
        sepFor: (sample, pen, L, P) => { let s = Math.max(0.1, +P.row); return [() => s, s, s]; }
      }
    ];
    const PRESETS = [
      { id: "parallel", name: "Parallel hatch", dir: "dial", layout: "rows", mark: "dashes" },
      { id: "edgepatch", name: "Edge patches", dir: "patches", layout: "rows", mark: "dashes", set: { patches: { fixed: 0, src: 0 } } },
      { id: "squiggle", name: "Squiggle", dir: "dial", layout: "rows", mark: "waves" },
      { id: "edgesquiggle", name: "Edge squiggle", dir: "patches", layout: "rows", mark: "waves", set: { patches: { fixed: 0, src: 0 } } },
      { id: "flowlines", name: "Flow lines", dir: "flow", layout: "stream", mark: "dashes" },
      { id: "flowsquiggle", name: "Flow squiggle", dir: "flow", layout: "stream", mark: "waves" },
      { id: "tsp", name: "TSP art", dir: "dial", layout: "tour", mark: "dashes", set: { tour: { place: 0, follow: 1 } } },
      { id: "tspflow", name: "TSP edge flow", dir: "flow", layout: "tour", mark: "dashes", set: { tour: { place: 0, follow: 3 } } },
      { id: "tsprows", name: "TSP flow rows", dir: "flow", layout: "tour", mark: "dashes", set: { tour: { place: 1, follow: 3 } } }
    ];
    const byId = (L, id) => L.find((x) => x.id === id) || L[0], ALL = [...DIRS, ...LAYOUTS, ...MARKS];
    const defaults = (c) => Object.fromEntries(c.params.map((p) => [p.key, p.def]));
    function defaultStyle() {
      return { v: 3, dir: "dial", layout: "rows", mark: "dashes", params: Object.fromEntries(ALL.map((c) => [c.id, defaults(c)])) };
    }
    // Accepts current and older saved styles ({ id: 'parallel'|'edgepatch'|'squiggle', params: {...} }).
    function migrate(x) {
      let s = defaultStyle();
      if (!x || typeof x != "object") return s;
      let P = x.params || {};
      if (x.dir || x.mark) {
        s.dir = byId(DIRS, x.dir).id, s.layout = byId(LAYOUTS, x.layout).id, s.mark = byId(MARKS, x.mark).id;
        for (let c of ALL) if (P[c.id]) for (let k in s.params[c.id]) P[c.id][k] != null && isFinite(+P[c.id][k]) && (s.params[c.id][k] = +P[c.id][k]);
        // v1 border defaults (Shrink, +0.3 mm) left untouched -> new defaults (Compress, -0.5 mm)
        let wv = s.params.waves;
        if (!(x.v >= 3)) wv.edge === 2 || wv.edge === 1 && wv.margin === 0.3 ? (wv.edge = 0, wv.margin = 0) : wv.edge === 0 ? 0 : (wv.edge = 1);
        return s;
      }
      let old = PRESETS.find((p) => p.id === x.id) || PRESETS[0];
      s.dir = old.dir, s.mark = old.mark;
      let take = (from, to) => { if (P[from]) for (let k in s.params[to]) P[from][k] != null && isFinite(+P[from][k]) && (s.params[to][k] = +P[from][k]); };
      take("edgepatch", "patches"), take("squiggle", "waves"), take("parallel", "dashes"), x.id === "edgepatch" && take("edgepatch", "dashes");
      return s;
    }
    const resolve = (st) => ({ dir: byId(DIRS, st.dir), layout: byId(LAYOUTS, st.layout), mark: byId(MARKS, st.mark) });
    // Distance (in field pixels) from each pixel to the nearest pixel of another region (two-pass chamfer).
    function edgeDistance(F) {
      let w = F.w, h = F.h, L = F.labels, D = new Float32Array(w * h), BIG = 1e9;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let i = y * w + x, l = L[i], b = x > 0 && L[i - 1] !== l || x < w - 1 && L[i + 1] !== l || y > 0 && L[i - w] !== l || y < h - 1 && L[i + w] !== l;
        D[i] = b ? 0.5 : BIG;
      }
      const R2 = Math.SQRT2;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let i = y * w + x, d = D[i];
        x > 0 && (d = Math.min(d, D[i - 1] + 1)), y > 0 && (d = Math.min(d, D[i - w] + 1)), x > 0 && y > 0 && (d = Math.min(d, D[i - w - 1] + R2)), x < w - 1 && y > 0 && (d = Math.min(d, D[i - w + 1] + R2)), D[i] = d;
      }
      for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
        let i = y * w + x, d = D[i];
        x < w - 1 && (d = Math.min(d, D[i + 1] + 1)), y < h - 1 && (d = Math.min(d, D[i + w] + 1)), x < w - 1 && y < h - 1 && (d = Math.min(d, D[i + w + 1] + R2)), x > 0 && y < h - 1 && (d = Math.min(d, D[i + w - 1] + R2)), D[i] = d;
      }
      return D;
    }
    // ctx: { sample, W, H, pen, index, pens, style, field, dist }
    function generate({ sample, W, H, pen, index, pens, style, field, dist, tick = () => {} }) {
      let { dir, layout, mark } = resolve(style), P = style.params[mark.id];
      if (dir.layouts && !dir.layouts.includes(layout.id)) layout = byId(LAYOUTS, dir.layouts[0]);
      let dirAt = () => 0, ph = (0.5 + index * 0.37) % 1;
      // Spiral / concentric with rows or intaglio: exact rings (or one spiral) at the row spacing
      if (dir.centre && (layout.id === "rows" || layout.id === "intaglio")) {
        let SP = style.params.spiral, LP = style.params[layout.id];
        if (layout.id === "intaglio") return intaglioAlong(ringLines(SP, W, H, Math.max(0.1, +LP.space || 2.5), ph), sample, { pen, index, P: LP, W, H });
        let s = mark.id === "dashes" ? Math.max(0.1, pen.width) : Math.max(0.1, +P.row || 2.5), lines = ringLines(SP, W, H, s, ph);
        tick(0.5);
        let rho = Stream.density(lines, W, H, Math.max(0.25, s * 0.5), Math.max(1, s * 2.5));
        return mark.along(lines, sample, { pen, index, P, W, H, sepAt: () => s, rho });
      }
      if (layout.id === "stream" || layout.id === "tour" || layout.id === "intaglio" && dir.flow) {
        let off = (pen.angle - (pens.length ? pens[0].angle : pen.angle)) * Math.PI / 180;
        if (dir.flow && field && field.kind === "flow") {
          let F = field, sx = (F.w - 1) / W, sy = (F.h - 1) / H;
          dirAt = (x, y) => {
            let u = Math.min(F.w - 1.001, Math.max(0, x * sx)), v = Math.min(F.h - 1.001, Math.max(0, y * sy)), i = u | 0, j = v | 0, fu = u - i, fv = v - j, k = j * F.w + i;
            let L = (A) => (A[k] * (1 - fu) + A[k + 1] * fu) * (1 - fv) + (A[k + F.w] * (1 - fu) + A[k + F.w + 1] * fu) * fv;
            return Math.atan2(L(F.vy), L(F.vx)) / 2 + off;
          };
        } else if (dir.regions && field && field.labels) {
          let F = field, sx = F.w / W, sy = F.h / H;
          dirAt = (x, y) => F.angles[F.labels[Math.min(F.h - 1, Math.max(0, y * sy | 0)) * F.w + Math.min(F.w - 1, Math.max(0, x * sx | 0))]] * Math.PI / 180 + off;
        } else if (dir.centre) { let d = ringDir(style.params.spiral)(W, H); dirAt = (x, y) => d(x, y) + off; }
        else { let a = pen.angle * Math.PI / 180; dirAt = () => a; }
        if (layout.id === "intaglio") {
          let LP = style.params.intaglio, S = Math.max(0.1, +LP.space || 2.5), lines = Stream.trace(dirAt, () => S, { W, H, sepMax: S, sepMin: S, step: 0.3, minLen: 3, test: 0.6, tick });
          return intaglioAlong(lines, sample, { pen, index, P: LP, W, H });
        }
        if (layout.id === "tour") return Tour.draw({ sample, W, H, pen, index, P: style.params.tour, dirAt, tick });
        let LP = style.params[layout.id], [sepAt, sepMax, sepMin] = mark.sepFor(sample, pen, LP, P);
        let lines = Stream.trace(dirAt, sepAt, { W, H, sepMax, sepMin, step: 0.3, minLen: Math.max(0.5, +LP.minLine || 3), test: +LP.stop || 0.5, tick });
        // tone from the spacing the lines actually got (they bunch where they end and leave gaps where no new line fits)
        let rho = Stream.density(lines, W, H, Math.max(0.25, sepMin), Math.max(1, sepMax * 1.2));
        return mark.along(lines, sample, { pen, index, P, W, H, sepAt, rho });
      }
      let rowsFn = layout.id === "intaglio" ? intaglioRows : mark.rows, RP = layout.id === "intaglio" ? style.params.intaglio : P;
      if (!dir.regions || !field) return rowsFn(sample, [0, 0, W, H], pen.angle, { pen, index, P: RP, global: !1 });
      let F = field, sx = F.w / W, sy = F.h / H, off = pen.angle - (pens.length ? pens[0].angle : pen.angle), segs = [], mmPerPx = W / F.w;
      let px = (x, y) => Math.min(F.h - 1, Math.max(0, y * sy | 0)) * F.w + Math.min(F.w - 1, Math.max(0, x * sx | 0));
      let edgeDist = dist ? (x, y) => dist[px(x, y)] * mmPerPx : null;
      let bb = new Float32Array(F.n * 4);
      for (let g = 0; g < F.n; g++) bb[g * 4] = bb[g * 4 + 1] = 1e9, bb[g * 4 + 2] = bb[g * 4 + 3] = -1e9;
      for (let y = 0; y < F.h; y++) for (let x = 0; x < F.w; x++) {
        let g = F.labels[y * F.w + x] * 4;
        x < bb[g] && (bb[g] = x), y < bb[g + 1] && (bb[g + 1] = y), x + 1 > bb[g + 2] && (bb[g + 2] = x + 1), y + 1 > bb[g + 3] && (bb[g + 3] = y + 1);
      }
      let band = Math.max(4, (+style.params.patches.size || 6) * 3) * sy, order = Array.from({ length: F.n }, (_, g) => g).sort((a, b) => {
        let ba = Math.floor(F.cy[a] / band), bb2 = Math.floor(F.cy[b] / band);
        return ba !== bb2 ? ba - bb2 : (ba % 2 ? F.cx[b] - F.cx[a] : F.cx[a] - F.cx[b]);
      });
      for (let oi = 0; oi < order.length; oi++) {
        let g = order[oi];
        oi % 16 || tick(oi / order.length);
        let masked = (x, y) => F.labels[px(x, y)] === g ? sample(x, y) : 0;
        let x0 = bb[g * 4] / sx, y0 = bb[g * 4 + 1] / sy, x1 = bb[g * 4 + 2] / sx, y1 = bb[g * 4 + 3] / sy;
        for (let q of rowsFn(masked, [x0, y0, x1 - x0, y1 - y0], F.angles[g] + off, { pen, index, P: RP, global: !0, edgeDist, raw: sample, inside: (x, y) => F.labels[px(x, y)] === g })) segs.push(q);
      }
      return segs;
    }
    return { DIRS, LAYOUTS, MARKS, PRESETS, defaultStyle, migrate, resolve, generate, edgeDistance, defaults, guideSamples, shapeFn, ringLines };
  })();
