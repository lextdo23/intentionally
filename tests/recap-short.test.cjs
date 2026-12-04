// A short first week (alex 2026-12-05: "if there isn't much data, say they start saturday, just give them back what
// they chose... congratulations on starting, and then tell them they can stay on this pillar or change it"): someone
// who started on the Saturday gets one "You've started" screen on Sunday with each day's mood and the card done, then
// the focus to keep or change. A Monday start gets the usual recap. SHOTS=1 saves the screen. Made-up data only.
const { chromium } = require("playwright");
const path = require("path");
const { serve, checker } = require("./helpers.cjs");
const SHOTS = process.env.SHOTS ? path.join(__dirname, "..", "..", "setup-shots") : null;

(async () => {
  const server = await serve(), { check, done } = checker();
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, reducedMotion: "reduce" });
  await ctx.route("https://intentionally-push.lextdo.workers.dev/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}', headers: { "access-control-allow-origin": "*" } }));
  const p = await ctx.newPage(); const errors = []; p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(server.url);
  const setUp = (startIdx) => p.evaluate((startIdx) => {
    const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const t = new Date(); t.setHours(12); const mon = new Date(t); mon.setDate(t.getDate() - ((t.getDay() + 6) % 7) - 7);
    const at = (i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); return key(d); };
    const days = {};
    for (let i = startIdx; i < 7; i++) days[at(i)] = { mood: i === 5 ? 4 : 3, card: i === 5 ? { id: 1, hands: [[1]], done: true, felt: ["Calmer"] } : undefined };
    localStorage.setItem("daydeck-account", JSON.stringify({ skip: 1 }));
    localStorage.setItem("daydeck", JSON.stringify({ v: 1, started: at(startIdx), days, seen: { note: "sleep", testInvite: 1, setup: 1 }, levels: { reset: 2 },
      pillars: [{ name: "Rest", mindsets: ["I'm exhausted"] }, { name: "Friends", mindsets: ["I feel lonely"] }],
      focus: { p: "Rest", m: "I'm exhausted", from: at(0), at: at(startIdx) } }));
    return at(0);
  }, startIdx);
  const tapAt = (fx) => p.evaluate((fx) => { const st = document.querySelector(".wr-stage"), r = st.getBoundingClientRect(), o = { bubbles: true, clientX: r.left + r.width * fx, clientY: r.top + r.height / 2 };
    st.dispatchEvent(new PointerEvent("pointerdown", o)); st.dispatchEvent(new PointerEvent("pointerup", o)); st.dispatchEvent(new MouseEvent("click", o)); }, fx);

  // Started on the Saturday.
  const w = await setUp(5);
  await p.reload(); await p.waitForTimeout(2500);
  await p.evaluate(() => document.querySelectorAll(".tip-layer, .sheet-layer").forEach((x) => x.remove()));
  check(await p.evaluate(async (w) => (await import("./js/wrapped.js")).readyWeek() === w, w), "a Saturday start still gets a recap on its first Sunday");
  check(await p.evaluate(async (w) => (await import("./js/wrapped.js")).shortWeek(w), w), "and it's a short one");
  await p.evaluate(async () => (await import("./js/wrapped.js")).testOpen(() => {}));
  await p.waitForTimeout(2500);
  const txt = await p.locator(".wr-stage").innerText();
  check(/You've started/.test(txt) && /Saturday felt good\. Sunday felt okay\./.test(txt) && /your first card/.test(txt), "one screen gives back each day's mood and the card done");
  check(/Well done on starting/.test(txt), "and says well done on starting");
  check(await p.locator(".wr-stage .dc").count() === 1, "with the card they did");
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, "8-recap-short.png") });
  await tapAt(0.9);
  await p.waitForSelector(".fo-row", { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(600);
  const sheet = await p.locator(".fo").innerText().catch(() => "") + await p.locator(".fo-row ~ *, .btn-main").allInnerTexts().then((a) => a.join(" ")).catch(() => "");
  check(/Your focus next week/.test(sheet) && /Keep Recharging/.test(sheet), "then the focus, with keeping it as the button");
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, "8b-recap-focus.png") });
  check(await p.evaluate(async (w) => { const s = (await import("./js/store.js")).get(); return !!s.wrap.seen[w] && !s.wrap.n; }, w), "seen, but not counted as a full week (the first full week is still \"Your first week\")");

  // Started on the Monday: the usual recap.
  const w2 = await setUp(0);
  await p.reload(); await p.waitForTimeout(2000);
  check(await p.evaluate(async (w) => { const m = await import("./js/wrapped.js"); return m.readyWeek() === w && !m.shortWeek(w); }, w2), "a Monday start gets the usual recap");

  check(!errors.length, "no errors" + (errors.length ? ": " + errors.join(" | ") : ""));
  await b.close(); server.close(); done();
})();
