// The week's focus (alex 2026-12-03, js/focus.js): picking a focus, two of the three morning cards for it, the fan of
// the week's cards on home, the box in the card's place once it's done (what they did, or the line through time,
// taking turns), a change at the Sunday recap starting on Monday, and the card flying into the fan with no errors.
// Made-up data only.
const { chromium } = require("playwright");
const { serve, checker } = require("./helpers.cjs");

(async () => {
  const server = await serve(), { check, done } = checker();
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 430, height: 932 }, serviceWorkers: "block", timezoneId: "Australia/Sydney" });
  await ctx.addInitScript(() => { localStorage.setItem("daydeck-account", JSON.stringify({ skip: 1 })); localStorage.setItem("daydeck-focus-test", "1"); });
  await ctx.clock.install({ time: new Date("2026-12-01T15:00:00+11:00") });   // a Tuesday
  await ctx.route("https://intentionally-push.lextdo.workers.dev/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}', headers: { "access-control-allow-origin": "*" } }));
  const p = await ctx.newPage(); const errors = []; p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await p.goto(server.url);
  await p.evaluate(() => localStorage.setItem("daydeck", JSON.stringify({ v: 1, started: "2026-11-05", seen: { note: "sleep", testInvite: 1, crumbsOffer: 1, notifCard: 1, setup: 1, addFriend: 1, when: 1 },
    levels: { keepAll: true }, pillars: [{ name: "Move", mindsets: ["Sit too much"] }, { name: "Rest", mindsets: ["Better sleep"] }, { name: "Friends", mindsets: [] }], days: {} })));
  await p.reload(); await p.waitForTimeout(1200);

  const r = await p.evaluate(async () => {
    const store = await import("./js/store.js"), f = await import("./js/focus.js"), deck = await import("./js/deck.js"), u = await import("./js/util.js");
    const s = store.get(), k = u.dayKey(), o = {};
    o.offBefore = !f.on() && f.askDue(k);
    o.choices = f.choices().map((c) => f.title(c)).join("|");
    f.set({ p: "Move", m: "Sit too much" }, null, "test");
    o.on = f.on() && s.focus.from === "2026-11-30" && f.title(s.focus) === "Sitting less" && !f.askDue(k);
    // Two of three for the focus, every time (tomorrow, so the starter deck is long past).
    const t = u.addDays(k, 1); let two = true;
    for (let i = 0; i < 20; i++) { const h = deck.draw3([], t); if (h.length !== 3 || h.filter((id) => deck.fitsFocus(id, "Move", "Sit too much")).length < 2) two = false; }
    o.two = two;
    // A second focus takes the third spot.
    f.set({ p: "Move", m: "Sit too much" }, { p: "Rest", m: "Better sleep" }, "test");
    let third = true;
    for (let i = 0; i < 20; i++) { const h = deck.draw3([], t); if (!h.some((id) => deck.fitsFocus(id, "Rest", "Better sleep"))) third = false; }
    o.third = third && s.focus.from === "2026-11-30";   // keeping the same main focus keeps its week
    // The week: Monday's card done, today's not yet.
    s.days[u.addDays(k, -1)] = { card: { id: 122, hands: [[122]], done: true, felt: ["Calmer"] } };
    s.days[k] = { sleep: { rested: 2, at: Date.now() }, card: { id: 122, hands: [[122]] } };
    store.save();
    o.count = f.week(k).filter((d) => d.done).length === 1 && f.countWords(1) === "1 of 4 this week";
    // Changed at the recap: it starts next Monday (on a Sunday) and the week counts from there.
    const fake = JSON.parse(JSON.stringify(s.focus));
    f.set({ p: "Friends", m: null }, null, "recap");
    o.recapMonday = s.focus.from === "2026-11-30";   // a Tuesday's recap is for last week: this Monday
    s.focus = fake; store.save();
    return o;
  });
  check(r.offBefore, "someone already using Daydeck with no focus is asked");
  check(r.choices === "Sitting less|Better sleep|Friends", "the choices are their mindsets, or the whole pillar");
  check(r.on, "picking one saves it from this Monday and stops the asking");
  check(r.two, "two of the three morning cards are for the focus");
  check(r.third, "a second focus takes the third spot, and keeping the main one keeps its week");
  check(r.count, "the week counts done cards: \"1 of 4 this week\"");
  check(r.recapMonday, "a focus changed at the recap starts on a Monday");

  // Home: the fan, then "I did it" flies the card in and the box takes its place.
  await p.reload(); await p.waitForTimeout(2000);
  check(await p.locator(".fa .fan .wc").count() === 7 && await p.locator(".fan .wc.done").count() === 1, "home shows the fan: seven spots, Monday's filled");
  check(!(await p.locator("#home .lv-row").count()) && await p.locator("#pill .pill-you.lv .lv-tag").count() === 1, "the level row leaves home for a ring and tag on the You picture");
  await p.locator(".home-card .did").click({ force: true }); await p.waitForTimeout(1200);
  await p.locator("button", { hasText: "More energy" }).first().click({ force: true }); await p.waitForTimeout(300);
  await p.locator("button:text-is('Done')").click({ force: true });
  await p.waitForSelector(".fbox", { timeout: 12000 });
  check(await p.locator(".fan .wc.done").count() === 2 && /2 of 4 this week/.test(await p.locator(".fa-l").innerText()), "the card lands in the fan and the count goes up");
  check(await p.locator(".fbox .fb-cam").count() === 1 && /Take a photo of/.test(await p.locator(".fbox").innerText()), "the box asks for a photo, with what to take");
  const t = await p.evaluate(async () => { const s = (await import("./js/store.js")).get(); return s.days[(await import("./js/util.js")).dayKey()].card; });
  check(t.done !== false && t.felt && t.felt[0] === "More energy", "the card is saved as done, with how it felt");

  // The line through time: the same feeling before, and never two days running.
  const v = await p.evaluate(async () => {
    const store = await import("./js/store.js"), f = await import("./js/focus.js"), u = await import("./js/util.js");
    const s = store.get(), k = u.dayKey(), ago = (n) => u.addDays(k, -n);
    s.days[ago(8)] = { card: { id: 122, hands: [[122]], done: true, felt: ["More energy"] } };
    s.fanBox = null; const a = f.boxFor(k).v;
    s.fanBox = { k: ago(1), v: "d" }; const b = f.boxFor(k).v;
    s.days[k].card.felt = ["Hard"]; s.fanBox = null; const c = f.boxFor(k).v;
    s.days[k].card.felt = ["More energy"]; s.fanBox = null; store.save();
    return { a, b, c };
  });
  check(v.a === "d", "a card that brought the same feeling before gets the line through time");
  check(v.b === "1b", "never two days running");
  check(v.c === "1b", "a card that took a lot always gets what they did");

  // The picker: C3, with the Sunday note and a named button.
  await p.evaluate(async () => (await import("./js/focus.js")).pick({ why: "ask" })); await p.waitForTimeout(700);
  const txt = await p.locator(".sheet").innerText();
  check(/Your focus this week/.test(txt) && /You can change it every Sunday, after your weekly recap\./.test(txt) && !/Start my week/.test(txt), "the picker says when it can change, and never \"Start my week\"");
  check(/Focus on Sitting less/.test(txt) && await p.locator(".fo-row.on").count() === 1 && await p.locator(".fo-row.on2").count() === 1, "the button names the focus, and both picks show");

  // The rest of the week (alex 2026-12-04): late-week starts, week cards, rest days.
  const w = await p.evaluate(async () => {
    const store = await import("./js/store.js"), f = await import("./js/focus.js"), u = await import("./js/util.js");
    const s = store.get(), k = u.dayKey(), o = {};
    o.tue = f.startFor("ask", "2026-12-01") === "2026-11-30";
    // alex 2026-12-05: always this week, ending on the coming Sunday.
    o.thu = f.startFor("ask", "2026-12-03") === "2026-11-30" && f.startFor("setup", "2026-12-06") === "2026-11-30";
    o.recap = f.startFor("recap", "2026-12-06") === "2026-12-07" && f.startFor("recap", "2026-12-07") === "2026-12-07";
    const keep = JSON.parse(JSON.stringify(s.focus));
    s.focus.from = "2026-12-07"; o.early = f.early(k) && f.countWords(2, k) === "2 this week";
    // Picked on the Saturday of this week: four can't be reached, so no "of 4".
    s.focus.from = f.monday(k); s.focus.at = u.addDays(f.monday(k), 5); o.short = f.shortWeek(k) && f.countWords(2, k) === "2 this week";
    s.focus.at = f.monday(k); o.full = !f.shortWeek(k) && f.countWords(2, k) === "2 of 4 this week";
    s.focus = keep;
    // A week card drawn Monday and ticked today fills today's spot too.
    const mon = u.addDays(k, -1), was = s.days[mon], wasT = s.days[k];
    s.days[mon] = { card: { id: 460, hands: [[460]], done: true, ticks: [mon, k], felt: ["Enjoyed it"] } }; s.days[k] = {};
    o.ticks = f.week(k).filter((d) => d.done).map((d) => d.k).join() === [mon, k].join();
    s.days[k] = { rest: true }; o.rest = f.week(k).filter((d) => d.done).length === 1 && !!f.restBox(k);
    s.days[mon] = was; s.days[k] = wasT; store.save();
    return o;
  });
  check(w.tue, "picked Monday to Wednesday, this week is week 1");
  check(w.thu, "picked any day, the week is this week, ending on the coming Sunday");
  check(w.short, "picked Friday to Sunday, it says \"2 this week\", never \"of 4\"");
  check(w.full, "picked Monday, it counts \"2 of 4\"");
  check(w.recap, "changed at the recap, it starts the next Monday");
  check(w.early, "before then it says \"2 this week\", never \"of 4\"");
  check(w.ticks, "a week card ticked on a later day fills that day's spot");
  check(w.rest, "a rest day fills no spot and gets its own quiet box");

  check(!errors.length, "no errors" + (errors.length ? ": " + errors.join(" | ") : ""));
  await b.close(); server.close(); done();
})();
