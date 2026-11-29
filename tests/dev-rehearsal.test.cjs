// Dev tools for @test, part two (alex 2026-11-29): types of day, and the new-user rehearsal (js/sandbox.js): the real
// account is set aside on the phone, the phone acts as a brand-new person, sign-up works with a dummy email and code,
// nothing reaches the Daydeck service, and the real account comes back exactly as it was. Made-up data only.
const { chromium } = require("playwright");
const { serve, checker } = require("./helpers.cjs");

(async () => {
  const { check, done } = checker();
  const server = await serve(), b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 430, height: 932 } });
  const hits = [];
  const user = { username: "test", email: "test@example.com", test: true, dev: true };
  await ctx.route("https://intentionally-push.lextdo.workers.dev/**", (r) => { hits.push(r.request().method() + " " + new URL(r.request().url()).pathname); r.fulfill({ status: 200, contentType: "application/json", body: r.request().url().endsWith("/a/me") ? JSON.stringify({ ok: true, user }) : '{"ok":true}', headers: { "access-control-allow-origin": "*" } }); });
  const p = await ctx.newPage(); const errors = []; p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(server.url);
  await p.evaluate((user) => {
    localStorage.setItem("daydeck-account", JSON.stringify({ token: "REAL", user }));
    localStorage.setItem("daydeck", JSON.stringify({ v: 1, started: "2026-11-01", days: { "2026-11-01": { mood: 4 } }, pillars: ["Love", "Move", "Friends"].map((name) => ({ name, mindsets: [] })), focus: ["Love", "Move"],
      seen: { note: "sleep", testInvite: 1, setup: 1, notifCard: 1 }, levels: { seen: 1, reset: 2, base: 0, l1: 0, tips: { days: 1, friends: 1, recap: 1, library: 1, own: 1 } } }));
  }, user);
  await p.reload(); await p.waitForTimeout(2500);

  // ---- Types of day ----
  const t = await p.evaluate(async () => {
    const dev = await import("./js/dev.js"), u = await import("./js/util.js"), store = await import("./js/store.js");
    const k = u.dayKey(), o = {};
    dev.typedDay(k, "great"); let d = store.get().days[k];
    o.great = d.mood === 6 && d.sleep.rested === 4 && d.card && d.card.done && d.card.felt.includes("Enjoyed it");
    dev.typedDay(k, "awful"); d = store.get().days[k];
    o.awful = d.mood === 0 && d.sleep.rested === 0 && d.sleep.tags.length === 2 && !d.card;
    dev.typedDay(k, "rough"); d = store.get().days[k]; o.rough = !!(d.card && d.card.id && !d.card.done) && d.mood === 1;
    dev.typedDay(k, "rest"); d = store.get().days[k]; o.rest = d.rest === true && d.mood === 3;
    dev.typedDay(k, "morning"); d = store.get().days[k]; o.morning = !!d.sleep && d.mood == null && !d.card;
    dev.typedDay(k, "missed"); o.missed = !store.get().days[k];
    dev.typedWeek(k, "rough"); const wk = [1, 2, 3, 4, 5, 6, 7].map((i) => store.get().days[u.addDays(k, -i)]);
    o.week = wk.filter(Boolean).length === 6 && wk.filter((x) => x && x.mood != null && x.mood <= 2).length >= 4;
    dev.removeSimulated(); store.save();
    o.clean = Object.keys(store.get().days).length === 1;
    return o;
  });
  for (const [n, ok] of Object.entries(t)) check(ok, "type of day: " + n);

  // ---- New-user rehearsal ----
  await p.evaluate(async () => { const dev = await import("./js/dev.js"); dev.startNewUser(21); });
  await p.reload(); await p.waitForTimeout(2500);
  hits.length = 0;
  const s1 = await p.evaluate(() => ({ acct: localStorage.getItem("daydeck-account"), days: Object.keys((JSON.parse(localStorage.getItem("daydeck") || "{}").days) || {}).length, hr: 0 }));
  check(!s1.acct && s1.days === 0, "the phone starts as a brand-new person (no account, no days)");
  check(!!(await p.$("#acct")), "and setup opens, as for anyone new");
  check(/New-user rehearsal/.test(await p.textContent(".dev-banner").catch(() => "")), "a line at the top says it's a rehearsal, over setup too");
  const hr = await p.evaluate(async () => { const c = await import("./js/clock.js"); return new Date(c.now()).getHours(); });
  check(hr === 21, "starting at 9 pm puts the pretend clock at 9 pm (" + hr + ")");

  // Sign-up with a dummy email and code, through the real account screens.
  // (The account part on its own, as setup uses it, so this doesn't depend on setup's other screens.)
  await p.evaluate(async () => { const a = await import("./js/account.js"); a.closeLayer("test"); await new Promise((r) => setTimeout(r, 600)); a.openLayer(() => {}, "Test"); a.accountPart({ dots: () => null, back: () => {}, next: () => {} }, {}); });
  await p.waitForTimeout(800);
  const top = () => p.locator("#acct .acct-screen:last-child");
  await p.fill("#acct input[type=email]", "dummy@example.com"); await top().locator("button", { hasText: "Continue" }).first().click(); await p.waitForTimeout(600);
  await p.fill("#acct .acct-code-input", "123456"); await p.waitForTimeout(900);
  check(/Pick a username/.test(await top().textContent()), "any email and the code 123456 get to the username");
  await p.fill("#acct .acct-name", "taken"); await p.waitForTimeout(900);
  check(await p.$eval("#acct .acct-at", (el) => el.classList.contains("bad")), "\"taken\" shows as a taken name");
  await p.fill("#acct .acct-name", "dummy.mia"); await p.waitForTimeout(900);
  await top().locator("button", { hasText: "Continue" }).first().click(); await p.waitForTimeout(900);
  const a = await p.evaluate(() => JSON.parse(localStorage.getItem("daydeck-account") || "{}"));
  check(a.token === "sandbox" && a.user && a.user.username === "dummy.mia" && !a.user.test && !a.user.dev, "it makes a pretend account (not a test account, so new-user flows all show)");
  await p.evaluate(async () => { const t = await import("./js/tester.js"); const st = (await import("./js/store.js")).get(); st.tester = { on: true, consent: 99, code: "T-X", key: "k", queue: [], sent: 0, all: true }; t.log("x"); await t.send(true); const s = await import("./js/sync.js"); s.now && await s.now(); });
  await p.waitForTimeout(3500);
  check(hits.length === 0, "nothing reached the Daydeck service during the rehearsal" + (hits.length ? ": " + [...new Set(hits)].join(", ") : ""));
  check(!!(await p.$(".devbtn.rehearse")) || !!(await p.$("#acct")), "the DEV button stays (marked as a rehearsal) so it can be ended");

  // ---- Back to the real account ----
  await p.evaluate(async () => { const dev = await import("./js/dev.js"); dev.endNewUser(); });
  await p.reload(); await p.waitForTimeout(2500);
  const r = await p.evaluate(() => ({ a: JSON.parse(localStorage.getItem("daydeck-account")), s: JSON.parse(localStorage.getItem("daydeck")), flag: localStorage.getItem("dd-dev-sandbox"), real: localStorage.getItem("dd-dev-real") }));
  check(r.a.token === "REAL" && r.a.user.username === "test" && r.s.days["2026-11-01"] && r.s.started === "2026-11-01", "Back to my real account brings everything back as it was");
  check(!r.flag && !r.real, "and leaves nothing of the rehearsal behind");
  check(!!(await p.$(".devbtn:not(.rehearse)")) && !(await p.$(".dev-banner")), "the usual DEV button, and no rehearsal line");
  check(!errors.length, "no errors on the page" + (errors.length ? ": " + errors.join("; ") : ""));
  await b.close(); server.close && server.close();
  done();
})();
