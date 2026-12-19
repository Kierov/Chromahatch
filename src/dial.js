  var norm = (a) => (a % 180 + 180) % 180, axDiff = (to, from) => {
    let d = norm(to) - norm(from);
    return d > 90 && (d -= 180), d <= -90 && (d += 180), d;
  };
  function createDial(cv, { pens, onChange, onCommit, hint }) {
    let drag2 = null, undo = [], geo = () => {
      let s = cv.clientWidth, dpr = window.devicePixelRatio || 1;
      return { s, dpr, cx: s / 2, cy: s / 2, R: s * 0.34 };
    };
    function draw2() {
      let { s, dpr, cx, cy, R } = geo();
      cv.width = Math.round(s * dpr), cv.height = Math.round(s * dpr);
      let x = cv.getContext("2d");
      x.setTransform(dpr, 0, 0, dpr, 0, 0), x.clearRect(0, 0, s, s);
      let st = getComputedStyle(cv), ink = st.color, line = st.getPropertyValue("--line").trim() || "#ccc";
      x.setLineDash([3, 5]), x.strokeStyle = line, x.lineWidth = 1, x.beginPath(), x.arc(cx, cy, R * 1.42, 0, 7), x.stroke(), x.setLineDash([]), x.strokeStyle = line, x.lineWidth = 2, x.beginPath(), x.arc(cx, cy, R, 0, 7), x.stroke(), x.fillStyle = ink, x.globalAlpha = 0.55, x.font = "11px Inter, sans-serif", x.textAlign = "center", x.textBaseline = "middle";
      for (let a = 0; a < 360; a += 15) {
        let r0 = a % 45 ? R * 0.95 : R * 0.9, t = a * Math.PI / 180;
        x.beginPath(), x.moveTo(cx + r0 * Math.cos(t), cy + r0 * Math.sin(t)), x.lineTo(cx + R * Math.cos(t), cy + R * Math.sin(t)), x.strokeStyle = ink, x.lineWidth = 1, x.stroke(), a % 45 === 0 && a < 180 && x.fillText(a + "\xB0", cx + R * 1.17 * Math.cos(t), cy + R * 1.17 * Math.sin(t));
      }
      x.globalAlpha = 1, pens().forEach((p, i) => {
        let t = p.angle * Math.PI / 180, dx = Math.cos(t) * R, dy = Math.sin(t) * R;
        x.beginPath(), x.moveTo(cx - dx, cy - dy), x.lineTo(cx + dx, cy + dy), x.strokeStyle = p.hex, x.lineWidth = drag2 && drag2.i === i ? 4.5 : 3, x.lineCap = "round", x.stroke();
        for (let [hx, hy, big] of [[cx + dx, cy + dy, 1], [cx - dx, cy - dy, 0]])
          x.beginPath(), x.arc(hx, hy, big ? 9 : 5, 0, 7), x.fillStyle = p.hex, x.fill(), x.lineWidth = 2, x.strokeStyle = "#fff", x.stroke();
      }), x.beginPath(), x.arc(cx, cy, 4, 0, 7), x.fillStyle = ink, x.fill();
    }
    let pos = (e) => {
      let r = cv.getBoundingClientRect(), { cx, cy } = geo(), px = e.clientX - r.left - cx, py = e.clientY - r.top - cy;
      return { r: Math.hypot(px, py), a: Math.atan2(py, px) * 180 / Math.PI };
    }, snap = (a, e) => e.shiftKey ? Math.round(a / 15) * 15 : a, target = null, cur = null, anim = null, raf = 0;
    function tick() {
      if (raf = 0, anim) {
        let t = Math.min(1, (performance.now() - anim.t0) / anim.ms), k = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
        if (cur = anim.from.map((a, i) => norm(a + k * anim.d[i])), t >= 1) {
          cur = anim.to.slice(), anim = null, onChange(cur.map(Math.round)), draw2(), onCommit();
          return;
        }
      } else if (target) {
        let moving = !1;
        cur = cur.map((a, i) => {
          let d = axDiff(target[i], a);
          return Math.abs(d) > 0.3 && (moving = !0), norm(a + d * (Math.abs(d) > 0.3 ? 0.35 : 1));
        }), moving || (cur = target.slice(), target = drag2 ? target : null);
      }
      onChange(cur.map(Math.round)), draw2(), (anim || target) && (raf = requestAnimationFrame(tick));
    }
    let kick = () => {
      raf || (raf = requestAnimationFrame(tick));
    };
    function aim(ang) {
      (!cur || cur.length !== ang.length) && (cur = pens().map((p) => p.angle)), target = ang, anim = null, kick();
    }
    function animate(to, ms = 300) {
      let from = pens().map((p) => p.angle);
      undo.push(from.slice()), undo.length > 50 && undo.shift(), target = null, anim = { from, to, d: from.map((a, i) => axDiff(to[i], a)), t0: performance.now(), ms }, kick();
    }
    function evenOf(ang) {
      let n = ang.length;
      if (n < 2) return ang.slice();
      let order = ang.map((a, i) => [norm(a), i]).sort((a, b) => a[0] - b[0]), step = 180 / n, sx = 0, sy = 0;
      order.forEach(([a], k) => {
        let t = (a - k * step) * Math.PI / 90;
        sx += Math.cos(t), sy += Math.sin(t);
      });
      let off = Math.atan2(sy, sx) * 90 / Math.PI, out = ang.slice();
      return order.forEach(([, i], k) => {
        out[i] = norm(off + k * step);
      }), out;
    }
    cv.addEventListener("pointerdown", (e) => {
      let { cx, cy, R } = geo(), r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, P = pens(), best = null, bd = 16;
      P.forEach((p, i) => {
        let t = p.angle * Math.PI / 180;
        for (let sgn of [1, -1]) {
          let d = Math.hypot(mx - (cx + sgn * R * Math.cos(t)), my - (cy + sgn * R * Math.sin(t)));
          d < bd && (bd = d, best = { i, flip: sgn < 0 });
        }
      }), undo.push(P.map((p) => p.angle)), undo.length > 50 && undo.shift();
      let q = pos(e);
      cur = P.map((p) => p.angle), drag2 = best ? { mode: "pen", ...best } : { mode: "set", base: cur.slice(), r0: q.r, acc: 0, last: q.a }, cv.setPointerCapture(e.pointerId), draw2();
    }), cv.addEventListener("pointermove", (e) => {
      if (!drag2) return;
      let q = pos(e), P = pens(), { R } = geo();
      if (drag2.mode === "pen") {
        let a = norm(snap(q.a - (drag2.flip ? 180 : 0), e)), ang = (target || P.map((p) => p.angle)).slice();
        ang[drag2.i] = a, aim(ang), hint(`${P[drag2.i].name}: ${Math.round(a)}\xB0  (Shift snaps to 15\xB0)`);
        return;
      }
      let d = q.a - drag2.last;
      d > 180 && (d -= 360), d < -180 && (d += 360), q.r > 12 && (drag2.acc += d), drag2.last = q.a;
      let rot = e.shiftKey ? Math.round(drag2.acc / 15) * 15 : drag2.acc, t = Math.max(-1, Math.min(1, (q.r - drag2.r0) / (R * 0.6))), rotated = drag2.base.map((a) => norm(a + rot)), even = evenOf(rotated);
      aim(rotated.map((b, i) => norm(t >= 0 ? b + t * axDiff(q.a, b) : b + -t * axDiff(even[i], b))));
      let r = `${rot > 0 ? "+" : ""}${Math.round(rot)}\xB0`;
      hint(t > 0.02 ? `Pulling lines ${Math.round(t * 100)}% toward ${Math.round(norm(q.a))}\xB0 \xB7 turned ${r}` : t < -0.02 ? `Evening out spacing ${Math.round(-t * 100)}% \xB7 turned ${r}` : `Turning all pens ${r} \xB7 drag out to pull together, in to even out`);
    });
    let end = () => {
      drag2 && (drag2 = null, target && kick(), hint(""), setTimeout(onCommit, 250));
    };
    cv.addEventListener("pointerup", end), cv.addEventListener("pointercancel", end);
    function ease() {
      animate(evenOf(pens().map((p) => p.angle)));
    }
    function back() {
      let a = undo.pop();
      if (a && a.length === pens().length) {
        let from = pens().map((p) => p.angle);
        target = null, anim = { from, to: a, d: from.map((x, i) => axDiff(a[i], x)), t0: performance.now(), ms: 300 }, kick();
      }
    }
    return new ResizeObserver(draw2).observe(cv), { draw: draw2, ease, undo: back, animate };
  }
