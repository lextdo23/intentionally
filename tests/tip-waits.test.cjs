// Helpers wait for setup (alex 2026-12-04, thread "Finish tutorials for every feature": "on the setup, the helpers come
// before they even finish set up"). Signing in during setup can bring a level that's waiting for its tip; the tip must
// not show over setup's screens, only on home once setup has closed. Made-up data only.
const { chromium } = require("playwright");
const { serve, checker } = require("./helpers.cjs");

(async () => {
  const server = await serve(), { check, done } = checker();
  const b = await chromium.launch();
  const errors = [];
  const ctx = await b.newContext({ viewport: { width: 430, height: 932 }, serviceWorkers: "block", reducedMotion: "reduce", timezoneId: "Australia/Sydney" });
  await ctx.addInitScript(() => { localStorage.setItem("daydeck-account", JSON.stringify({ skip: 1 })); });
  await ctx.route("https://intentionally-push.lextdo.workers.dev/**", (r) => r.abort());
  const p = await ctx.newPage(); p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(server.url); await p.waitForTimeout(2500);
  await p.evaluate(async () => {
    const store = await import("./js/store.js"), dev = await import("./js/dev.js");
    const s = store.get(); s.pillars = [{ name: "Rest", mindsets: ["I'm exhausted"] }]; s.started = "2026-12-01";
    s.seen = { ...(s.seen || {}), setup: 1, testInvite: 1, notifCard: 1, crumbsOffer: 1 }; store.save();
    dev.morningFor("2026-12-01", 3); dev.cardDoneFor("2026-12-01"); dev.eveningFor("2026-12-01", 3);
    dev.setLevel(2); store.get().levels.tips = { days: 1 }; store.save();
  });
  await p.reload(); await p.waitForTimeout(2500);
  const r = await p.evaluate(async () => {
    const account = await import("./js/account.js"), tips = await import("./js/tips.js");
    (await import("./js/store.js")).get().levels.tips = {};
    account.openLayer(() => {}, "Setup");
    account.slide(() => { const d = document.createElement("div"); d.className = "acct-screen"; d.textContent = "Notifications"; return d; });
    tips.soon(0); await new Promise((ok) => setTimeout(ok, 800));
    const during = !!document.querySelector(".tip-layer");
    account.closeLayer("done"); tips.soon(0); await new Promise((ok) => setTimeout(ok, 800));
    return { during, after: !!document.querySelector(".tip-layer") };
  });
  check(!r.during, "the Your days tip doesn't show over setup's screens");
  check(r.after, "it shows on home once setup has closed");
  check(!errors.length, "no errors" + (errors.length ? ": " + errors.join(" | ") : ""));
  await b.close(); server.close(); done();
})();
