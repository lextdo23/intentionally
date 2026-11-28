// Day one by the time setup finished (alex 2026-11-28, thread "Adapt the first day to sign-up time", js/firstday.js):
// before 10am the full morning; 10am to 8pm no sleep check-in, straight to the card; after 8pm no card, the first one
// comes tomorrow morning and the first week starts tomorrow. Only that day changes. Made-up data only.
const { chromium } = require("playwright");
const { serve, checker } = require("./helpers.cjs");

const pillars = [{ name: "Friends", mindsets: ["I feel lonely"] }, { name: "Rest", mindsets: ["I'm exhausted"] }, { name: "Self", mindsets: ["Kinder to myself"] }];

(async () => {
  const server = await serve(), { check, done } = checker();
  const b = await chromium.launch();
  const errors = [];
  // A phone that has just finished setup at `at` (Sydney time), then looked at home at `look`.
  async function home(at, look, days) {
    const ctx = await b.newContext({ viewport: { width: 430, height: 932 }, serviceWorkers: "block", reducedMotion: "reduce", timezoneId: "Australia/Sydney" });
    await ctx.addInitScript(() => { localStorage.setItem("daydeck-account", JSON.stringify({ skip: 1 })); });
    await ctx.route("https://intentionally-push.lextdo.workers.dev/**", (r) => r.abort());
    const p = await ctx.newPage(); p.on("pageerror", (e) => errors.push(e.message));
    await p.clock.install({ time: new Date(at) });
    await p.goto(server.url);
    const first = await p.evaluate(async ({ pillars, days }) => {
      const store = await import("./js/store.js"), fd = await import("./js/firstday.js");
      const s = store.get(); s.pillars = pillars; s.seen = { ...(s.seen || {}), note: "sleep", testInvite: 1, crumbsOffer: 1, notifCard: 1, setup: 1 };
      const w = fd.mark(); Object.assign(s.days, days || {}); store.save();
      return { w, started: store.get().started, day: store.get().first.day };
    }, { pillars, days });
    await p.clock.setFixedTime(new Date(look));
    await p.reload(); await p.clock.runFor(4000);
    const o = await p.evaluate(async () => {
      const draw = await import("./js/draw.js");
      const m = document.querySelector(".pill .btn-main, .btn-main");
      const date = document.querySelector(".home-card .card-date");
      return { main: m ? m.textContent.trim() : "", line: (document.querySelector(".greet-line") || {}).textContent || "",
        date: date ? date.textContent : "", due: draw.cardDue(), top: (document.querySelector(".top-line") || {}).textContent || "" };
    });
    await ctx.close();
    return { ...first, ...o };
  }

  const am = await home("2026-12-01T08:30:00+11:00", "2026-12-01T09:00:00+11:00");
  check(am.w === "am" && am.main === "Start your day", "before 10am: the full morning, Start your day");
  const amLate = await home("2026-12-01T09:58:00+11:00", "2026-12-01T10:20:00+11:00");
  check(amLate.w === "am" && amLate.main === "Start your day", "finished at 9:58: the sleep check-in is still there at 10:20");

  const day = await home("2026-12-01T13:00:00+11:00", "2026-12-01T14:00:00+11:00");
  check(day.w === "day" && day.main === "Draw your card" && day.line === "Next, your card.", "10am to 8pm: no sleep check-in, straight to Draw your card");
  check(day.started === null, "10am to 8pm: the first week starts today, as usual (set at the first check-in)");
  const day5 = await home("2026-12-01T13:00:00+11:00", "2026-12-01T17:30:00+11:00");
  check(day5.main === "Draw your card", "10am to 8pm: Draw your card stays the main button after 3pm");

  const late = await home("2026-12-01T21:00:00+11:00", "2026-12-01T21:05:00+11:00");
  check(late.w === "late" && !late.due, "after 8pm: no card tonight");
  check(late.main === "End your day" && late.line === "Your first card comes tomorrow morning.", "after 8pm: End your day, and the first card comes tomorrow morning");
  check(late.started === "2026-12-02", "after 8pm: the first week starts tomorrow");
  check(!/Day \d/.test(late.top), "after 8pm: no \"Day 0 of your first week\"");
  const ended = await home("2026-12-01T21:00:00+11:00", "2026-12-01T21:30:00+11:00", { "2026-12-01": { mood: 3, feel: ["calm"] } });
  check(ended.main.includes("Going to sleep") && /Wed 2 Dec/.test(ended.date), "after ending it: tomorrow's card waits, dated tomorrow, Going to sleep");
  const midnight = await home("2026-12-02T00:40:00+11:00", "2026-12-02T01:00:00+11:00");
  check(midnight.w === "late" && midnight.main === "End your day" && !midnight.due && midnight.day === "2026-12-01", "after midnight counts as the night before: no Start your day, no card");

  const next = await home("2026-12-01T21:00:00+11:00", "2026-12-02T08:00:00+11:00");
  check(next.main === "Start your day" && /Day 1 of your first week/.test(next.top), "the next morning: an ordinary first day, Day 1");
  const nextDay = await home("2026-12-01T13:00:00+11:00", "2026-12-02T08:00:00+11:00");
  check(nextDay.main === "Start your day", "a day-window sign-up gets the full morning the next day");

  check(!errors.length, "no errors" + (errors.length ? ": " + errors.join(" | ") : ""));
  await b.close(); server.close(); done();
})();
