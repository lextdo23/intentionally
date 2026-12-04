// Your days, shown by doing (alex 2026-12-02, thread "Finish tutorials for every feature"): the first open after it
// opens, the row breathes with the rest dimmed; the first time it's opened with one day noted, that day's dot lands
// and a bubble grows out of it, "Day one. Give it a few weeks and patterns start to show.", then goes. Once each, only
// for new people. Made-up data only.
const { chromium } = require("playwright");
const { serve, checker } = require("./helpers.cjs");

const pillars = [{ name: "Friends", mindsets: ["I feel lonely"] }, { name: "Rest", mindsets: ["I'm exhausted"] }, { name: "Self", mindsets: ["Kinder to myself"] }];

(async () => {
  const server = await serve(), { check, done } = checker();
  const b = await chromium.launch();
  const errors = [];
  // days: [day, type] filled with dev.typedDay. guide null: someone from before setup.
  async function phone(at, { guide = { start: 1, flip: 1, keep: 1, kept: 1, did: 1, felt: 1, photo: 1, end: 1, when: 1 }, days = [["2026-12-01", "good"]], motion = "reduce" } = {}) {
    const ctx = await b.newContext({ viewport: { width: 430, height: 932 }, serviceWorkers: "block", reducedMotion: motion, timezoneId: "Australia/Sydney" });
    await ctx.addInitScript(() => { localStorage.setItem("daydeck-account", JSON.stringify({ skip: 1 })); });
    await ctx.route("https://intentionally-push.lextdo.workers.dev/**", (r) => r.abort());
    const p = await ctx.newPage(); p.on("pageerror", (e) => errors.push(e.message));
    await p.clock.install({ time: new Date(at) });
    await p.goto(server.url);
    await p.evaluate(async ({ pillars, guide, days }) => {
      const store = await import("./js/store.js"), dev = await import("./js/dev.js");
      const s = store.get(); s.pillars = pillars; s.started = "2026-12-01";
      s.seen = { ...(s.seen || {}), note: "sleep", testInvite: 1, crumbsOffer: 1, notifCard: 1, setup: 1, addFriend: 1, palRow: 9 };
      s.notes = { crumbsOffer: 1, sleepHint: 1 };
      s.levels = { reset: 2, base: 0, seen: 9, l1: 1, opened: 9, tips: { days: 1, own: 1, library: 1, recap: 1, friends: 1 } };
      if (guide) s.guide = { at: "2026-12-01", ...guide }; else delete s.guide;
      store.save();
      for (const [k, t] of days) dev.typedDay(k, t);
      store.save(); dev.setLevel(2);
    }, { pillars, guide, days });
    await p.reload(); await p.clock.runFor(1500);
    return { p, ctx };
  }
  const lit = (p) => p.evaluate(() => { const g = document.querySelector(".guide:not(.out)"), e = document.querySelector(".peek"); if (!g || !e) return null;
    const a = g.getBoundingClientRect(), r = e.getBoundingClientRect(); return { dim: g.classList.contains("dim"), on: Math.abs(a.top + a.height / 2 - r.top - r.height / 2) < 3 }; });
  const st = (p) => p.evaluate(async () => { const s = (await import("./js/store.js")).get(); return { g: s.guide || {}, n: s.notes || {} }; });
  const bub = (p) => p.evaluate(() => { const e = document.querySelector(".ny-layer .ny-box"); return e ? { grow: e.classList.contains("grow"), text: e.textContent } : null; });

  // 1. Day 2 morning: the row lights; tapping it opens Your days, the dot lands, the bubble grows, then goes.
  { const { p, ctx } = await phone("2026-12-02T08:30:00+11:00", { motion: "no-preference" });
    await p.clock.runFor(2500);
    const l = await lit(p);
    check(l && l.on && l.dim, "after a pause, the Your days row lights with the rest dimmed");
    await p.click(".peek", { force: true }); await p.clock.runFor(800);
    check(!(await lit(p)) && (await st(p)).g.days === 1, "tapping it opens Your days and the light is done");
    const dot = await p.evaluate(() => { const c = document.querySelector('#days circle[data-k="2026-12-01"]'); return c && c.getAnimations().length; });
    check(dot > 0, "yesterday's dot drops in");
    check(!(await bub(p)), "no bubble before the dot has landed");
    await p.clock.runFor(1500);
    const bb = await bub(p);
    check(bb && bb.grow && bb.text === "Day one. Give it a few weeks and patterns start to show.", "then the bubble grows out of the dot: " + (bb && bb.text));
    check((await st(p)).n.daysIntro === 1, "it's remembered as shown");
    await p.clock.runFor(4500);
    check(!(await bub(p)), "it goes by itself after about 4 seconds");
    await p.evaluate(() => document.querySelector("#days .back, #days button[aria-label='Back']")?.click());
    await p.clock.runFor(1000);
    await p.reload(); await p.clock.runFor(4000);
    check(!(await lit(p)), "the row never lights again");
    await p.click(".peek"); await p.clock.runFor(3000);
    check(!(await bub(p)), "the bubble never shows again");
    await ctx.close(); }

  // 2. A tap clears the bubble early.
  { const { p, ctx } = await phone("2026-12-02T08:30:00+11:00");
    await p.click(".peek"); await p.waitForTimeout(400); await p.clock.runFor(1500);   // the reduce-motion fade runs on real time
    check(!!(await bub(p)), "reduce motion: the bubble just appears");
    await p.mouse.click(215, 800); await p.clock.runFor(400);
    check(!(await bub(p)), "any tap clears it");
    await ctx.close(); }

  // 3. Not for people from before, not with more than one day noted, not on the night it opened.
  { const { p, ctx } = await phone("2026-12-02T08:30:00+11:00", { guide: null });
    await p.clock.runFor(3000); check(!(await lit(p)), "people from before setup: no light");
    await p.click(".peek"); await p.clock.runFor(3000); check(!(await bub(p)), "and no bubble"); await ctx.close(); }
  { const { p, ctx } = await phone("2026-12-03T08:30:00+11:00", { days: [["2026-12-01", "good"], ["2026-12-02", "okay"]] });
    await p.click(".peek"); await p.clock.runFor(3000); check(!(await bub(p)), "two days noted: no \"Day one\" bubble"); await ctx.close(); }
  { const { p, ctx } = await phone("2026-12-01T21:30:00+11:00");
    await p.clock.runFor(3000); const l = await lit(p); check(!(l && l.on), "the night it opened (day ended): no light on Your days"); await ctx.close(); }

  check(!errors.length, "no errors" + (errors.length ? ": " + errors.join(" | ") : ""));
  await b.close(); server.close(); done();
})();
