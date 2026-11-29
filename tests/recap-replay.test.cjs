// Opening a past week again (alex 2026-11-29): tapping a week in "Your weeks" on Your days plays its whole wrapped
// again, with the same name and card it got the first time, minus "Shape next week" (that week has gone). Nothing is
// changed: not the week's card, the plan kept for next week, or whether it was seen. SHOTS=1 saves the slides.
// Made-up data only.
const { chromium } = require("playwright");
const { serve, checker } = require("./helpers.cjs");

(async () => {
  const server = await serve(), { check, done } = checker();
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 430, height: 932 }, hasTouch: true, reducedMotion: "reduce" });
  await ctx.route("https://intentionally-push.lextdo.workers.dev/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: "{}", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } }));
  const p = await ctx.newPage(); const errors = []; p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(server.url);
  await p.evaluate(() => {
    const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const t = new Date(); t.setHours(12); const mon = new Date(t); mon.setDate(t.getDate() - ((t.getDay() + 6) % 7) - 7);
    const days = {}, ms = [4, 3, 5, 4, 6, 5, 4];
    for (let i = -14; i < 7; i++) { const d = new Date(mon); d.setDate(mon.getDate() + i); days[key(d)] = { mood: i >= 0 ? ms[i] : 4, sleep: { q: 3 }, card: i % 2 ? { id: 1 + (i & 7), did: 1, done: 1, how: 3, felt: ["Enjoyed it"] } : undefined }; }
    localStorage.setItem("daydeck-account", JSON.stringify({ skip: 1 }));
    localStorage.setItem("daydeck", JSON.stringify({ v: 1, started: Object.keys(days).sort()[0], days, seen: { note: "sleep", testInvite: 1, setup: 1, notifCard: 1, crumbsOffer: 1 }, levels: { reset: 2, tips: { days: 1, friends: 1 } } }));
  });
  await p.reload(); await p.waitForTimeout(2500);
  await p.evaluate(() => document.querySelectorAll(".tip-layer, .sheet-layer").forEach((x) => x.remove()));
  await p.evaluate(() => { window.tapAt = (fx) => { const st = document.querySelector(".wr-stage"), r = st.getBoundingClientRect(), o = { bubbles: true, clientX: r.left + r.width * fx, clientY: r.top + r.height / 2 };
    st.dispatchEvent(new PointerEvent("pointerdown", o)); st.dispatchEvent(new PointerEvent("pointerup", o)); st.dispatchEvent(new MouseEvent("click", o)); }; });
  const at = () => p.evaluate(() => {
    const s = [...document.querySelectorAll(".wr-scr.in")].pop();
    if (!document.querySelector(".wr") || !s) return "closed";
    if (s.querySelector(".wr-pic6full")) return "poster";
    if (s.querySelector(".wr-pic6box")) return "share";
    return "other";
  });
  // Tap through like a person; "keep" picks Keep this one on Shape next week, so there is a plan to leave alone.
  const walk = async (shots) => {
    const names = [], bars = await p.evaluate(() => document.querySelectorAll(".wr-scr.in .wr-bars span").length);
    for (let k = 0; k < 20 && (await at()) === "other"; k++) {
      const n = await p.evaluate(() => { const s = [...document.querySelectorAll(".wr-scr.in")].pop(); return s.querySelector(".wr-big")?.textContent || ""; });
      names.push(n);
      if (shots) await p.screenshot({ path: `replay-${k + 1}.png` });
      await p.evaluate(() => {
        const s = [...document.querySelectorAll(".wr-scr.in")].pop();
        const card = s.querySelector(".wr-cd:not(.fl)"), keep = [...s.querySelectorAll("button")].find((x) => x.textContent === "Keep this one");
        if (card) card.click(); else if (keep) keep.click(); else tapAt(0.8);
      });
      await p.waitForTimeout(2600);
    }
    names.bars = bars;
    return names;
  };

  // The first look, from the recap itself.
  check(await p.evaluate(async () => (await import("./js/wrapped.js")).testOpen(() => {})), "last week's recap opens");
  await p.waitForTimeout(600);
  const first = await walk(false);
  check((await at()) === "poster", "the first look reaches the week's card");
  await p.evaluate(() => tapAt(0.8)); await p.waitForTimeout(1200);
  await p.evaluate(() => [...document.querySelectorAll(".wr-scr.in button")].find((x) => x.textContent === "Done").click());
  await p.waitForTimeout(800);
  const before = await p.evaluate(async () => JSON.stringify((await import("./js/store.js")).get().wrap));
  const W = JSON.parse(before);
  check(W.weeks.length === 1 && W.n === 1 && W.plan, "the week's card, a first look and a plan are kept");

  // Your days → Your weeks → tap the week.
  await p.evaluate(async () => (await import("./js/days.js")).openDays(null, () => {}));
  await p.waitForTimeout(1200);
  const thumb = p.locator(".wr-week-thumb").first();
  check(await thumb.count() === 1, "Your weeks shows the week on Your days");
  await thumb.scrollIntoViewIfNeeded();
  if (process.env.SHOTS) await p.screenshot({ path: "replay-0-your-weeks.png" });
  await thumb.click();
  await p.waitForTimeout(800);
  check(!!(await p.$(".wr")), "tapping it opens the whole wrapped, not just the card");
  const again = await walk(!!process.env.SHOTS);
  check(again[0] === first[0] && first[0], `the same week name as the first time ("${again[0]}")`);
  check(again.bars === first.bars - 1, `every screen again except Shape next week (${again.bars} screens, ${first.bars} the first time)`);
  check(!(await p.evaluate(() => [...document.querySelectorAll(".wr button")].some((x) => x.textContent === "Keep this one"))), "no Shape next week");
  check((await at()) === "poster", "it ends on the week's card");
  if (process.env.SHOTS) await p.screenshot({ path: "replay-card.png" });
  await p.evaluate(() => tapAt(0.8)); await p.waitForTimeout(1200);
  check((await at()) === "share", "then the share slide");
  if (process.env.SHOTS) await p.screenshot({ path: "replay-share.png" });
  await p.evaluate(() => [...document.querySelectorAll(".wr-scr.in button")].find((x) => x.textContent === "Done").click());
  await p.waitForTimeout(800);
  check((await at()) === "closed", "Done closes it, back on Your days");
  const after = await p.evaluate(async () => JSON.stringify((await import("./js/store.js")).get().wrap));
  check(after === before, "nothing about the recap changed (card, plan, seen, names)");
  check(!errors.length, "no errors" + (errors.length ? ": " + errors.join("; ") : ""));
  await b.close(); server.close(); done();
})();
