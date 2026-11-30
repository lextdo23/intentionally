// Usage tab (alex 2026-11-26): the app notes how long it was open each visit (only for testers who agreed to the
// new consent), and the tester page's sums group opens into visits correctly: a quick return is the same visit,
// lengths, visits a day, days opened, coming back on day N, and what was done each visit. Made-up data only.
const { chromium } = require("playwright");
const { serve, checker } = require("./helpers.cjs");

const now = Date.now();
const kOf = (t) => { const d = new Date(t - 4 * 3600e3); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const DAY = 864e5, MIN = 6e4;

(async () => {
  const server = await serve(), { check, done } = checker();
  const b = await chromium.launch(), errors = [];

  // 1. The app: leaving notes how long it was open; an old consent (2) sends nothing until asked again.
  for (const consent of [3, 2]) {
    const ctx = await b.newContext(), p = await ctx.newPage(), sends = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await ctx.route("https://intentionally-push.lextdo.workers.dev/**", (r) => {
      if (r.request().url().endsWith("/t/send")) sends.push(JSON.parse(r.request().postData()));
      r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}', headers: { "access-control-allow-origin": "*" } });
    });
    await p.goto(server.url);
    await p.evaluate((c) => localStorage.setItem("daydeck", JSON.stringify({ v: 1, started: "2026-11-01", days: {}, seen: { note: "x", setup: 1, testInvite: 1 },
      tester: { on: true, consent: c, code: "T-USE1", key: "0123456789abcdef0123456789abcdef", queue: [], sent: 1, all: true } })), consent);
    await p.reload(); await p.waitForTimeout(2500);
    await p.evaluate(() => { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" }); document.dispatchEvent(new Event("visibilitychange")); });
    await p.waitForTimeout(800);
    const evs = sends.flatMap((s) => s.events || []), close = evs.filter((e) => e[1] === "close");
    if (consent === 3) {
      check(evs.some((e) => e[1] === "open"), "opening the app is noted");
      check(close.length === 1 && Number.isInteger(close[0][2]) && close[0][2] >= 2 && close[0][2] < 30, `leaving notes the seconds it was open (${close[0] && close[0][2]})`);
    } else check(close.length === 0, "a tester who agreed to the older list isn't sent visit lengths before agreeing again");
    await ctx.close();
  }

  // 2. The tester page's sums.
  const p = await b.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(server.url + "testers.html"); await p.waitForFunction(() => window.__render);
  const start = now - 8 * DAY, T = { code: "T-USE", joined: start, seen: now, phone: "iPhone", version: "d134", started: kOf(start), nudges: "{}" };
  const ev = (t, name, val) => ({ code: "T-USE", t, name, val: val === undefined ? null : JSON.stringify(val) });
  const at = (d, h, m = 0) => { const x = new Date(start + d * DAY); x.setHours(h, m, 0, 0); return x.getTime(); };
  const E = [
    // day 0 morning: check-in and card, leaves for 30 sec, comes back (same visit), 2 min in all
    ev(at(0, 8), "open"), ev(at(0, 8) + 10e3, "am_done", { secs: 40 }), ev(at(0, 8) + 50e3, "card_keep", { id: 1 }), ev(at(0, 8) + 60e3, "close", 60),
    ev(at(0, 8) + 90e3, "open"), ev(at(0, 8) + 100e3, "photo_offer"), ev(at(0, 8) + 150e3, "close", 60),
    // day 0 evening: from a notification, evening check-in, 3 min
    ev(at(0, 8) + 120e3, "card_did", 1),
    ev(at(0, 20), "open", "nudge"), ev(at(0, 20) + 30e3, "pm_done", { secs: 60 }), ev(at(0, 20) + 180e3, "close", 180),
    // day 1: just looked, 8 sec
    ev(at(1, 12), "open"), ev(at(1, 12) + 8e3, "close", 8),
    // day 7: looked at Your days, an error, length unknown (old app, no close)
    ev(at(7, 9), "open"), ev(at(7, 9) + 5e3, "days_open"), ev(at(7, 9) + 6e3, "error", "boom"),
  ];
  const err = await p.evaluate((d) => { try { window.__render(d); return null; } catch (e) { return e.message; } }, { at: now, testers: [T], days: [], events: E });
  check(err === null, "the page shows the Usage tab without errors");
  await p.click('.ttabs [data-tab="usage"]');
  const u = await p.evaluate(() => {
    const secs = [...document.querySelectorAll('#out [data-g="usage"]')].filter((s) => !s.hidden);
    const get = (t) => { const s = secs.find((x) => x.querySelector("h2") && x.querySelector("h2").textContent === t); return s ? (t === "Recent visits" ? s.textContent : s.innerText) : ""; };
    const tiles = [...document.querySelectorAll('#out .tiles[data-g="usage"] .tile b')].map((b) => b.textContent);
    return { n: secs.length, tiles, row: (document.querySelector('#out [data-g="usage"] tbody tr') || {}).innerText || "",
      come: get("Do people come back after day one?"), often: get("How often do people open it?"), long: get("How long do people stay?"),
      what: get("What do people do each visit?"), card: get("When do people do their card?"), recent: get("Recent visits"), smooth: get("Does it run smoothly?") };
  });
  check(u.n >= 7, `every Usage section shows on its tab (${u.n})`);
  check(u.tiles[0] === "1" && u.tiles[1] === "2 min", `tiles: usual visits a day and a usual visit (${u.tiles.join(" | ")})`);
  check(/9 days/.test(u.row) && /3 of 9/.test(u.row), `days on Daydeck and days opened (${u.row.replace(/\s+/g, " ")})`);
  check(/1 day after starting \(1 of 1\)/.test(u.come) && /7 days after starting \(1 of 1\)/.test(u.come) && /2 days after starting \(0 of 1\)/.test(u.come), "coming back on day 1, 2 and 7 counts exact days");
  check(/4 visits in all/.test(u.often), "a return within a minute is the same visit (4 visits, not 5)");
  check(/Started from a notification: 1/.test(u.often), "visits from a notification are counted");
  check(/Known for 3 of 4 visits/.test(u.long), "a visit with no close has an unknown length");
  check(/Just looked \(nothing tapped\)\s*1/.test(u.what) && /Morning check-in\s*1/.test(u.what) && /Photos\s*1/.test(u.what), "what each visit did, including the part after a quick return");
  check(/Morning check-in \+ Today's card \+ Photos/.test(u.what), "the most common visits are listed by what was done together");
  check(/Morning \(before 12\)\s*1/.test(u.card) && /Under 30 min\s*1/.test(u.card) && /Done in the same visit it was drawn: 1 \(100%\)/.test(u.card), "when the card was done, how long after keeping it, and in the same visit");
  check(/8:02 am/.test(u.row), `each tester's usual card time is in the table (${u.row.replace(/\s+/g, " ")})`);
  check(/length unknown/.test(u.recent) && /from a notification/.test(u.recent) && /1 error/.test(u.recent), "recent visits show length, notifications and errors");
  check(/Error-free visits: 75%/.test(u.smooth), "error-free visits are a share of all visits");
  // 3. What each tester does each day (alex 2026-11-29): each opened day becomes one kind, and the tester's own days are listed.
  const D = { code: "T-DAY", joined: start, seen: now, phone: "iPhone", version: "d186", started: kOf(start), nudges: "{}" };
  const dv = (t, name, val) => ({ code: "T-DAY", t, name, val: val === undefined ? null : JSON.stringify(val) });
  const E2 = [
    // day 0: the full day
    dv(at(0, 8), "open"), dv(at(0, 8) + 5e3, "am_done", { secs: 40 }), dv(at(0, 8) + 9e3, "card_keep", { id: 1 }), dv(at(0, 8) + 20e3, "card_did", 1), dv(at(0, 8) + 30e3, "close", 30),
    dv(at(0, 20), "open"), dv(at(0, 20) + 5e3, "pm_done", { secs: 50 }), dv(at(0, 20) + 9e3, "close", 9),
    // day 1: both check-ins, card drawn but never done
    dv(at(1, 8), "open"), dv(at(1, 8) + 5e3, "am_done", { secs: 40 }), dv(at(1, 8) + 9e3, "card_keep", { id: 2 }), dv(at(1, 8) + 20e3, "close", 20),
    dv(at(1, 21), "open"), dv(at(1, 21) + 5e3, "pm_done", { secs: 50 }), dv(at(1, 21) + 9e3, "close", 9),
    // day 2: only the Friends feed: read 7 moments, said I see you twice, one comment
    dv(at(2, 13), "open"), dv(at(2, 13) + 2e3, "tab", "friends"), dv(at(2, 13) + 5e3, "see", 1), dv(at(2, 13) + 6e3, "see_double", 1),
    dv(at(2, 13) + 8e3, "comment", { own: 0, from: "feed", reply: 0 }), dv(at(2, 13) + 60e3, "feed_seen", { w: "tab", n: 7, end: 1 }), dv(at(2, 13) + 60e3, "close", 60),
    // day 3: opened and left
    dv(at(3, 9), "open"), dv(at(3, 9) + 4e3, "close", 4),
  ];
  const err2 = await p.evaluate((d) => { try { window.__render(d); return null; } catch (e) { return e.message; } }, { at: now, testers: [D], days: [], events: E2 });
  check(err2 === null, "the page shows each tester's days without errors" + (err2 ? ": " + err2 : ""));
  await p.click('.ttabs [data-tab="usage"]');
  const dd = await p.evaluate(() => {
    const s = [...document.querySelectorAll('#out [data-g="usage"]')].find((x) => x.querySelector("h2") && x.querySelector("h2").textContent === "What does each tester do each day?");
    if (!s) return [...document.querySelectorAll("#out h2")].map((x) => x.textContent).join(" / ");
    s.querySelectorAll("details").forEach((d) => (d.open = true));
    return { text: s.innerText, row: (s.querySelector("tbody tr") || {}).innerText || "", items: [...s.querySelectorAll("details li")].map((li) => li.innerText.replace(/\s+/g, " ")) };
  });
  check(dd && typeof dd === "object", "the day-by-day section shows " + (typeof dd === "string" ? dd : ""));
  if (dd) {
    check(/The full day\s*1/.test(dd.text) && /Check-ins, no card\s*1/.test(dd.text) && /Just friends\s*1/.test(dd.text) && /Opened and left\s*1/.test(dd.text), "each opened day is one kind of day");
    check(/T-DAY\s+50%\s+25%\s+50%\s+25%\s+0%/.test(dd.row), `how often each part was done on opened days (${dd.row.replace(/\s+/g, " ")})`);
    check(dd.items.some((x) => /Just friends/.test(x) && /Read 7 moments/.test(x) && /Said I see you 2 times/.test(x) && /1 comment/.test(x)), "a friends day says how many moments were read, I see yous and comments");
    check(dd.items.some((x) => /Check-ins, no card/.test(x) && /Drew a card, not done/.test(x)), "a card drawn but not done is said");
    check(dd.items.some((x) => /Didn't open Daydeck/.test(x)), "days without an open are listed too");
    check(dd.items.length === 9, `the last days since starting are listed (${dd.items.length})`);
  }
  // 4. Every tester's days as a grid, with what to watch out for (alex 2026-11-30).
  const g = await p.evaluate(() => {
    const box = document.querySelector("#out .grid-days"); if (!box) return null;
    const row = () => [...box.querySelectorAll(".gr-scroll .gr-row[data-flags] b.day")].map((b) => b.classList.contains("pre") ? "pre" : b.classList.contains("none") ? "none" : [...b.querySelectorAll("i")].map((i) => i.classList.contains("on") ? 1 : i.classList.contains("half") ? "o" : 0).join(""));
    const out = { cells: row(), flags: box.querySelector(".gr-row[data-flags]").dataset.flags, tag: (box.querySelector(".gr-who em") || {}).textContent || "" };
    const chip = document.querySelector('.watch button[data-watch="quiet"]');
    out.quietOn = !chip.disabled;
    chip.click(); out.shown = [...box.querySelectorAll(".gr-names .gr-row[data-flags]")].filter((r) => !r.hidden).length; out.why = document.querySelector(".watch-why").textContent;
    out.friendsOff = document.querySelector('.watch button[data-watch="friends"]').disabled;
    box.querySelectorAll(".gr-scroll b.day:not(.pre)")[2].click(); out.say = document.querySelector(".gr-say").textContent;
    box.querySelector('[data-tl="T-DAY"]').click();
    const tl = document.querySelector('.tl[data-code="T-DAY"]'); out.tlOpen = tl && !tl.hidden; out.tlRows = tl ? tl.querySelectorAll(".tl-row:not(.tl-ticks)").length : 0;
    out.tlDots = tl ? [...tl.querySelectorAll(".tl-line i")].map((i) => i.className) : [];
    if (tl) { tl.querySelector(".tl-line i.fr").click(); out.tlSay = tl.querySelector(".tl-say").textContent;
      tl.querySelector('[data-span="today"]').click(); out.tlToday = [...tl.querySelectorAll(".tl-row:not(.tl-ticks)")].filter((r) => !r.hidden).map((r) => r.querySelector("span").textContent); }
    document.querySelector(".tl-today").click(); const all = document.querySelector(".tl-all"); out.allOpen = all && !all.hidden && tl.hidden; out.allRows = all ? [...all.querySelectorAll(".tl-row:not(.tl-ticks)")].map((r) => r.querySelector("span").textContent) : [];
    return out;
  });
  check(!!g, "the grid of every tester's days shows on the Usage tab");
  if (g) {
    const c = g.cells.filter((x) => x !== "pre");
    // lights: morning, card (o = drawn, not done), photo, evening, friends, shared
    check(c.length === 9 && c[0] === "110100" && c[1] === "1o0100" && c[2] === "000010" && c[3] === "000000" && c.slice(4).every((x) => x === "none"), `one stack of lights a day since they started (${c.join(" ")})`);
    check(g.quietOn && /quiet/.test(g.flags) && /Gone quiet/.test(g.tag), `a tester who hasn't opened in 3+ days is flagged gone quiet (${g.flags})`);
    check(g.shown === 1 && /3 days or more/.test(g.why), "tapping a watch-out shows only the testers it's true for, and why it matters");
    check(g.friendsOff, "a watch-out that isn't true for anyone can't be picked");
    check(/T-DAY/.test(g.say) && /Just friends: Read 7 moments/.test(g.say), `tapping a day says what they did (${g.say})`);
    check(g.tlOpen && g.tlRows === 9, `tapping a tester opens their days hour by hour (${g.tlRows} days)`);
    check(["am", "kept", "card", "pm", "fr"].every((c) => g.tlDots.includes(c)), `dots for each thing they did (${[...new Set(g.tlDots)].join(" ")})`);
    check(g.tlToday.length === 1 && g.tlToday[0] === "Today", `Just today shows only today's line (${g.tlToday.join(", ")})`);
    check(g.allOpen && g.allRows.length === 1 && g.allRows[0] === "T-DAY", `Just today, hour by hour shows every tester's today (${g.allRows.join(", ")})`);
    check(/\d:\d\d/.test(g.tlSay || "") && /Opened Friends|Said I see you|Read 7 moments|Commented/.test(g.tlSay || ""), `tapping a dot says when and what (${g.tlSay})`);
  }
  // 5. The numbers line up (alex 2026-11-30): days counted from the first day of tester data, a second "open" in the
  // same visit isn't a new visit, something done without an "open" still counts the day, and one cut-off visit
  // doesn't blank Time a day.
  const N = { code: "T-NUM", joined: now - 19 * DAY, seen: now, phone: "iPhone", version: "d188", started: kOf(now - 19 * DAY), nudges: "{}" };
  const nv = (t, name, val) => ({ code: "T-NUM", t, name, val: val === undefined ? null : JSON.stringify(val) });
  const atN = (d, h, m = 0) => { const x = new Date(now - d * DAY); x.setHours(h, m, 0, 0); return x.getTime(); };
  const E3 = [
    // 2 days ago: a notification opens it (the phone says open twice), 2 min, then a second visit the iPhone cut off (no close)
    nv(atN(2, 9), "open", "nudge"), nv(atN(2, 9) + 2e3, "open"), nv(atN(2, 9) + 10e3, "am_done", { secs: 40 }), nv(atN(2, 9) + 120e3, "close", 120),
    nv(atN(2, 18), "open"), nv(atN(2, 18) + 5e3, "card_did", 1), nv(atN(1, 1), "card_did", 1),   // and again at 1am (still that night on Daydeck's day)
    // yesterday: no "open" at all, just a card kept and an evening check-in, then leaving
    nv(atN(1, 10), "card_keep", { id: 3 }), nv(atN(1, 10) + 30e3, "close", 30), nv(atN(1, 21), "pm_done", { secs: 50 }), nv(atN(1, 21) + 40e3, "close", 40),
  ];
  const err3 = await p.evaluate((d) => { try { window.__render(d); return null; } catch (e) { return e.message; } }, { at: now, testers: [N], days: [], events: E3 });
  check(err3 === null, "the page draws the line-up check without errors" + (err3 ? ": " + err3 : ""));
  await p.click('.ttabs [data-tab="usage"]');
  const nr = await p.evaluate(() => {
    const s = [...document.querySelectorAll('#out [data-g="usage"]')].find((x) => x.querySelector("h2") && x.querySelector("h2").textContent === "How long has each tester been on Daydeck?");
    const cells = [...s.querySelectorAll("tbody tr td")].map((td) => td.textContent);
    const days = [...document.querySelectorAll(".grid-days .gr-scroll .gr-row[data-flags] b.day")].filter((b) => !b.classList.contains("pre")).map((b) => b.classList.contains("none") ? "none" : "open");
    return { cells, days };
  });
  check(/^3 days$/.test(nr.cells[1]), `"Testing for" counts from the first day of tester data, not the day they started Daydeck (${nr.cells[1]})`);
  check(/^2 of 3/.test(nr.cells[2]), `days opened counts a day with something done but no "open" (${nr.cells[2]})`);
  check(nr.cells[3] === "2", `a second "open" in the same visit isn't another visit (visits a day: ${nr.cells[3]})`);
  check(nr.cells[5] !== "–", `one cut-off visit doesn't blank Time a day (${nr.cells[5]})`);
  check(nr.cells[6] === "Not opened", `Card today says what happened today (${nr.cells[6]})`);
  check(nr.cells[7] === "9:30 pm", `Usual card time counts from 4am, so 6pm and 1am average to late evening, not mid-morning (${nr.cells[7]})`);
  check(nr.days.join(" ") === "open open none", `the grid shows the same 3 days and the same 2 opened (${nr.days.join(" ")})`);
  check(errors.length === 0, "no errors on the page" + (errors.length ? ": " + errors.join(" | ") : ""));
  await b.close(); server.close(); done();
})();
