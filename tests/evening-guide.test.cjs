// End your day, night one (alex 2026-12-02, thread "Finish tutorials for every feature"): someone new who doesn't touch
// the slider sees the rest dim and its handle sway; once a card's feeling is picked, Done breathes 3s later (no dim);
// on the last screen, when the card lifted them, "This comes back." grows out of the feeling word. Once each, only
// for new people. Made-up data only.
const { chromium } = require("playwright");
const { serve, checker } = require("./helpers.cjs");

const pillars = [{ name: "Friends", mindsets: ["I feel lonely"] }, { name: "Rest", mindsets: ["I'm exhausted"] }, { name: "Self", mindsets: ["Kinder to myself"] }];
const ALL = { start: 1, flip: 1, keep: 1, kept: 1, when: 1, did: 1, photo: 1, end: 1, days: 1 };

(async () => {
  const server = await serve(), { check, done } = checker();
  const b = await chromium.launch();
  const errors = [];
  async function phone({ guide = ALL, motion = "reduce", own = false } = {}) {
    const ctx = await b.newContext({ viewport: { width: 430, height: 932 }, serviceWorkers: "block", reducedMotion: motion, timezoneId: "Australia/Sydney" });
    await ctx.addInitScript(() => { localStorage.setItem("daydeck-account", JSON.stringify({ skip: 1 })); });
    await ctx.route("https://intentionally-push.lextdo.workers.dev/**", (r) => r.abort());
    const p = await ctx.newPage(); p.on("pageerror", (e) => errors.push(e.message));
    await p.clock.install({ time: new Date(own ? "2026-12-10T20:30:00+11:00" : "2026-12-02T20:30:00+11:00") });
    await p.goto(server.url);
    await p.evaluate(async ({ pillars, guide, own }) => {
      const store = await import("./js/store.js"), dev = await import("./js/dev.js");
      const s = store.get(); s.pillars = pillars; s.started = "2026-12-02";
      s.seen = { ...(s.seen || {}), note: "sleep", testInvite: 1, crumbsOffer: 1, notifCard: 1, setup: 1, addFriend: 1, palRow: 9, photoNote: 1 };
      s.notes = { crumbsOffer: 1, sleepHint: 1 };
      if (guide) s.guide = { at: "2026-12-02", ...guide }; else delete s.guide;
      store.save();
      if (own) {   // about day 9: Make your own card is open, today's card already done and answered on home
        for (let i = 2; i <= 9; i++) dev.typedDay(`2026-12-0${i}`, "good");
        dev.morningFor("2026-12-10", 2); dev.cardDoneFor("2026-12-10");
        const d = store.day("2026-12-10"); delete d.dev; store.save();
        dev.setLevel(6); const m = store.get().levels; m.tips = { days: 1, own: 1, library: 1, recap: 1, friends: 1 }; store.save();
        return;
      }
      dev.morningFor("2026-12-02", 2); dev.drawFor("2026-12-02");
      const d = store.day("2026-12-02"); delete d.dev; store.save();
    }, { pillars, guide, own });
    await p.reload(); await p.clock.runFor(4000); await p.waitForTimeout(500); await p.clock.runFor(1000);
    await p.getByRole("button", { name: "End your day" }).first().click(); await p.waitForTimeout(300); await p.clock.runFor(300);
    return { p, ctx };
  }
  const light = (p) => p.evaluate(() => { const g = document.querySelector(".guide:not(.out)"); if (!g) return null;
    const a = g.getBoundingClientRect(), n = document.querySelector(".slide-nub"), d = [...document.querySelectorAll(".btn-main")].find((x) => x.textContent === "Done");
    const near = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); return Math.abs(a.left + a.width / 2 - r.left - r.width / 2) < 4 && Math.abs(a.top + a.height / 2 - r.top - r.height / 2) < 4; };
    return { dim: !!g.querySelector(".guide-dim"), nub: near(n), done: near(d), nudging: !!document.querySelector("input[type=range].nudging") }; });
  const st = (p) => p.evaluate(async () => (await import("./js/store.js")).get().guide || {});
  const bub = (p) => p.evaluate(() => { const e = document.querySelector(".ny-layer .ny-box"); return e ? { grow: e.classList.contains("grow"), text: e.textContent } : null; });
  const slide = async (p, f) => { const r = await p.evaluate(() => { const e = document.querySelector("input[type=range]").getBoundingClientRect(); return [e.x, e.y, e.width, e.height]; });
    await p.mouse.click(r[0] + r[2] * f, r[1] + r[3] / 2); };
  const pick = (p, w) => p.evaluate((w) => [...document.querySelectorAll(`.pill[data-w="${w}"]`)].find((e) => e.offsetParent).click(), w);
  // Wait (on the pretend clock) until the step's header says it, so taps never land on the step that's leaving.
  const at = async (p, t) => { for (let i = 0; i < 40; i++) { if (await p.evaluate((t) => [...document.querySelectorAll(".where")].some((e) => e.textContent.includes(t) && e.isConnected), t)) { await p.waitForTimeout(300); await p.clock.runFor(400); return; } await p.waitForTimeout(50); await p.clock.runFor(100); } throw new Error("never reached " + t); };
  const btn = (p, n) => p.getByRole("button", { name: n, exact: true }).click({ force: true });

  // 1. The whole night, with motion.
  { const { p, ctx } = await phone({ motion: "no-preference" });
    check(!(await light(p)), "nothing lights straight away");
    await p.clock.runFor(1700);
    let l = await light(p);
    check(l && l.nub && l.dim && l.nudging, "after a pause, the slider's handle lights with the rest dimmed");
    const sway = await p.evaluate(() => getComputedStyle(document.querySelector(".slide-nub")).animationName);
    check(sway === "slide-nub", "and it sways");
    await slide(p, 0.7); await p.clock.runFor(400);
    check(!(await light(p)) && !(await p.$(".slide-nub")) && (await st(p)).slide === 1, "touching the slider ends it, for good");
    await btn(p, "Next"); await at(p, "2 of 3");
    check(!(await light(p)), "nothing on the feelings");
    await p.evaluate(() => [...document.querySelectorAll(".pill[data-w]")].find((e) => e.offsetParent).click()); await btn(p, "Next"); await at(p, "3 of 3");
    await pick(p, "Calmer"); await p.clock.runFor(2500);
    check(!(await light(p)), "Done doesn't light before 3 seconds");
    await p.clock.runFor(800);
    l = await light(p);
    check(l && l.done && !l.dim, "3 seconds after a word, Done breathes with no dim");
    await btn(p, "Done"); await p.waitForTimeout(300); await p.clock.runFor(500);
    check((await st(p)).felt === 1, "the Done light is used up");
    check(await p.$(".tn-row"), "the tonight screen shows");
    check(!(await bub(p)), "no bubble straight away");
    await p.clock.runFor(700);
    const bb = await bub(p);
    check(bb && bb.grow && bb.text === "This comes back. Next time you draw this card, you'll see it left you calmer.", "then it grows out of the feeling word: " + (bb && bb.text));
    check((await st(p)).tonight === 1, "remembered as shown");
    await p.clock.runFor(4500);
    check(!(await bub(p)), "it goes by itself");
    await ctx.close(); }

  // 2. Not touching the light: a tap anywhere clears it; the night bubble needs a lift.
  { const { p, ctx } = await phone();
    await p.clock.runFor(1700);
    check((await light(p) || {}).nub, "reduce motion: the handle still lights");
    check(await p.evaluate(() => getComputedStyle(document.querySelector(".slide-nub")).animationName) === "none", "but doesn't sway");
    await p.mouse.click(215, 200); await p.clock.runFor(400);
    check(!(await light(p)) && !(await p.$(".slide-nub")) && !(await p.$("input.nudging")), "a tap elsewhere clears it and the real handle is back");
    await slide(p, 0.3); await btn(p, "Next"); await at(p, "2 of 3");
    await p.evaluate(() => [...document.querySelectorAll(".pill[data-w]")].find((e) => e.offsetParent).click()); await btn(p, "Next"); await at(p, "3 of 3");
    await pick(p, "Hard"); await btn(p, "Done"); await p.waitForTimeout(300); await p.clock.runFor(1500);
    check(await p.$(".tn-row") && !(await bub(p)), "a card that took a lot: no bubble");
    check(!(await st(p)).tonight, "and it's kept for a night that lifts");
    await ctx.close(); }

  // 3. Someone from before setup: nothing.
  { const { p, ctx } = await phone({ guide: null });
    await p.clock.runFor(3000);
    check(!(await light(p)) && !(await p.$(".slide-nub")), "no slider light for people from before");
    await slide(p, 0.7); await btn(p, "Next"); await at(p, "2 of 3");
    await p.evaluate(() => [...document.querySelectorAll(".pill[data-w]")].find((e) => e.offsetParent).click()); await btn(p, "Next"); await at(p, "3 of 3");
    await pick(p, "Calmer"); await p.clock.runFor(4000);
    check(!(await light(p)), "no Done light");
    await btn(p, "Done"); await p.waitForTimeout(300); await p.clock.runFor(1500);
    check(!(await bub(p)), "no bubble");
    await ctx.close(); }

  // 4. Making your own card, about day 9 (past the first week): "Make my own card" lights once, with the dim.
  { const { p, ctx } = await phone({ own: true, guide: { ...ALL, felt: 1, slide: 1, tonight: 1 } });
    await slide(p, 0.7); await btn(p, "Next"); await at(p, "2 of 3");
    await p.evaluate(() => [...document.querySelectorAll(".pill[data-w]")].find((e) => e.offsetParent).click());
    await btn(p, "Next"); await at(p, "3 of 3");
    await p.clock.runFor(1700);
    const l = await p.evaluate(() => { const g = document.querySelector(".guide:not(.out)"), e = document.querySelector(".own-btn"); if (!g || !e) return null;
      const a = g.getBoundingClientRect(), r = e.getBoundingClientRect(); return { dim: !!g.querySelector(".guide-dim"), on: Math.abs(a.top + a.height / 2 - r.top - r.height / 2) < 4 }; });
    check(l && l.on && l.dim, "on day 9, Make my own card breathes with the rest dimmed");
    await p.mouse.click(215, 200); await p.clock.runFor(400);
    check(!(await light(p)) && (await st(p)).own === 1, "a tap elsewhere clears it, for good");
    await ctx.close(); }

  // 5. Going to sleep: the first time it's the main button, it breathes three times with no dim, then stops.
  { const ctx = await b.newContext({ viewport: { width: 430, height: 932 }, serviceWorkers: "block", reducedMotion: "reduce", timezoneId: "Australia/Sydney" });
    await ctx.addInitScript(() => { localStorage.setItem("daydeck-account", JSON.stringify({ skip: 1 })); });
    await ctx.route("https://intentionally-push.lextdo.workers.dev/**", (r) => r.abort());
    const p = await ctx.newPage(); p.on("pageerror", (e) => errors.push(e.message));
    await p.clock.install({ time: new Date("2026-12-02T21:30:00+11:00") });
    await p.goto(server.url);
    await p.evaluate(async ({ pillars, ALL }) => {
      const store = await import("./js/store.js"), dev = await import("./js/dev.js");
      const s = store.get(); s.pillars = pillars; s.started = "2026-12-02";
      s.seen = { ...(s.seen || {}), note: "sleep", testInvite: 1, crumbsOffer: 1, notifCard: 1, setup: 1, addFriend: 1, palRow: 9, photoNote: 1 };
      s.notes = { crumbsOffer: 1, sleepHint: 1, daysIntro: 1 };
      s.guide = { at: "2026-12-02", ...ALL };
      store.save();
      dev.morningFor("2026-12-02", 2); dev.cardDoneFor("2026-12-02"); dev.eveningFor("2026-12-02", 4);
      const d = store.day("2026-12-02"); delete d.dev; store.save();
      dev.setLevel(2); const m = store.get().levels; m.tips = { days: 1, own: 1, library: 1, recap: 1, friends: 1 }; m.seen = 9; store.save();
    }, { pillars, ALL });
    await p.reload(); await p.clock.runFor(4000); await p.waitForTimeout(500); await p.clock.runFor(1700);
    const l = await p.evaluate(() => { const g = document.querySelector(".guide:not(.out)"), e = [...document.querySelectorAll(".btn-main")].find((x) => x.textContent.includes("Going to sleep")); if (!g || !e) return null;
      const a = g.getBoundingClientRect(), r = e.getBoundingClientRect(); return { dim: !!g.querySelector(".guide-dim"), on: Math.abs(a.left + a.width / 2 - r.left - r.width / 2) < 4 }; });
    check(l && l.on && !l.dim, "Going to sleep lights with no dim");
    check((await st(p)).sleep === 1, "counted as shown");
    await p.clock.runFor(7500);
    check(!(await p.$(".guide:not(.out)")), "it stops by itself after three breaths");
    await ctx.close(); }

  check(!errors.length, "no page errors: " + errors.join(" | "));
  await b.close(); server.close && server.close(); done();
})();
