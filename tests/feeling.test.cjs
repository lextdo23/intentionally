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

  // Days the card wasn't done (alex 2026-12-02): N2 / N3 taking turns on low evenings, N7 on good ones, M1, M3.
  const q = await p.evaluate(async () => {
    const store = await import("./js/store.js"), f = await import("./js/feeling.js"), util = await import("./js/util.js");
    const s = store.get(), k = util.dayKey(), ago = (n) => util.addDays(k, -n), o = {};
    const lift = (id) => ({ id, hands: [[id]], done: true, felt: ["Calmer"] });
    s.days = {}; s.tonight = undefined;
    // Low tonight, nothing before: no screen.
    s.days[k] = { mood: 2, feel: ["flat"] }; o.none = f.night(k) === null;
    // An earlier low day followed by an okay one: N2, in words.
    s.days[ago(10)] = { mood: 1, feel: ["tired"] }; s.days[ago(9)] = { mood: 3 };
    s.days[ago(20)] = { mood: 2, feel: ["flat"] }; s.days[ago(19)] = { mood: 4 };
    let t = f.night(k);
    o.n2 = t && t.v === "n2" && t.pk === ago(20) && t.word === "flat" && t.next === "good";
    // A low day followed by another low day doesn't count.
    s.days[ago(19)].mood = 2; t = f.night(k); o.n2true = t && t.pk === ago(10) && t.next === "okay";
    s.days[ago(19)].mood = 4;
    // Words from a good day go under it.
    s.days[ago(5)] = { mood: 5, helped: ["Got outside"] }; o.good = f.night(k).good.words[0] === "Got outside";
    // A card that lifted them on a low day: both true, so they take turns.
    s.days[ago(15)] = { mood: 1, card: lift(122) };
    t = f.night(k); o.first = t.v === "n2"; f.seen(t);
    o.sameNight = f.night(k).v === "n2";
    s.tonight.k = ago(1); t = f.night(k); o.turn = t.v === "n3" && t.id === 122 && t.mood === "rough"; f.seen(t);
    s.tonight.k = ago(1); o.back = f.night(k).v === "n2";
    // A done card's own screen still wins; okay evenings get nothing.
    s.days[k] = { mood: 2, card: lift(122) }; o.doneWins = (f.night(k) || {}).v === "a1";
    s.days[k] = { mood: 3 }; o.okay = f.night(k) === null;
    // Good evening: ask, at most twice a week.
    s.tonight = undefined; s.days[k] = { mood: 4 }; t = f.night(k); o.n7 = t && t.v === "n7";
    s.days[ago(2)] = { mood: 4, hAsk: 1 }; o.once = (f.night(k) || {}).v === "n7";
    s.days[ago(4)] = { mood: 4, hAsk: 1 }; o.twice = f.night(k) === null;
    s.days[ago(4)].hAsk = 0;
    f.helped(k, ["Saw or spoke to someone"]); o.saved = store.day(k).helped[0] === "Saw or spoke to someone";
    f.helped(k, []); o.cleared = !store.day(k).helped;
    // M1, only when true.
    s.days = {};
    o.m1none = f.nightLine(0, k) === null && !f.canNightLine(k);
    s.days[ago(1)] = { mood: 3, sleep: { rested: 1 } }; s.days[ago(3)] = { mood: 4, sleep: { rested: 0 } }; s.days[ago(5)] = { mood: 1, sleep: { rested: 1 } };
    let m = f.nightLine(1, k); o.m1rough = m && m.line === "The last two times, the day still turned out okay.";
    o.m1mid = f.nightLine(2, k) === null;
    o.m1restNo = f.nightLine(4, k) === null;
    s.days[ago(2)] = { mood: 4, sleep: { rested: 3 }, card: { id: 122, hands: [[122]], done: true, felt: ["Enjoyed it"] } };
    m = f.nightLine(4, k); o.m1rest = m && m.line === "Last time you felt like this, you enjoyed your card.";
    // M3: after a rough night, a card that helped on a harder day takes a spot, if it's in the deck.
    s.days = {}; s.days[ago(8)] = { mood: 1, card: lift(122) };
    s.days[k] = { sleep: { rested: 3 } };
    o.m3calm = f.roughHand(k, [1, 2, 3], [122]).rough === null;
    s.days[k] = { sleep: { rested: 0 } };
    let r = f.roughHand(k, [1, 2, 3], [122]); o.m3 = r.rough === 122 && r.ids.includes(122) && r.ids.length === 3;
    o.m3deck = f.roughHand(k, [1, 2, 3], [5]).rough === null;
    s.days[k] = {}; s.days[ago(1)] = { mood: 2 }; o.m3low = f.roughHand(k, [1, 2, 3], [122]).rough === 122;
    o.noNumbers = ![f.nightLine(1, k), f.nightLine(4, k)].filter(Boolean).some((x) => /\d/.test(x.line));
    s.days = {}; s.tonight = undefined; store.save();
    return o;
  });
  check(q.none, "no-card low evening with nothing true: no screen");
  check(q.n2 && q.n2true && q.good, "days like this before: an earlier low day and the better day after, in words, with words from a good day");
  check(q.first && q.sameNight && q.turn && q.back, "low evenings take turns between days like this and what still helped" + (q.first && q.sameNight && q.turn && q.back ? "" : " " + JSON.stringify([q.first, q.sameNight, q.turn, q.back])));
  check(q.doneWins && q.okay, "a done card keeps its own screen; an okay evening gets nothing");
  check(q.n7 && q.once && q.twice && q.saved && q.cleared, "a good evening asks what helped, at most twice a week");
  check(q.m1none && q.m1rough && q.m1mid && q.m1restNo && q.m1rest && q.noNumbers, "the morning line only when it's true");
  check(q.m3 && q.m3calm && q.m3deck && q.m3low, "a card that helped on a rough day joins the hand after a rough night or low evening");
  check(!errors.length, "no errors" + (errors.length ? ": " + errors.join(" | ") : ""));
  await b.close(); server.close(); done();
})();
