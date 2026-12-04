// Moments for everyone (push/friends.js mPublic / mMay / mAud, alex 2026-12-04): alex (MAKER) can share a moment with
// everyone on Daydeck, or keep it for friends. Everyone's moments show in every feed and on @alex's profile, anyone may
// see the photo, say "I see you" and comment; friends-only ones stay with alex's friends. Nobody else can share to everyone.
const { checker, loadWorker, fakeSql } = require("./helpers.cjs");

(async () => {
  const { check, done } = checker();
  const mod = await loadWorker(), worker = mod.default;
  const made = {};
  const ns = (Cls, env) => ({ idFromName: (n) => n, get: (n) => made[Cls.name + n] ||= (() => { const sql = fakeSql(); return new Cls({ storage: { sql, deleteAll: async () => { sql.exec("DELETE FROM b"); } } }, env); })() });
  const env = { RESEND_API_KEY: "re_made_up_for_testing", TESTER_KEY: "made-up-tester-key-123" }; env.ACCOUNTS = ns(mod.Accounts, env); env.VAULTS = ns(mod.Vault, env); env.TESTERS = ns(mod.Testers, env);
  const mail = [], realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith("https://api.resend.com/")) { mail.push(JSON.parse(init.body)); return new Response("{}", { status: 200 }); }
    return realFetch(url, init);
  };
  let ipN = 1;
  const call = async (method, path, body, token, ip) => {
    const headers = { Origin: "https://daydeck.day", "CF-Connecting-IP": ip || "203.0.113." + ipN };
    if (body) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = "Bearer " + token;
    const res = await worker.fetch(new Request("https://service.example" + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), env);
    const txt = await res.text();
    return { status: res.status, size: res.headers.get("X-Size"), expose: res.headers.get("Access-Control-Expose-Headers"), bytes: Buffer.byteLength(txt), ...JSON.parse(txt) };
  };
  // A made-up person signs up (email code, username; Face ID skipped).
  const person = async (username) => {
    ipN++;
    const email = username.toLowerCase() + "@example.com";
    await call("POST", "/a/code", { email });
    const code = /(\d{6})/.exec([...mail].reverse().find((m) => m.to[0] === email).subject)[1];
    const v = await call("POST", "/a/verify", { email, code });
    const f = await call("POST", "/a/finish", { ticket: v.ticket, username });
    const tok = f.session;
    return { tok, get: (p) => call("GET", p, null, tok), post: (p, b) => call("POST", p, b, tok) };
  };
  const pal = async (a, b) => { await a.post("/a/f/ask", { username: b.name }); await b.post("/a/f/answer", { username: a.name, yes: true }); };
  const mk = async (n) => { const p = await person(n); p.name = n; await p.post("/a/f/profile", { adult: true, name: n[0].toUpperCase() + n.slice(1) }); return p; };

  const today = new Date().toISOString().slice(0, 10);
  const jpeg = () => "data:image/jpeg;base64," + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xda, 0, 2, ...new Array(120).fill(7), 0xff, 0xd9]).toString("base64");
  const alex = await mk("alex"), close = await mk("close"), zoe = await mk("zoe"), mia = await mk("mia"), shy = await mk("shy");
  await pal(alex, close); await pal(mia, zoe);

  check((await alex.get("/a/f")).me.maker === true && (await zoe.get("/a/f")).me.maker === false, "the service tells alex's phone it's alex's account, and nobody else's");

  // alex shares one moment with everyone and one with friends.
  let r = await alex.post("/a/f/share", { day: today, item: "photo", kind: "photo", photo: jpeg(), cap: "Hello everyone", aud: "all" });
  check(r.ok && r.moment.aud === "all", "alex can share a moment with everyone");
  const pub = r.moment.id;
  r = await alex.post("/a/f/share", { day: today, item: "rest", kind: "rest", status: "Rested", cap: "Just for friends" });
  check(r.ok && !r.moment.aud, "and one for friends, as usual");
  const priv = r.moment.id;
  r = await mia.post("/a/f/share", { day: today, item: "rest", kind: "rest", status: "Rested", aud: "all" });
  check(r.ok && !r.moment.aud, "nobody else can share with everyone (it stays for friends)");

  // Feeds.
  const ids = async (p) => (await p.get("/a/f/feed")).moments.map((m) => m.id);
  let f = await ids(zoe);
  check(f.includes(pub) && !f.includes(priv), "someone who isn't alex's friend sees alex's moment for everyone in their feed, not the friends one");
  check(f.includes((await mia.get("/a/f/feed")).moments.find((m) => m.by.username === "mia").id), "alongside their own friends' moments");
  f = await ids(close);
  check(f.includes(pub) && f.includes(priv) && f.filter((x) => x === pub).length === 1, "alex's friends see both, once each");

  // Photo, I see you, comments.
  check((await zoe.get("/a/f/photo?id=" + pub)).ok, "anyone can load the photo of a moment for everyone");
  check((await zoe.get("/a/f/photo?id=" + priv)).status === 404, "but not of a friends-only one");
  check((await zoe.post("/a/f/see", { id: pub })).ok, "anyone can say I see you on it");
  check((await zoe.post("/a/f/see", { id: priv })).status === 404, "not on a friends-only one");
  check((await zoe.post("/a/f/comment", { id: pub, text: "Love this" })).ok, "anyone can comment on it");
  check((await close.get("/a/f/comments?id=" + pub)).comments.every((c) => c.by.username !== "zoe"), "and, like every comment, only alex and zoe's own friends read zoe's words");
  check((await alex.get("/a/f/comments?id=" + pub)).comments.some((c) => c.by.username === "zoe"), "alex reads every comment on it");

  // alex's profile.
  const prof = (await zoe.get("/a/f/person?u=alex")).person;
  check(prof.maker === true && prof.state !== "friends", "alex's profile says it's alex's, even to someone who isn't a friend");
  let mo = (await zoe.get("/a/f/moments?u=alex")).moments;
  check(mo.length === 1 && mo[0].id === pub, "someone who isn't a friend sees only alex's moments for everyone there");
  mo = (await close.get("/a/f/moments?u=alex")).moments;
  check(mo.length === 2 && mo.some((m) => m.aud === "all") && mo.some((m) => !m.aud), "alex's friends see both, each saying who it's for (so the app can show two tabs)");
  check(!(await shy.get("/a/f/moments?u=mia")).moments.length, "anyone else's profile is still friends only");

  // Changing who an existing moment is for.
  r = await alex.post("/a/f/aud", { id: priv, aud: "all" });
  check(r.ok && r.moment.aud === "all" && (await ids(zoe)).includes(priv), "alex can change a friends moment to everyone, and it shows for everyone");
  r = await alex.post("/a/f/aud", { id: pub, aud: "friends" });
  check(r.ok && !r.moment.aud && !(await ids(zoe)).includes(pub), "and back to friends only");
  check((await zoe.get("/a/f/photo?id=" + pub)).status === 404, "after which only friends can load its photo");
  check((await mia.post("/a/f/aud", { id: (await mia.get("/a/f/feed")).moments.find((m) => m.mine).id, aud: "all" })).status === 404, "nobody else can change theirs to everyone");
  r = await alex.post("/a/f/share", { day: today, item: "rest", kind: "rest", status: "Rested", cap: "Edited", aud: "all", edit: 1 });
  check(r.ok && r.moment.aud === "all", "editing a moment can change who it's for too");

  // Hide and block still win.
  await shy.post("/a/f/hide", { username: "alex" });
  check(!(await ids(shy)).includes(priv), "someone who hid alex's moments doesn't see them");
  await zoe.post("/a/f/block", { username: "alex" });
  check(!(await ids(zoe)).includes(priv) && (await zoe.get("/a/f/photo?id=" + priv)).status === 404, "nor does someone who blocked alex");

  globalThis.fetch = realFetch;
  done();
})();
