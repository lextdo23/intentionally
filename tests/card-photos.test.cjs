// A card's photos together (alex 2026-12-01, thread "Share a week card's photos together"): a card done over several
// days can have a photo each day, and once it's done they go to friends as one moment (kind "photos", up to 7). Each
// is checked like any shared photo, fetched one at a time, kept from strangers, copied whole into a report, and gone
// with the moment or the account. Runs the real service in Node, with made-up people.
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
    return { status: res.status, ...JSON.parse(await res.text()) };
  };
  const person = async (username) => {
    ipN++;
    const email = username + "@example.com";
    await call("POST", "/a/code", { email });
    const code = /(\d{6})/.exec([...mail].reverse().find((m) => m.to[0] === email).subject)[1];
    const v = await call("POST", "/a/verify", { email, code });
    const tok = (await call("POST", "/a/finish", { ticket: v.ticket, username })).session;
    return { tok, get: (p) => call("GET", p, null, tok), post: (p, b) => call("POST", p, b, tok) };
  };
  const mia = await person("mia"), sam = await person("sam"), lurker = await person("lurker");
  for (const p of [mia, sam, lurker]) await p.post("/a/f/profile", { adult: true });
  await mia.post("/a/f/ask", { username: "sam" }); await sam.post("/a/f/answer", { username: "mia", yes: true });

  // Made-up pictures: clean little JPEGs, each a little different so they can be told apart.
  const jpeg = (n, extra) => "data:image/jpeg;base64," + Buffer.from([0xff, 0xd8, ...(extra || []), 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xda, 0, 2, ...new Array(120).fill(n), 0xff, 0xd9]).toString("base64");
  const exif = [0xff, 0xe1, 0, 8, 69, 120, 105, 102, 0, 0];
  const day = new Date().toISOString().slice(0, 10);
  const set = (extra) => ({ day, item: "s20261128", kind: "photos", text: "Walk or jog on three days this week", pillar: "Move", col: "#a9c4b5", of: 3, days: [1, 2, 3], photos: [jpeg(1), jpeg(2), jpeg(3)], ...extra });

  check((await mia.post("/a/f/share", set({ item: "photo" }))).error === "bad_moment", "a card's photos need their own kind of item");
  check((await mia.post("/a/f/share", set({ text: "" }))).error === "bad_moment", "and the card's words");
  check((await mia.post("/a/f/share", set({ photos: [] }))).error === "bad_moment", "and at least one photo");
  check((await mia.post("/a/f/share", set({ photos: new Array(8).fill(jpeg(1)), days: [1, 2, 3, 4, 5, 6, 7, 8], of: 8 }))).error === "bad_moment", "never more than 7");
  check((await mia.post("/a/f/share", set({ photos: [jpeg(1), jpeg(2, exif), jpeg(3)] }))).error === "bad_moment", "every photo is checked: one carrying details (location, time, camera) stops them all");
  check((await mia.post("/a/f/share", set({ days: [1, 3] }))).error === "bad_moment", "each photo says which day of the card it was");
  check((await mia.post("/a/f/share", set({ days: [1, 2, 4] }))).error === "bad_moment", "and never a day past the card's last");
  const big = "data:image/jpeg;base64," + Buffer.from([0xff, 0xd8, 0xff, 0xda, 0, 2, ...new Array(320000).fill(5), 0xff, 0xd9]).toString("base64");
  check((await mia.post("/a/f/share", set({ photos: [big, big, big, big], days: [1, 2, 3, 4], of: 4 }))).error === "bad_moment", "all together they must fit in one go (the phone makes each smaller when there are more)");

  let r = await mia.post("/a/f/share", set({ cap: "Three walks done" }));
  check(r.ok && r.moment.kind === "photos" && r.moment.n === 3 && JSON.stringify(r.moment.days) === "[1,2,3]" && r.moment.of === 3 && r.moment.ph === true && r.moment.status === "Done" && typeof r.moment.at === "number", "shared as one moment, saying how many photos and which day each was (and still when it was shared)");
  check(!JSON.stringify(r.moment).includes("data:image"), "the feed carries notes, not the pictures");
  const id = r.moment.id;
  const feed = (await sam.get("/a/f/feed")).moments;
  check(feed.length === 1 && feed[0].id === id && feed[0].text === "Walk or jog on three days this week" && feed[0].n === 3, "a friend sees it in their feed");
  check((await sam.get(`/a/f/photo?id=${id}`)).data === jpeg(1) && (await sam.get(`/a/f/photo?id=${id}&i=1`)).data === jpeg(2) && (await sam.get(`/a/f/photo?id=${id}&i=2`)).data === jpeg(3), "each photo is fetched on its own, in order");
  check((await sam.get(`/a/f/photo?id=${id}&i=3`)).status === 404 && (await sam.get(`/a/f/photo?id=${id}&i=99`)).data === jpeg(1), "past the last there's nothing (and a silly number gives the first)");
  check((await lurker.get(`/a/f/photo?id=${id}&i=1`)).status === 404, "someone who isn't a friend can't fetch any of them");

  // Sharing again with fewer photos (one left out) replaces them all.
  r = await mia.post("/a/f/share", set({ photos: [jpeg(1), jpeg(3)], days: [1, 3] }));
  check(r.ok && r.again && r.moment.id === id && r.moment.n === 2 && JSON.stringify(r.moment.days) === "[1,3]", "sharing again with one left out updates the same moment");
  check((await sam.get(`/a/f/photo?id=${id}&i=1`)).data === jpeg(3) && (await sam.get(`/a/f/photo?id=${id}&i=2`)).status === 404, "and the photo left out is gone");
  // Editing just the caption keeps the photos and their days.
  r = await mia.post("/a/f/share", { day, item: "s20261128", kind: "photos", text: "Walk or jog on three days this week", pillar: "Move", of: 3, cap: "Legs are dead", edit: 1 });
  check(r.ok && r.moment.cap === "Legs are dead" && r.moment.n === 2 && JSON.stringify(r.moment.days) === "[1,3]" && (await sam.get(`/a/f/photo?id=${id}&i=1`)).data === jpeg(3), "an edit without the photos keeps them, with their days");

  // A report keeps a copy of every photo, for alex.
  check((await sam.post("/a/f/report", { moment: id, why: "hurtful" })).ok, "a friend can report it");
  const T = (method, path, body) => call(method, path, body, "made-up-tester-key-123", "198.51.100.77");
  let rl = await T("GET", "/t/reports");
  let rep = rl.open.find((x) => x.moment === id);
  check(rep && rep.photo === jpeg(1) && rep.photos.length === 1 && rep.photos[0] === jpeg(3) && rep.snap.kind === "photos", "the report keeps every photo for alex to see");
  await T("POST", "/t/report", { id: rep.id, act: "keep" });
  rl = await T("GET", "/t/reports");
  rep = rl.done.find((x) => x.moment === id);
  check(rep && !rep.photo && rep.photos.length === 0, "once alex has looked, the copies are let go");

  // Removing it takes every photo.
  await mia.post("/a/f/unshare", { id });
  check((await mia.get(`/a/f/photo?id=${id}`)).status === 404 && (await mia.get(`/a/f/photo?id=${id}&i=1`)).status === 404, "removing the moment takes all its photos");

  // Deleting the account takes them too.
  r = await mia.post("/a/f/share", set({}));
  const id2 = r.moment.id;
  await mia.post("/a/delete", {});
  const book = made["Accounts" + Object.keys(made).find((k) => k.startsWith("Accounts")).slice(8)];
  const left = book.sql.exec("SELECT COUNT(*) AS n FROM mphotos WHERE substr(moment, 1, 16) = ?", id2).toArray()[0].n;
  check(left === 0, "deleting the account takes every photo of every card");

  done();
})();
