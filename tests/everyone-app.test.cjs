// Moments for everyone in the app (alex 2026-12-04): alex's own account (@alex) shares with Friends or Everyone, changes
// old moments from the ••• menu, and has Personal and Everyone tabs on its profile. Someone who isn't alex's friend sees
// alex's moments for everyone in their feed (marked "Everyone") and on alex's profile; nobody else gets the choice.
const { chromium } = require("playwright");
const { serve, checker, loadWorker, fakeSql } = require("./helpers.cjs");
const day = (n) => { const d = new Date(Date.now() - n * 864e5 - 4 * 3600e3); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

(async () => {
  const { check, done } = checker();
  // ---- The real service, in Node ----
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
  const alex = await person("alex"), close = await person("close"), zoe = await person("zoe");
  for (const [x, n] of [[alex, "Alex"], [close, "Close"], [zoe, "Zoe"]]) await x.post("/a/f/profile", { adult: true, name: n });
  await alex.post("/a/f/ask", { username: "close" }); await close.post("/a/f/answer", { username: "alex", yes: true });
  await alex.post("/a/f/share", { day: day(1), item: "rest", kind: "rest", status: "Rested", cap: "Hello everyone", aud: "all" });
  await alex.post("/a/f/share", { day: day(2), item: "rest", kind: "rest", status: "Rested", cap: "Just for my friends" });
  const zoeSees = async () => ((await zoe.get("/a/f/feed")).moments || []).filter((m) => m.by.username === "alex").map((m) => m.cap);

  // ---- The app, on a pretend iPhone, talking to that service ----
  const server = await serve(), b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 1, hasTouch: true });
  await ctx.route("https://intentionally-push.lextdo.workers.dev/**", async (route) => {
    const req = route.request(), u = new URL(req.url());
    if (!u.pathname.startsWith("/a/")) return route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}', headers: { "access-control-allow-origin": "*" } });
    const headers = { Origin: "https://daydeck.day", "CF-Connecting-IP": "192.0.2.9" };
    const auth = req.headers().authorization; if (auth) headers.Authorization = auth;
    if (req.postData()) headers["Content-Type"] = "application/json";
    const res = await worker.fetch(new Request("https://svc.example" + u.pathname + u.search, { method: req.method(), headers, body: req.postData() || undefined }), env);
    route.fulfill({ status: res.status, contentType: "application/json", body: await res.text(), headers: { "access-control-allow-origin": "*" } });
  });
  const p = await ctx.newPage(); const errors = []; p.on("pageerror", (e) => errors.push(e.message));
  const signIn = (x) => p.evaluate(([tok, user]) => { localStorage.clear(); localStorage.setItem("daydeck-account", JSON.stringify({ token: tok, user, pic: { kind: "little", id: "smile" } })); }, [x.tok, x.user]);
  const daysFull = (n) => { const d = {}; for (let i = 1; i <= n; i++) d[day(i)] = { sleep: { q: 3 }, card: { id: i, done: true }, mood: 4 }; return d; };
  const setDays = () => p.evaluate((days) => localStorage.setItem("daydeck", JSON.stringify({ v: 1, started: Object.keys(days).sort()[0], days, pillars: ["Friends", "Rest", "Move"], focus: ["Friends", "Rest"], seen: { note: "sleep", testInvite: 1 }, levels: { reset: 2, base: 0, opened: 9, seen: 9, l1: 0, tips: { days: 1, own: 1 } } })), daysFull(5));
  const quiet = () => p.evaluate(() => { for (const e of document.querySelectorAll(".tip-layer, .sheet-host, .lu")) e.remove(); document.body.classList.remove("in-levelup"); });
  const pagesAway = async () => { await p.reload(); await p.waitForTimeout(1800); await quiet(); };
  const tab = async (t) => { await p.click(`#pill [data-tab="${t}"]`); await p.waitForTimeout(900); };
  const as = async (x) => { await signIn(x); await setDays(); await p.reload(); await p.waitForTimeout(1800); await quiet(); };
  const top = ".fr-page:last-child";
  const shot = async (n) => { if (process.env.SHOTS) await p.screenshot({ path: `${__dirname}/../../everyone-${n}.png` }); };
  const openShareOn = async (k) => {
    await p.click("#pill .pill-share"); await p.waitForTimeout(800);
    await p.click(`${top} .mo-day[data-day="${k}"]`); await p.waitForTimeout(700);
  };

  await p.goto(server.url);
  // ---- alex ----
  await as(alex);
  await tab("you"); await p.waitForTimeout(800);
  check(!!(await p.$('#you .fr-prof-tabs [role="tab"]:has-text("Personal")')) && !!(await p.$('#you .fr-prof-tabs [role="tab"]:has-text("Everyone")')), "alex's own profile has Personal and Everyone tabs");
  await shot("1-profile");
  check((await p.$$("#you .mo-grid .mo-cell")).length === 1, "Personal shows the friends moment only");
  await p.click('#you .fr-prof-tabs [role="tab"]:has-text("Everyone")'); await p.waitForTimeout(400);
  check((await p.$$("#you .mo-grid .mo-cell")).length === 1 && (await p.$eval("#you .fr-prof-tabs", (e) => e.querySelector('[aria-selected="true"]').textContent)) === "Everyone", "Everyone shows the moment shared with everyone");
  // Change the friends one to everyone from its ••• menu, and back.
  // Edit and Add friends sit above the tabs, not under the grid (alex 2026-12-05).
  check(await p.$eval("#you .fr-prof", (e) => { const b = e.querySelector(".fr-prof-btns"), t = e.querySelector(".fr-prof-tabs"); return !!b && !!t && b.nextElementSibling === t; }), "Edit and Add friends sit just above the tabs");
  // Settings, Social has alex's switch to hide the tabs, for screenshots (alex 2026-12-05).
  await p.click('#you button[aria-label="Settings"]'); await p.waitForTimeout(900);
  check(!!(await p.$('button.switch[aria-label="Personal and Everyone tabs"]')), "alex's Settings has the Personal and Everyone tabs switch");
  await pagesAway(); await tab("you"); await p.waitForTimeout(800);
  await p.evaluate(async () => (await import("./js/friends.js")).setMakerTabs(false)); await p.waitForTimeout(500);
  check(!(await p.$("#you .fr-prof-tabs")) && /What you've shared/.test(await p.textContent("#you")) && (await p.$$("#you .mo-grid .mo-cell")).length === 2, "with it off, alex's own profile looks like everyone else's: every moment, no tabs");
  await p.evaluate(async () => (await import("./js/friends.js")).setMakerTabs(true)); await p.waitForTimeout(500);
  check(!!(await p.$("#you .fr-prof-tabs")), "and back on, the tabs come back");
  await p.click('#you .fr-prof-tabs [role="tab"]:has-text("Personal")'); await p.waitForTimeout(300);
  await p.click("#you .mo-cell"); await p.waitForTimeout(900);
  await p.click(`${top} .mo-more`); await p.waitForTimeout(500);
  check(!!(await p.$('.sheet-host:last-child button:has-text("Share with everyone")')), "alex's own moment's ••• menu offers Share with everyone");
  await p.click('.sheet-host:last-child button:has-text("Share with everyone")'); await p.waitForTimeout(900);
  check(/Everyone/.test(await p.textContent(`${top} .mo-when`)), "then the moment says Everyone beside its time");
  check((await zoeSees()).includes("Just for my friends"), "and everyone can see it");
  await p.click(`${top} .mo-more`); await p.waitForTimeout(500);
  await p.click('.sheet-host:last-child button:has-text("Make it friends only")'); await p.waitForTimeout(900);
  check(!(await zoeSees()).includes("Just for my friends"), "Make it friends only takes it back to friends");
  await pagesAway();
  // The share screen.
  await tab("friends");
  await openShareOn(day(3));
  check(/Who sees it/.test(await p.textContent(top)) && /Only your friends will see it/.test(await p.textContent(top)), "alex's share screen asks who sees it, Friends to start");
  await p.click(`${top} .mo-pos:has-text("Everyone")`); await p.waitForTimeout(400);
  await p.$eval(`${top} .fr-main`, (el) => el.scrollIntoView({ block: "end" })); await p.waitForTimeout(300); await shot("2-share");
  check(/Everyone on Daydeck will see it/.test(await p.textContent(top)) && /Share with everyone/.test(await p.textContent(`${top} .fr-main`)), "picking Everyone says so, and the button says Share with everyone");
  await p.click(`${top} .fr-main`); await p.waitForTimeout(1200);
  check((await zoeSees()).length === 2, "it's shared with everyone");

  // ---- zoe, not alex's friend ----
  await as(zoe);
  await tab("friends"); await p.waitForTimeout(1000);
  await shot("3-feed");
  const posts = await p.$$eval("#friends .mo-post", (els) => els.map((e) => e.textContent));
  check(posts.some((t) => /Hello everyone/.test(t) && /Everyone/.test(t)) && !posts.some((t) => /Just for my friends/.test(t)), "someone who isn't alex's friend sees alex's moments for everyone in their feed, marked Everyone, not the friends one");
  await p.click('#friends .mo-post:has-text("Hello everyone") .mo-who'); await p.waitForTimeout(1200);
  check(/Shared with everyone/.test(await p.textContent(top)) && (await p.$$(`${top} .mo-grid .mo-cell`)).length === 2 && !(await p.$(`${top} .fr-prof-tabs`)), "alex's profile shows them the moments for everyone, without the tabs");
  await pagesAway(); await tab("friends");
  await openShareOn(day(3));
  check(!/Who sees it/.test(await p.textContent(top)), "nobody else gets the choice");

  // ---- close, alex's friend: just the friends-only moments, no tabs (alex 2026-12-05) ----
  await as(close);
  await tab("friends"); await p.waitForTimeout(1000);
  await p.click('#friends .mo-post:has-text("Just for my friends") .mo-who'); await p.waitForTimeout(1200);
  check(!(await p.$(`${top} .fr-prof-tabs`)) && (await p.$$(`${top} .mo-grid .mo-cell`)).length === 1, "alex's friends see only the friends-only moments, without the tabs");

  check(!errors.length, "no errors" + (errors.length ? ": " + errors.join(" | ") : ""));
  await b.close(); server.close(); globalThis.fetch = realFetch;
  done();
})();
