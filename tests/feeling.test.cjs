// The feeling first (alex 2026-12-02, thread "Brainstorm ways to strengthen the core loop"; js/feeling.js): how a card
// felt is given back in words, never a number. Checks the rules: which screen tonight (A1 before and after, A3 it's
// happened before, taking turns), the words, the green dot only for a card that lifted them last time, the echo, and
// the evening flow ending on the screen. Made-up data only.
const { chromium } = require("playwright");
const { serve, checker } = require("./helpers.cjs");

(async () => {
  const server = await serve(), { check, done } = checker();
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 430, height: 932 }, serviceWorkers: "block" });
  await ctx.addInitScript(() => { localStorage.setItem("daydeck-account", JSON.stringify({ skip: 1 })); });
  await ctx.route("https://intentionally-push.lextdo.workers.dev/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}', headers: { "access-control-allow-origin": "*" } }));
  const p = await ctx.newPage(); const errors = []; p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(server.url);
  const r = await p.evaluate(async () => {
    const store = await import("./js/store.js"), f = await import("./js/feeling.js"), util = await import("./js/util.js");
    const s = store.get(), k = util.dayKey(), ago = (n) => util.addDays(k, -n), o = {};
    const done = (id, felt, extra = {}) => ({ card: { id, hands: [[id]], done: true, felt, ...extra } });
    s.days = {}; s.tonight = undefined;
    // Nothing done today: no screen.
    s.days[k] = { card: { id: 122, hands: [[122]] } };
    o.noneUndone = f.tonight(k) === null;
    s.days[k] = { rest: true }; o.noneRest = f.tonight(k) === null;
    // First time with this card: A1, before and after.
    s.days[k] = { ...done(122, ["Calmer"], { now: 1 }), mood: 4 };
    let t = f.tonight(k);
    o.firstA1 = t && t.v === "a1" && t.rows.length === 3 && t.rows[0].word === "low" && t.rows[1].word === "calmer" && t.rows[2].word === "good";
    // No face picked: the morning falls back to how rested; nothing at all leaves the row out.
    s.days[k] = { ...done(122, ["Calmer"]), sleep: { rested: 0 }, mood: 5 }; t = f.tonight(k);
    o.rested = t.rows[0].label === "This morning" && t.rows[0].word === "tired";
    s.days[k] = { ...done(122, ["Calmer"]), mood: 5 }; t = f.tonight(k);
    o.noMorning = t.rows.length === 2 && t.rows[0].label === "After your card";
    // Lifted twice before and again today: A3, "Calmer again."
    s.days[ago(6)] = done(122, ["Calmer"]); s.days[ago(13)] = done(122, ["Calmer", "Enjoyed it"]);
    t = f.tonight(k); o.a3 = t.v === "a3" && t.same && t.past.length === 2 && t.past[0].k === ago(13);
    // Taking turns: A3 last night means A1 tonight; the same night keeps its choice.
    s.tonight = { k: ago(1), v: "a3" }; o.turns = f.tonight(k).v === "a1";
    s.tonight = { k, v: "a3" }; o.sameNight = f.tonight(k).v === "a3";
    s.tonight = { k: ago(2), v: "a3" }; o.gap = f.tonight(k).v === "a3";
    s.tonight = undefined;
    // A card that took a lot: A1 only, gentle, never "Hard again".
    s.days[k] = { ...done(122, ["Hard"]), mood: 2 }; t = f.tonight(k);
    o.hard = t.v === "a1" && t.gentle && t.rows.some((x) => x.word === "it took a lot");
    // The dot: only when the last time lifted them.
    s.days[k] = { card: { id: 122, hands: [[122]] } };
    o.dot = !!f.lastLift(122) && f.lastLine(f.lastLift(122)) === "This one left you calmer last time.";
    s.days[ago(2)] = done(122, ["Drained me"]); o.noDotAfterHard = f.lastLift(122) === null;
    delete s.days[ago(2)];
    o.noDotNew = f.lastLift(999) === null;
    o.today = !f.times(122, k).some((x) => x.k === k);
    // The echo.
    o.echo2 = f.echo(122, ["Calmer"]) === "Calmer, like the last two times.";
    o.echo1 = f.echo(122, ["Enjoyed it"]) === "Enjoyed it, like last time.";
    o.echoNone = f.echo(122, ["More energy"]) === "" && f.echo(122, ["Hard"]) === "" && f.echo(999, ["Calmer"]) === "";
    o.canEcho = f.canEcho(122) && !f.canEcho(999);
    o.mem = f.memWords(f.lastLift(122)) === "it left you calmer";
    // Never a number anywhere it says.
    o.noNumbers = ![f.echo(122, ["Calmer"]), f.lastLine(f.lastLift(122)), f.memWords(f.lastLift(122))].some((x) => /\d/.test(x));
    // Ready for the walk below: card done today, lifted twice before.
    s.days[k] = done(122, ["Calmer"]); s.levels = { ...(s.levels || {}), keepAll: true };
    store.save();
    return o;
  });
  check(r.noneUndone && r.noneRest, "no tonight screen without a card done today");
  check(r.firstA1, "first time: before and after, in words (low, calmer, good)");
  check(r.rested, "no face picked: this morning comes from how rested");
  check(r.noMorning, "nothing from the morning: that row is left out");
  check(r.a3, "lifted twice before and again today: \"Calmer again.\" with the last two");
  check(r.turns && r.sameNight && r.gap, "A3 never two nights running; the same night keeps its screen");
  check(r.hard, "a card that took a lot: before and after only, gently");
  check(r.dot && r.noDotAfterHard && r.noDotNew && r.today, "the dot only when the last time lifted them (never today)");
  check(r.echo2 && r.echo1 && r.echoNone && r.canEcho, "the echo: only a lifting word felt before");
  check(r.mem, "the kept card's memory words");
  check(r.noNumbers, "no numbers in what it says");

  // The evening flow ends on the screen, and logs which one.
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem("daydeck")); s.tester = undefined; localStorage.setItem("daydeck", JSON.stringify(s)); });
  const shown = await p.evaluate(async () => {
    const c = await import("./js/checkin.js");
    return new Promise((res) => {
      c.evening(() => res("closed"));
      const tick = setInterval(() => {
        const r = document.querySelector('#flow input[type=range]'); if (r && !r.dataset.t) { r.dataset.t = 1; r.value = "60"; r.dispatchEvent(new Event("input", { bubbles: true })); }
        const step = document.querySelector("#flow .step:not(.out)"); if (!step) return;
        const gn = [...step.querySelectorAll(".btn-main")].find((x) => x.textContent === "Goodnight");
        if (gn) { clearInterval(tick); res(step.textContent.includes("Calmer") && step.textContent.includes("again") ? "a3" : "other"); return; }
        if (!step.querySelector('.pill[aria-pressed="true"]')) { const pl = step.querySelector('.pill[aria-pressed="false"]'); if (pl) pl.click(); }
        const btn = step.querySelector(".btn-main"); if (btn && btn.getAttribute("aria-disabled") !== "true") btn.click();
      }, 400);
      setTimeout(() => res("timeout"), 15000);
    });
  });
  check(shown === "a3", "End your day ends on \"Calmer again.\" (got " + shown + ")");
  check(!errors.length, "no errors" + (errors.length ? ": " + errors.join(" | ") : ""));
  await b.close(); server.close(); done();
})();
