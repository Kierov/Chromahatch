  var db = null, uid = null, ready = null, mode = "local";
  function initStore() {
    return ready || (ready = (async () => {
      if (!(window.claude && window.claude.use)) return mode;
      let timeout = new Promise((r) => setTimeout(() => r(null), 1e4));
      try {
        let [u, d] = await Promise.race([Promise.all([window.claude.use("user"), window.claude.use("db")]), timeout.then(() => [null, null])]);
        u && d && (uid = await u.id(), uid && (db = d, mode = "cloud"));
      } catch {
        db = null;
      }
      return mode;
    })(), ready);
  }
  var storeMode = () => mode, col = (kind) => db.collection(`data/users/${uid}/lists/${kind}`), lsKey = (kind) => "chromahatch." + kind, lsGet = (kind) => {
    try {
      return JSON.parse(localStorage.getItem(lsKey(kind))) || [];
    } catch {
      return [];
    }
  }, lsSet = (kind, arr) => {
    try {
      return localStorage.setItem(lsKey(kind), JSON.stringify(arr)), !0;
    } catch {
      return !1;
    }
  };
  async function list(kind) {
    return await initStore(), db ? (await col(kind).get()).docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.name).localeCompare(String(b.name))) : lsGet(kind).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  }
  async function save(kind, id, name, data) {
    await initStore(), id = id || Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    let rec = { name: String(name).slice(0, 80), data, t: Date.now() };
    if (db)
      return await col(kind).doc(id).set(rec), id;
    let arr = lsGet(kind).filter((x) => x.id !== id);
    if (arr.push({ id, ...rec }), !lsSet(kind, arr)) throw new Error("This browser refused to store it (probably too large).");
    return id;
  }
  async function remove(kind, id) {
    if (await initStore(), db) {
      await col(kind).doc(id).delete();
      return;
    }
    lsSet(kind, lsGet(kind).filter((x) => x.id !== id));
  }
