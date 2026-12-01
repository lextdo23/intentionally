// A card's photos together in the app (alex 2026-12-01, thread "Share a week card's photos together"). Runs the real
// Daydeck service inside the test, with a pretend iPhone 15 Pro Max as Mia and a friend, Sam. Mia's "Walk or jog on
// three days this week" card has a photo on each of its days: ticking the last day puts the photos small in the card's
// foot with "Share with friends" under it; the share page has every photo ticked (tap one to leave it out) and shows
// the post as friends will see it; on Friends it's one moment you swipe through, "1/2" and dots, the card's words and
// which day on each photo; the profile grid marks it as more than one. SHOTS=1 saves pictures.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const { serve, checker, loadWorker, fakeSql } = require("./helpers.cjs");
const SHOTS = process.env.SHOTS ? path.join(__dirname, "..", "..", "card-photos-shots") : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const day = (n) => { const d = new Date(Date.now() - n * 864e5 - 4 * 3600e3); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

(async () => {
  const { check, done } = checker();
  const mod = await loadWorker(), worker = mod.default, made = {};
  const ns = (Cls, env) => ({ idFromName: (n) => n, get: (n) => made[Cls.name + n] ||= (() => { const sql = fakeSql(); return new Cls({ storage: { sql, deleteAll: async () => {} } }, env); })() });
  const env = { RESEND_API_KEY: "re_made_up", TESTER_KEY: "made-up-tester-key-123", EARLY_BEFORE: "1" }; env.ACCOUNTS = ns(mod.Accounts, env); env.VAULTS = ns(mod.Vault, env); env.TESTERS = ns(mod.Testers, env);
  const mail = [], realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => String(url).startsWith("https://api.resend.com/") ? (mail.push(JSON.parse(init.body)), new Response("{}")) : realFetch(url, init);
  let ip = 1;
  const call = async (method, p, body, token) => {
    const headers = { Origin: "https://daydeck.day", "CF-Connecting-IP": "198.51.100." + (ip++ % 200) };
    if (body) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = "Bearer " + token;
    const res = await worker.fetch(new Request("https://svc.example" + p, { method, headers, body: body ? JSON.stringify(body) : undefined }), env);
    return res.json();
  };
  const person = async (username) => {
    const email = username.replace(/\W/g, "") + "@example.com";
    await call("POST", "/a/code", { email });
    const code = /(\d{6})/.exec(mail.filter((m) => m.to[0] === email).pop().subject)[1];
    const v = await call("POST", "/a/verify", { email, code });
    const f = await call("POST", "/a/finish", { ticket: v.ticket, username });
    return { tok: f.session, user: f.user, post: (p, b) => call("POST", p, b, f.session), get: (p) => call("GET", p, null, f.session) };
  };
  const mia = await person("mia.k"), sam = await person("sam.w");
  await mia.post("/a/f/profile", { adult: true, name: "Mia", pic: "frog" });
  await sam.post("/a/f/profile", { adult: true, name: "Sam", pic: "bear" });
  await sam.post("/a/f/ask", { username: "mia.k" }); await mia.post("/a/f/answer", { username: "sam.w", yes: true });

  const server = await serve(), b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2, hasTouch: true });
  await ctx.route("https://intentionally-push.lextdo.workers.dev/**", async (route) => {
    const req = route.request(), u = new URL(req.url());
    if (!u.pathname.startsWith("/a/")) return route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}', headers: { "access-control-allow-origin": "*" } });
    if (u.pathname.startsWith("/a/p") || u.pathname === "/a/sync") return route.fulfill({ status: 503, contentType: "application/json", body: '{"error":"offline"}', headers: { "access-control-allow-origin": "*" } });   // backups aren't part of this
    const headers = { Origin: "https://daydeck.day", "CF-Connecting-IP": "192.0.2.9" };
    const auth = req.headers().authorization; if (auth) headers.Authorization = auth;
    if (req.postData()) headers["Content-Type"] = "application/json";
    const res = await worker.fetch(new Request("https://svc.example" + u.pathname + u.search, { method: req.method(), headers, body: req.postData() || undefined }), env);
    const extra = res.headers.get("X-Size") ? { "x-size": res.headers.get("X-Size"), "access-control-expose-headers": "X-Size" } : {};
    route.fulfill({ status: res.status, contentType: "application/json", body: await res.text(), headers: { "access-control-allow-origin": "*", ...extra } });
  });
  const p = await ctx.newPage(); const errors = []; p.on("pageerror", (e) => errors.push(e.message));
  const shot = async (n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png") }); };
  const quiet = () => p.evaluate(() => { document.querySelectorAll(".tip-layer, .sheet-host, .lu").forEach((e) => e.remove()); document.body.classList.remove("in-levelup"); });
  // A photo saved on the phone, as the camera would: a plain colour with a sun, so each can be told apart.
  const photo = (k, col) => p.evaluate(async ([k, col]) => { const ph = await import("./js/photos.js"); const c = document.createElement("canvas"); c.width = ph.W; c.height = ph.H; const x = c.getContext("2d"); x.fillStyle = col; x.fillRect(0, 0, c.width, c.height); x.fillStyle = "#f2c08f"; x.beginPath(); x.arc(540, 600, 200, 0, 7); x.fill(); await ph.save(k, c, { src: "lib" }); }, [k, col]);

  await p.goto(server.url);
  await p.evaluate(([tok, user]) => localStorage.setItem("daydeck-account", JSON.stringify({ token: tok, user, pic: { kind: "little", id: "smile" } })), [mia.tok, mia.user]);
  await p.evaluate(([days, k0]) => localStorage.setItem("daydeck", JSON.stringify({ v: 1, started: k0, days, pillars: ["Friends", "Move", "Rest"].map((name) => ({ name, mindsets: [] })), focus: ["Friends", "Move"],
    seen: { note: "x", setup: 1, testInvite: 1, notifCard: 1 }, notes: { sleepHint: 1 }, ph: { noted: 1 }, levels: { reset: 2, base: 0, l1: 0, seen: 9, opened: 9, tips: { days: 1, friends: 1, cards: 1, recap: 1, own: 1, boxes: 1, library: 1 } }, boxes: { open: 9 } })),
    [(() => { const d = {}; for (let i = 1; i < 9; i++) d[day(i)] = { sleep: { bed: 1380, wake: 420, rested: 3 }, mood: 4, card: { id: 1, done: true } };
      d[day(2)].card = { id: 460, done: true, how: 2, felt: ["Enjoyed it"], ticks: [day(2), day(1)] };
      d[day(0)] = { sleep: { bed: 1380, wake: 420, rested: 3 } }; return d; })(), day(8)]);
  await p.reload(); await p.waitForTimeout(1500);
  await photo(day(2), "#6b8f6a");                     // day one of the card: that day's own photo
  await photo(`${day(1)}~${day(2)}`, "#4a5b7d");      // day two: a second photo on that day
  const days = () => p.evaluate(() => JSON.parse(localStorage.getItem("daydeck")).days);
  check(!!(await days())[day(2)].ph && !!((await days())[day(1)].xph || {})[day(2)], "each day of the card keeps its own photo");

  // ---- The last day: tick it, add today's photo ----
  await p.reload(); await p.waitForTimeout(2500); await quiet();
  // With no new card while a week card runs (one card at a time), the week card is already in front.
  if (await p.$('.stack-top[aria-label^="Walk or jog"]')) { await p.click('.stack-top[aria-label^="Walk or jog"]', { force: true }); await p.waitForTimeout(1200); }
  check(/2 of 3 days/.test(await p.textContent(".stack-front")), "the card waits at 2 of 3 days");
  await p.click(".stack-front button.did", { force: true }); await p.waitForTimeout(1500);
  if (await p.$(".did-ask")) { await p.click(".did-ask .pill >> nth=0", { force: true }); await p.click(".did-ask .ok", { force: true }); await p.waitForTimeout(5000); }
  await photo(`${day(0)}~${day(2)}`, "#b6866b");      // day three: today's photo
  await p.reload(); await p.waitForTimeout(2500); await quiet();
  if (!(await p.$('.stack-front .card-minis'))) { await p.click('.stack-top[aria-label^="Walk or jog"]', { force: true }); await p.waitForTimeout(1200); }
  check((await p.$$(".stack-front .card-minis .card-mini")).length === 3, "once the last day is ticked, the three photos sit small in the card's foot");
  check(/Share with friends/.test(await p.textContent(".stack-under").catch(() => "")), "and \"Share with friends\" waits under the card");
  await shot("1-finished");

  // ---- The share page ----
  await p.click(".stack-under .share-link"); await p.waitForTimeout(1500);
  check(/Walk or jog/.test(await p.textContent(".fr-page:last-child .mo-pick")) && /3 photos/.test(await p.textContent(".fr-page:last-child")), "Share a moment offers the card's photos first");
  check((await p.$$(".fr-page:last-child .mo-set-th")).length === 3 && (await p.$$('.fr-page:last-child .mo-set-th[aria-pressed="true"]')).length === 3, "every photo from the card starts ticked");
  check((await p.$$(".fr-page:last-child .mo-prev .mo-slide")).length === 3 && (await p.$$(".fr-page:last-child .mo-prev .mo-dots i")).length === 3, "\"How friends will see it\" shows all three, with dots");
  check(/Move · Day 1 of 3/.test(await p.textContent(".fr-page:last-child .mo-prev .mo-slide >> nth=0")), "each photo carries its card and which day it was");
  await shot("2-share");
  await p.click(".fr-page:last-child .mo-set-th >> nth=1"); await p.waitForTimeout(400);
  check(await p.getAttribute(".fr-page:last-child .mo-set-th >> nth=1", "aria-pressed") === "false" && (await p.$$(".fr-page:last-child .mo-prev .mo-slide")).length === 2, "tapping one leaves it out, and the post shows two");
  for (const i of [0, 2]) await p.click(`.fr-page:last-child .mo-set-th >> nth=${i}`);
  await p.waitForTimeout(300);
  check((await p.$$('.fr-page:last-child .mo-set-th[aria-pressed="true"]')).length === 1, "one photo always stays in");
  await p.click(".fr-page:last-child .mo-set-th >> nth=0"); await p.waitForTimeout(300);   // back in: days 1 and 3 go
  await shot("3-left-out");
  await p.fill(".fr-page:last-child .mo-cap", "Three walks done");
  await p.click(".fr-page:last-child .fr-main"); await p.waitForTimeout(3000);
  const said = await p.evaluate(() => [...document.querySelectorAll(".toast, .fr-toast, .note-toast, [role=status]")].map((e) => e.textContent).join(" | "));
  if (said) console.log("  (the app said: " + said + ")");
  const feed = (await sam.get("/a/f/feed")).moments;
  const m = feed.find((x) => x.kind === "photos");
  check(m && m.n === 2 && JSON.stringify(m.days) === "[1,3]" && m.of === 3 && m.text && m.cap === "Three walks done", "Sam's feed has it as one moment: two photos, days 1 and 3 of 3");
  const ph1 = m && (await sam.get(`/a/f/photo?id=${m.id}&i=1`));
  check(ph1 && /^data:image\/jpeg;base64,/.test(ph1.data || ""), "each photo went as a small clean picture");

  // ---- On Friends: one moment, swiped through ----
  await p.click('#pill [data-tab="friends"]'); await p.waitForTimeout(2500); await quiet();
  const post = '#friends .mo-post:has(.mo-set)';
  check((await p.$$(`${post} .mo-slide`)).length === 2 && /1\/2/.test(await p.textContent(`${post} .mo-count`)), "on Friends it's one moment, \"1/2\" on the photo");
  check((await p.$$(`${post} .mo-acts .mo-dots i`)).length === 2, "with small dots under it, in the row with the sun");
  await p.waitForTimeout(1500);
  check(await p.$eval(`${post} .mo-slide img`, (i) => i.complete && i.naturalWidth > 0), "the first photo comes in");
  await shot("4-feed");
  await p.$eval(`${post} .mo-set`, (s) => { s.scrollLeft = s.clientWidth; s.dispatchEvent(new Event("scroll")); }); await p.waitForTimeout(1200);
  check(/2\/2/.test(await p.textContent(`${post} .mo-count`)) && await p.$eval(`${post} .mo-dots i:nth-child(2)`, (i) => i.classList.contains("on")), "swiping moves to the next photo, and the count and dots follow");
  check(/Day 3 of 3/.test(await p.textContent(`${post} .mo-slide >> nth=1`)), "the second photo says it was day 3 of 3");
  check(await p.$eval(`${post} .mo-slide >> nth=1 >> img`, (i) => i.complete && i.naturalWidth > 0).catch(() => false), "and its photo comes in too");
  await shot("5-feed-swiped");

  // ---- The profile grid ----
  await p.click('#pill [data-tab="you"]'); await p.waitForTimeout(2000); await quiet();
  check(!!(await p.$("#you .mo-cell .mo-many")), "on a profile grid it shows the first photo, marked as more than one");
  await shot("6-grid");

  check(!errors.length, "no errors" + (errors.length ? ": " + errors.join(" | ") : ""));
  await b.close(); server.close();
  done();
})();
