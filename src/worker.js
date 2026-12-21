  self.onmessage = async (e) => {
    let m = e.data;
    if (m.type === "run")
      try {
        let r = await runPipeline(m, (v, label, s) => {
          self.postMessage({ type: "progress", id: m.id, v, label, s });
        });
        self.postMessage({ type: "done", id: m.id, ...r }, [...r.maps.map((x) => x.buffer), r.ideal.buffer, ...r.layers.map((x) => x.buffer), ...(r.field ? r.field.kind === "flow" ? [r.field.vx.buffer, r.field.vy.buffer] : [r.field.labels.buffer] : [])]);
      } catch (err) {
        self.postMessage({ type: "error", id: m.id, message: String(err && err.message || err) });
      }
  };
