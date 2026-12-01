// Friend boxes (alex 2026-11-29, thread "Grow Daydeck through friend referrals"): a friend box waiting shows on home
// as "A friend box from Mia is waiting", opens smaller with two rings, holds 3 look cards (the last one of the look
// you're collecting), and is kept: the look cards are added and the box is gone. Uses made-up days only.
// SHOTS=folder saves pictures.
const { chromium } = require("playwright");
const { serve, checker } = require("./helpers.cjs");
const SHOTS = process.env.SHOTS;

(async () => {
  const server = await serve(), { check, done } = checker();
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: SHOTS ? 2 : 1 }), p = await ctx.newPage(), errors = [];
  await ctx.addInitScript(() => { if (!localStorage.getItem("daydeck-account")) localStorage.setItem("daydeck-account", '{"skip":1}'); });
  p.on("pageerror", (e) => errors.push(e.message));
  await ctx.route("https://intentionally-push.lextdo.workers.dev/**", (r) => r.abort());
  const shot = (n) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png` });
  await p.goto(server.url);
  const k = await p.evaluate(async () => (await import("./js/util.js")).dayKey());
  await p.evaluate((k) => {
    localStorage.setItem("daydeck", JSON.stringify({ v: 1, started: k, seen: { note: "sleep", testInvite: 1, notifCard: 1 }, levels: { seen: 1, reset: 1, base: 0 },
      pillars: [{ name: "Rest", mindsets: ["I'm exhausted"] }, { name: "Move", mindsets: ["Start moving"] }, { name: "Friends", mindsets: ["I feel lonely"] }],
      days: { [k]: { sleep: { bed: 1380, wake: 420, rested: 2, tags: [] } } }, boxes: { want: "pals", friend: [{ from: "Mia Khan" }] } }));
  }, k);
  await p.reload(); await p.waitForTimeout(1200);
  const row = p.locator(".box-row");
  check(await row.count() === 1 && /A friend box from Mia is waiting/.test(await row.innerText()), "home says a friend box from Mia is waiting");
  await shot("fbox-home");
  await row.click(); await p.waitForTimeout(1200);
  check(await p.locator(".bx.friend").count() === 1, "it opens as a friend box");
  check(/From Mia/.test(await p.locator(".bx-top").innerText()) && /For starting together/.test(await p.locator(".bx-top").innerText()), "the top says From Mia, For starting together");
  const front = await p.locator(".bx-front").innerText();
  check(/FROM MIA/.test(front) && /A FRIEND BOX/.test(front) && /3 CARDS INSIDE/.test(front), "the box says From Mia, a friend box, 3 cards inside");
  check(await p.locator(".bx-front .two i").count() === 2 && await p.locator(".bx-front .frame").count() === 0, "two rings, no frame");
  await shot("fbox-closed");
  await p.locator(".bx-box").click({ force: true }); await p.waitForTimeout(4800);
  check(await p.locator(".bx-card").count() === 3, "three cards came out");
  const tap = () => p.mouse.click(215, 500);
  for (let i = 0; i < 2; i++) { await tap(); await p.waitForTimeout(2200); }
  await tap(); await p.waitForTimeout(6200); await shot("fbox-last");
  check(/Softies Social Club/.test(await p.locator(".bx-cap").innerText()), "the last card is of the look you're collecting");
  await tap(); await p.waitForTimeout(800); await shot("fbox-done");
  await p.getByRole("button", { name: "Done" }).click(); await p.waitForTimeout(1500);
  const st = await p.evaluate(() => JSON.parse(localStorage.getItem("daydeck")).boxes);
  const n = Object.values(st.sets || {}).reduce((a, x) => a + x.length, 0);
  check(n === 3 && (st.sets.pals || []).length >= 1, `the 3 look cards are kept (${JSON.stringify(st.sets)})`);
  check(!(st.friend || []).length, "and the friend box is gone");
  check(await p.locator(".box-row").count() === 0, "home no longer shows a box waiting");
  check(((JSON.parse(await p.evaluate(() => localStorage.getItem("daydeck"))).levels || {}).opened || 0) === 0, "a friend box doesn't count as a level box");
  check(errors.length === 0, "no errors" + (errors.length ? ": " + errors.join(" | ") : ""));
  await b.close(); server.close(); done();
})();
