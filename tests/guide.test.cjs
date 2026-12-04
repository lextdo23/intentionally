// Day one, shown by doing (js/guide.js, alex 2026-11-29, thread "Guide people through their first days"): after a
// pause, the next thing to tap breathes and the rest dims. Once each, only for new people, only in their first week.
// Made-up data only.
const { chromium } = require("playwright");
const { serve, checker } = require("./helpers.cjs");

const pillars = [{ name: "Friends", mindsets: ["I feel lonely"] }, { name: "Rest", mindsets: ["I'm exhausted"] }, { name: "Self", mindsets: ["Kinder to myself"] }];

(async () => {
  const server = await serve(), { check, done } = checker();
  const b = await chromium.launch();
  const errors = [];
  // A phone at `at` (Sydney time). guide: the day-one state (null: someone from before). today: today's day record.
  async function phone(at, { guide = {}, today = null, started = "2026-12-01", motion = "reduce" } = {}) {
    const ctx = await b.newContext({ viewport: { width: 430, height: 932 }, serviceWorkers: "block", reducedMotion: motion, timezoneId: "Australia/Sydney" });
    await ctx.addInitScript(() => { localStorage.setItem("daydeck-account", JSON.stringify({ skip: 1 })); });
    await ctx.route("https://intentionally-push.lextdo.workers.dev/**", (r) => r.abort());
    const p = await ctx.newPage(); p.on("pageerror", (e) => errors.push(e.message));
    await p.clock.install({ time: new Date(at) });
    await p.goto(server.url);
    await p.evaluate(async ({ pillars, guide, today, started }) => {
      const store = await import("./js/store.js"), util = await import("./js/util.js");
      const s = store.get(); s.pillars = pillars; s.started = started;
      s.seen = { ...(s.seen || {}), note: "sleep", testInvite: 1, crumbsOffer: 1, notifCard: 1, setup: 1 };
      s.levels = { reset: 2, base: 0, seen: 9, l1: 1, opened: {}, tips: {} };   // no level-up moment over home
      if (guide) s.guide = { at: "2026-12-01", ...guide }; else delete s.guide;
      if (today) s.days[util.dayKey()] = today;
      store.save();
    }, { pillars, guide, today, started });
    await p.reload(); await p.clock.runFor(1200);
    return { p, ctx };
  }
  const lit = (p) => p.evaluate(() => { const g = document.querySelector(".guide:not(.out)"); return g ? { dim: g.classList.contains("dim"), r: g.getBoundingClientRect().toJSON() } : null; });
  const over = (p, sel) => p.evaluate((sel) => {
    const g = document.querySelector(".guide:not(.out)"), e = document.querySelector(sel); if (!g || !e) return false;
    const a = g.getBoundingClientRect(), r = e.getBoundingClientRect();
    return Math.abs((a.left + a.right) / 2 - (r.left + r.right) / 2) < 3 && Math.abs((a.top + a.bottom) / 2 - (r.top + r.bottom) / 2) < 3;
  }, sel);
  const state = (p) => p.evaluate(async () => (await import("./js/store.js")).get().guide);
  const tapAt = async (p, x, y) => { await p.mouse.click(x, y); await p.clock.runFor(400); };

  // 1. The morning: Start your day lights after a pause, dimmed around it; a tap elsewhere clears it for good.
  { const { p, ctx } = await phone("2026-12-01T08:30:00+11:00");
    check(!(await lit(p)), "nothing lights straight away");
    await p.clock.runFor(3000);
    const l = await lit(p);
    check(l && l.dim && await over(p, ".pill-act .btn-main"), "after a pause, Start your day lights, with the rest dimmed");
    await tapAt(p, 215, 150);
    check(!(await lit(p)) && (await state(p)).start === 1, "a tap elsewhere clears it, and it's done");
    await p.reload(); await p.clock.runFor(5000);
    check(!(await lit(p)), "it never lights again");
    await ctx.close(); }

  // 2. Someone from before (no guide), and day 8: never.
  { const { p, ctx } = await phone("2026-12-01T08:30:00+11:00", { guide: null });
    await p.clock.runFor(3000); check(!(await lit(p)), "people from before setup never see a light"); await ctx.close(); }
  { const { p, ctx } = await phone("2026-12-08T08:30:00+11:00");
    await p.clock.runFor(3000); check(!(await lit(p)), "from day 8, no lights"); await ctx.close(); }

  // 3. The hand: face-down cards light one at a time (the middle first), lifted above the others.
  { const { p, ctx } = await phone("2026-12-01T08:40:00+11:00", { guide: { start: 1 }, today: { sleep: { bed: 1380, wake: 420, rested: 3 } } });
    await p.evaluate(async () => (await import("./js/draw.js")).openDraw(() => {}));
    await p.clock.runFor(800);
    check(!(await lit(p)), "the hand: nothing while it deals"); // (dealing takes under a second)
    await p.clock.runFor(3000);
    const mid = await p.evaluate(() => { const c = [...document.querySelectorAll(".dcard.hc")].find((e) => e.style.zIndex === "999"); return c ? c.getBoundingClientRect().left + c.getBoundingClientRect().width / 2 : null; });
    check((await lit(p)) && (await lit(p)).dim && mid > 180 && mid < 250, "the middle face-down card lights first, lifted, with the dim");
    // Turn it over: the next face-down one lights after another pause.
    await p.mouse.click(215, 420); await p.clock.runFor(500);
    check(!(await lit(p)), "tapping it turns it over and clears the light");
    await p.clock.runFor(3000);
    check(!!(await lit(p)), "then the next face-down card lights");
    const handCards = () => p.$$(".dcard.hc[style*='pointer-events: auto']");
    const turnAll = async () => { for (let i = 0; i < 3; i++) { const e = await p.$(".dcard.hc[style*='pointer-events: auto']:not(.up)"); if (!e) break; await e.click({ force: true }); await p.clock.runFor(500); } };
    await turnAll(); await p.clock.runFor(2000);
    check(!(await lit(p)) && (await state(p)).flip === 1, "once all three are up, nothing lights: the choice is theirs");
    // Pick one: Keep this one lights 5 seconds later, without the dim; picking another keeps it lit.
    const cards = await handCards();
    check(cards.length === 3, "three cards in the hand");
    await cards[0].click({ force: true }); await p.clock.runFor(4000);
    check(!(await lit(p)), "Keep this one waits 5 seconds after a card is picked (time to read it)");
    await cards[2].click({ force: true }); await p.clock.runFor(4000);
    check(!(await lit(p)), "picking another card starts the 5 seconds again");
    await p.clock.runFor(1500);
    const k = await lit(p);
    check(k && !k.dim, "then Keep this one lights, with no dim, so the other cards stay bright");
    await cards[1].click({ force: true }); await p.clock.runFor(300);
    check(!!(await lit(p)), "switching cards moves the choice; Keep this one stays lit");
    await p.getByRole("button", { name: "Keep this one" }).click(); await p.clock.runFor(1000);
    check(!(await lit(p)) && (await state(p)).keep === 1, "pressing Keep this one ends it");
    await p.clock.runFor(1000);
    const wl = await lit(p);
    check(wl && wl.dim && await over(p, ".when-box"), "on the kept card, the time (I'll do it at) lights first, with the dim");
    await tapAt(p, 215, 150);
    check(!(await lit(p)) && (await state(p)).when === 1, "a tap clears it, for good");
    await p.clock.runFor(5200);
    const d = await lit(p);
    check(d && d.dim, "then Done lights after 5 seconds, with the dim");
    await p.getByRole("button", { name: "Done" }).click(); await p.clock.runFor(3000);
    const g = await state(p);
    check(g.keptAt > 0 && !(await lit(p)), "Done keeps the card (and remembers when)");
    check(!(await p.$(".home-card .did")) || !(await lit(p)), "back on home: nothing lights in the same visit");
    await ctx.close(); }

  // 4. "I did it" lights on a later visit, never the one the card was kept in.
  { const kept = { sleep: { bed: 1380, wake: 420, rested: 3 }, card: { id: 1, hands: [[1, 2, 3]], at: 1 } };
    const { p, ctx } = await phone("2026-12-01T12:40:00+11:00", { guide: { start: 1, flip: 1, keep: 1, kept: 1, keptAt: Date.parse("2026-12-01T08:45:00+11:00") }, today: kept });
    await p.clock.runFor(3000);
    check(!!(await lit(p)) && await over(p, ".home-card .did"), "the next open after keeping: I did it lights");
    // How it felt: nothing until a word is picked, then Done, with no dim.
    await p.click(".home-card .did"); await p.clock.runFor(6000);
    check(!(await lit(p)), "how it felt: no light until a word is picked");
    await p.click(".did-ask .pill"); await p.clock.runFor(5200);
    const f = await lit(p);
    check(f && !f.dim && await over(p, ".did-ask .ok"), "a word picked: Done lights after 5 seconds, no dim");
    await p.click(".did-ask .ok"); await p.clock.runFor(1500);
    for (let i = 0; i < 12 && !(await p.$("#home .fbox .fb-cam")); i++) await p.clock.runFor(500);   // the card flies into the week's fan, then the box takes its place
    await p.clock.runFor(1500);
    // As the done card lands: the camera on the card breathes and the rest dims, until a tap (alex 2026-12-01).
    const ph = await lit(p);
    check(ph && ph.dim && await over(p, "#home .fbox .fb-cam"), "the box takes the card's place: its camera lights, with the dim");
    await p.clock.runFor(9000);
    check(!!(await lit(p)), "it stays lit until a tap");
    await p.evaluate(() => { document.querySelectorAll(".tip-layer").forEach((t) => t.remove()); });
    await p.click("#home .fbox .fb-cam", { force: true }); await p.clock.runFor(600);
    if (await p.$(".cam")) { await p.click(".cam .round[aria-label='Close the camera']"); await p.clock.runFor(600); }
    check(!(await lit(p)) && (await state(p)).photo === 1, "tapping the camera clears it, for good");
    await ctx.close(); }

  // 5. The evening: End your day lights on the first open after 6pm.
  { const { p, ctx } = await phone("2026-12-01T19:00:00+11:00", { guide: { start: 1 }, today: { sleep: { bed: 1380, wake: 420, rested: 3 }, rest: true } });
    await p.clock.runFor(3000);
    check(!(await lit(p)), "it waits while a tip is over home");
    if (await p.$(".tip-layer")) { await p.mouse.click(215, 120); await p.clock.runFor(1000); }
    await p.clock.runFor(3000);
    check(!!(await lit(p)) && await over(p, ".pill-act .btn-main"), "after 6pm: End your day lights once home is clear");
    await ctx.close(); }
  { const { p, ctx } = await phone("2026-12-01T14:00:00+11:00", { guide: { start: 1 }, today: { sleep: { bed: 1380, wake: 420, rested: 3 }, rest: true } });
    await p.clock.runFor(3000);
    check(!(await lit(p)), "before 6pm: End your day doesn't light");
    await ctx.close(); }

  // 6. With motion: the lit thing breathes (and stops when cleared).
  { const { p, ctx } = await phone("2026-12-01T08:30:00+11:00", { motion: "no-preference" });
    await p.clock.runFor(3000);
    check(await p.evaluate(() => document.querySelector(".pill-act .btn-main").getAnimations().some((a) => a.effect && a.effect.composite === "add")), "the lit button breathes");
    await tapAt(p, 215, 150);
    check(await p.evaluate(() => !document.querySelector(".pill-act .btn-main").getAnimations().some((a) => a.effect && a.effect.composite === "add")), "a tap stops it");
    await ctx.close(); }

  check(!errors.length, "no errors" + (errors.length ? ": " + errors.join(" | ") : ""));
  await b.close(); server.close(); done();
})();
