// Dev accounts (alex 2026-11-28: "make @test a dev account, so it can simulate days, simulate features"). The service
// marks them by username (DEV_NAMES in push/accounts.js); only they get the Dev tools button, they're always test
// accounts too (never in tester data), and the tools write days the way real check-ins do. Made-up data only.
const { chromium } = require("playwright");
const { serve, checker, loadWorker, fakeSql } = require("./helpers.cjs");
const fs = require("fs"), path = require("path");

(async () => {
  const { check, done } = checker();

  // ---- The service: only @test (and names on the list) is dev ----
  const src = fs.readFileSync(path.join(__dirname, "..", "push", "accounts.js"), "utf8");
  check(/const DEV_NAMES = \[[^\]]*"test"[,\]]/.test(src), "@test is on the dev list");
  check(/const DEV_NAMES = \[[^\]]*"test1"/.test(src), "@test1 is on the dev list (alex 2026-12-04)");
  const mod = await loadWorker(), made = {};
  const ns = (Cls) => ({ idFromName: (n) => n, get: (n) => made[Cls.name + n] ||= new Cls({ storage: { sql: fakeSql(), deleteAll: async () => {} } }, {}) });
  const book = ns(mod.Accounts).get("book");
  const u = (name) => ({ name, email: name + "@example.com", name_at: 0, made: Date.now() });
  const t = await book.publicUser(u("test"));
  check(t.dev === true && t.test === true, "@test is a dev account, and a test account too (never in tester data)");
  const m = await book.publicUser(u("mia"));
  check(m.dev === false && m.test === false, "everyone else is neither");
  check((await book.publicUser(u("tester"))).dev === false, "a name that only starts with test isn't dev");

  // ---- The app ----
  const server = await serve(), b = await chromium.launch();
  const sent = [];
  const page = async (user) => {
    const ctx = await b.newContext({ viewport: { width: 430, height: 932 } });
    await ctx.route("https://intentionally-push.lextdo.workers.dev/**", (r) => { if (r.request().url().includes("/t/send")) sent.push(1); r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}', headers: { "access-control-allow-origin": "*" } }); });
    await ctx.route("https://intentionally-push.lextdo.workers.dev/a/me", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, user, passkeys: 0 }), headers: { "access-control-allow-origin": "*" } }));
    const p = await ctx.newPage(); p.errors = []; p.on("pageerror", (e) => p.errors.push(e.message));
    await p.goto(server.url);
    await p.evaluate((user) => {
      localStorage.setItem("daydeck-account", JSON.stringify({ token: "T", user }));
      localStorage.setItem("daydeck", JSON.stringify({ v: 1, started: null, days: {}, pillars: ["Love", "Move", "Friends"].map((name) => ({ name, mindsets: [] })), focus: ["Love", "Move"], seen: { note: "sleep", testInvite: 1, setup: 1, notifCard: 1 }, levels: { seen: 1, reset: 2, base: 0, l1: 0, tips: { days: 1, friends: 1, recap: 1, library: 1, own: 1 } },
        tester: { on: true, consent: 99, code: "T-TEST", key: "k", queue: [], sent: 0, all: true } }));
    }, user);
    await p.reload(); await p.waitForTimeout(2500);
    return p;
  };

  const normal = await page({ username: "mia", email: "mia@example.com", test: false, dev: false });
  check(!(await normal.$(".devbtn")), "a normal account never sees the Dev button");
  const tonly = await page({ username: "alex.test", email: "x@example.com", test: true, dev: false });
  check(!(await tonly.$(".devbtn")), "nor does a test account that isn't dev");

  sent.length = 0;
  const p = await page({ username: "test", email: "test@example.com", test: true, dev: true });
  check(!(await p.$(".devbtn")), "the DEV button is hidden by default (alex 2026-12-04)");
  const box = await p.locator(".dd-mark").boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.mouse.down(); await p.waitForTimeout(900); await p.mouse.up(); await p.waitForTimeout(600);
  check(await p.isVisible("text=Dev tools"), "holding the wordmark opens the Dev tools sheet" + (p.errors.length ? ": " + p.errors.join("; ") : ""));
  await p.locator("label.dev-switch", { hasText: "Show the DEV button" }).locator("input").check(); await p.waitForTimeout(400);
  await p.locator(".sheet-host button.btn-main", { hasText: "Done" }).click(); await p.waitForTimeout(700);
  check(!!(await p.$(".devbtn")), "switching it on in Dev tools shows the DEV button");
  await p.click(".devbtn"); await p.waitForTimeout(600);
  check(await p.isVisible("text=Dev tools"), "and the button opens Dev tools");

  const r = await p.evaluate(async () => {
    const dev = await import("./js/dev.js"), levels = await import("./js/levels.js"), util = await import("./js/util.js"), store = await import("./js/store.js"), clock = await import("./js/clock.js");
    const out = {};
    const k0 = util.dayKey();
    dev.fullDay(k0); store.save();
    const d = store.get().days[k0];
    out.full = !!(d.sleep && d.card && d.card.id && d.card.done && d.card.felt.length && d.mood != null && d.feel.length && d.dev);
    out.pts = levels.total();
    // Time travel
    const before = clock.now();
    [...document.querySelectorAll(".dev-chip")].find((x) => x.textContent === "+ 1 day").click();
    out.dayMoved = util.dayKey() === util.addDays(k0, 1) && Math.round((clock.now() - before) / 864e5) === 1;
    [...document.querySelectorAll(".dev-chip")].find((x) => x.textContent === "8 pm").click();
    out.hour = new Date(clock.now()).getHours() === 20 && util.dayKey() === util.addDays(k0, 1);
    [...document.querySelectorAll(".dev-chip")].find((x) => x.textContent === "Real time").click();
    out.real = util.dayKey() === k0 && store.get().test.offset === 0;
    // Cards waiting on home
    const later = await import("./js/later.js");
    dev.addDateCard(k0, 0); dev.addWeekCard(k0);
    const w = later.stack(k0);
    out.stack = w.length === 2 && w[0].today && w.some((x) => x.kind === "week");
    out.cleared = dev.clearStack(k0) === 2 && later.stack(k0).length === 0;
    // A card really drawn (not made up here) is cleared too (alex 2026-12-04: "clear waiting card doesn't clear").
    const f2 = util.addDays(k0, -2), id = Object.keys(later.LATER).map(Number).find((n) => later.LATER[n].k === "date");
    store.get().days[f2] = { card: { id, hands: [[id]], done: true, when: util.addDays(k0, 3) } };
    out.clearedReal = later.stack(k0).length === 1 && dev.clearStack(k0) === 1 && later.stack(k0).length === 0;
    // Crumbs (alex 2026-12-04): a past day gets a few near how it went; today's stay before now; made-up days can carry them
    const kt = util.dayKey(), kc = util.addDays(kt, -3); dev.typedDay(kc, "good"); dev.crumbsFor(kc, 3);
    const cr = store.get().days[kc].crumbs || [];
    out.crumbs = cr.length === 3 && cr.every((c) => c.f === -1 || c.f >= 2) && (dev.crumbsFor(kt, 7), (store.get().days[kt].crumbs || []).every((c) => c.t < clock.now()));
    dev.clearCrumbs(kt); out.crumbsClear = !store.get().days[kt].crumbs;
    dev.setCrumbsOnDays(true); dev.typedDay(util.addDays(kt, -2), "okay"); out.crumbsDays = (store.get().days[util.addDays(kt, -2)].crumbs || []).length > 0; dev.setCrumbsOnDays(false);
    // Boxes waiting can be taken away (alex 2026-12-04)
    const boxes = await import("./js/boxes.js");
    dev.giveBox(); dev.giveBox(); boxes.addFriendBox("Mia");
    const bx0 = boxes.waiting(); dev.removeBox(); const one = boxes.waiting(); dev.removeBox(true);
    out.boxesGone = bx0 >= 3 && one === bx0 - 1 && boxes.waiting() === 0;
    // Start today from the beginning (alex 2026-12-04): an empty today at 8 am
    dev.fullDay(util.dayKey()); dev.startToday();
    out.fresh = !store.get().days[util.dayKey()] && new Date(clock.now()).getHours() === 8;
    dev.realTime();
    // Types of month (alex 2026-12-04): low, then high; week by week; checking in some days
    const k1 = util.dayKey(), avg = (from) => { const m = [0, 1, 2, 3, 4, 5, 6].map((i) => store.get().days[util.addDays(k1, from + i)]).filter((d) => d && d.mood != null).map((d) => d.mood); return m.reduce((a, b) => a + b, 0) / (m.length || 1); };
    dev.typedMonth(k1, dev.MONTHS.lowhigh.weeks, "every");
    const all = Array.from({ length: 28 }, (_, i) => store.get().days[util.addDays(k1, i - 28)]);
    out.month = all.every((d) => d && d.dev) && avg(-28) < avg(-7);
    out.monthSome = dev.monthDays(["okay", "okay", "okay", "okay"], "some").filter((t) => t === "missed").length === 12;
    out.monthUI = /Type of month/.test(document.body.textContent) && document.querySelectorAll(".dev-sel").length === 5;
    // Levels
    dev.setLevel(5); out.lv5 = levels.level().level === 5 && levels.level().into === 0;
    out.libOpen = levels.isOpen("library");
    dev.setStrict(true); dev.setLevel(2);
    out.strict = levels.isOpen("days") && levels.isOpen("friends") && !levels.isOpen("library");   // Friends is open from day one (alex 2026-11-28)
    dev.setStrict(false); out.allBack = levels.isOpen("library");
    // Simulated past days count, and come off again
    for (let i = 7; i >= 1; i--) dev.fullDay(util.addDays(k0, -i));
    store.get().days["2020-01-01"] = { mood: 3 };   // a real day stays
    out.sims = Object.values(store.get().days).filter((d) => d && (d.dev || d.sample)).length;
    out.removed = dev.removeSimulated(); out.realKept = !!store.get().days["2020-01-01"]; out.left = Object.values(store.get().days).filter((d) => d && (d.dev || d.sample)).length;
    out.syncSkips = JSON.stringify(Object.keys(store.get())).includes("test");
    return out;
  });
  check(r.full, "Full day writes a morning, a drawn and done card, and an evening, like real check-ins");
  check(r.pts >= 6, "and it earns real points (" + r.pts + ")");
  check(r.dayMoved, "+ 1 day moves the app's clock to tomorrow");
  check(r.hour, "8 pm sets the hour on the simulated day");
  check(r.real, "Real time brings the clock back");
  check(r.stack, "Date card today and Week card put two cards behind today's card (the date in front)");
  check(r.crumbs, "a good day gets crumbs near how it went, and today's are never later than now");
  check(r.crumbsClear, "Clear today's crumbs takes them away");
  check(r.crumbsDays, "with Crumbs on made-up days, a type of day drops crumbs too");
  check(r.boxesGone, "Remove a box takes one away, Remove all boxes takes the rest (level and friend boxes)");
  check(r.fresh, "Start today from the beginning empties today and sets the clock to 8 am");
  check(r.month, "Low, then high makes 28 made-up days ending yesterday, lower at the start than the end");
  check(r.monthSome, "checking in some days leaves 3 days a week out");
  check(r.monthUI, "Dev tools shows Type of month with a pick for each week and how often they check in");
  check(r.cleared, "Clear waiting cards takes them away again");
  check(r.clearedReal, "and takes away a card that was really drawn, not only made-up ones");
  check(r.lv5, "Level 5 jumps straight to the start of level 5");
  check(r.libOpen, "with everything open by default for a dev account");
  check(r.strict, "Real levels locks each feature until its level, like a new person");
  check(r.allBack, "switching it off opens everything again");
  check(r.removed === r.sims && r.sims > 8 && !r.left && r.realKept, "Remove simulated days takes only the made-up days (" + r.removed + ")");
  const q = await p.evaluate(async () => { const t = await import("./js/tester.js"); t.log("x"); await t.send(true); return JSON.parse(localStorage.getItem("daydeck")).tester.queue.length; });
  check(q === 0 && sent.length === 0, "tester mode records and sends nothing from a dev account");
  for (const x of [normal, tonly, p]) check(!x.errors.length, "no errors on the page" + (x.errors.length ? ": " + x.errors.join("; ") : ""));
  await p.evaluate(async () => { (await import("./js/dev.js")).startToday(); }); await p.reload(); await p.waitForTimeout(2500);
  check(await p.isVisible("button.btn-main:has-text('Start your day')"), "after it, home shows Start your day");
  if (process.env.SHOTS) { await p.evaluate(async () => { document.querySelectorAll(".sheet-host").forEach((e) => e.remove()); (await import("./js/dev.js")).open(); }); await p.waitForTimeout(700); await p.screenshot({ path: path.join(__dirname, "shots-dev.png"), fullPage: false });
    await p.evaluate(() => [...document.querySelectorAll(".dev-sec h3")].find((x) => x.textContent === "Type of month")?.scrollIntoView()); await p.waitForTimeout(300); await p.screenshot({ path: path.join(__dirname, "shots-dev-month.png"), fullPage: false }); }
  await b.close(); server.close && server.close();
  done();
})();
