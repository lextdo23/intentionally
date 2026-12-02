// Install and acquisition counts on the phone (alex 2026-12-02, js/acq.js): a browser visit counts once per session,
// the first Home Screen open counts as an install and later ones as launches, a phone that already had Daydeck isn't
// counted as a new install, nothing carries an ID, offline events wait and go later, and test accounts never send.
// Run: node tests/acquisition-app.test.cjs
const { chromium } = require("playwright");
const { serve, checker } = require("./helpers.cjs");
const { check, done } = checker();
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
// Pretends to be the installed app: the manifest's display mode is standalone.
const STANDALONE = `{ const mm = window.matchMedia.bind(window); window.matchMedia = (q) => q.includes("display-mode: standalone") ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : mm(q); }`;
const ALLOW = `localStorage.setItem("daydeck-acq-test", "1");`;

(async () => {
  const server = await serve();
  const browser = await chromium.launch();
  const errors = [];
  const open = async ({ ua = ANDROID, init = [], fail = false } = {}) => {
    const ctx = await browser.newContext({ userAgent: ua, viewport: { width: 390, height: 844 } });
    const sent = [];
    let down = fail;
    await ctx.route("https://intentionally-push.lextdo.workers.dev/**", async (route) => {
      const req = route.request();
      if (req.url().endsWith("/m/hit")) {
        if (down) return route.abort();
        sent.push(...JSON.parse(req.postData()).events);
        return route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' });
      }
      return route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
    });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    for (const s of [ALLOW, ...init]) await p.addInitScript(s);
    await p.goto(server.url); await p.waitForTimeout(4500);
    return { ctx, p, sent, up: () => (down = false), names: () => sent.map((e) => e.e), launches: () => sent.map((e) => e.e).filter((n) => /^pwa_/.test(n)).join() };
  };

  // A browser visit: once per session.
  { const o = await open();
    check(o.names().filter((n) => n === "website_visit").length === 1, "a browser visit is counted");
    const e = o.sent[0];
    check(e && e.p === "android" && e.m === "browser" && e.s === "direct" && /^\d{4}-\d\d-\d\d$/.test(e.d), "it says Android, browser, direct and the day");
    check(e && Object.keys(e).sort().join() === "c,d,e,id,m,p,s" && /^[0-9a-f]{16}$/.test(e.id), "nothing else travels: only a one-off number, never a person or phone ID");
    await o.p.reload(); await o.p.waitForTimeout(4500);
    check(o.names().filter((n) => n === "website_visit").length === 1, "reloading in the same session isn't another visit");
    check(!o.names().includes("pwa_first_launch"), "a browser visit is never an install");
    await o.ctx.close(); }

  // The installed app: first open, then later opens.
  { const o = await open({ init: [STANDALONE] });
    check(o.launches() === "pwa_first_launch", "the first open from the Home Screen is counted as an install");
    check(o.sent[0] && o.sent[0].m === "app", "and says it was the app");
    await o.p.reload(); await o.p.waitForTimeout(4500);
    check(o.launches() === "pwa_first_launch,pwa_launch", "the next open is a launch, not another install");
    await o.ctx.close(); }

  // Someone who had Daydeck on their Home Screen before counting began.
  { const had = `if (!localStorage.getItem("daydeck")) localStorage.setItem("daydeck", JSON.stringify({ v: 1, started: "2026-11-10", seen: { note: "sleep", testInvite: 1, notifCard: 1, setup: 1 }, days: {} }));`;
    const o = await open({ init: [STANDALONE, had] });
    check(o.launches() === "pwa_launch", "a phone that already had Daydeck isn't counted as a new install");
    await o.ctx.close(); }

  // UTM tags and invite links.
  { const ctx = await browser.newContext({ userAgent: ANDROID }); const sent = [];
    await ctx.route("https://intentionally-push.lextdo.workers.dev/**", (r) => { if (r.request().url().endsWith("/m/hit")) sent.push(...JSON.parse(r.request().postData()).events); r.fulfill({ status: 200, body: "{}" }); });
    const p = await ctx.newPage(); await p.addInitScript(ALLOW);
    await p.goto(server.url + "?utm_source=Instagram&utm_campaign=Bio%20Link!"); await p.waitForTimeout(4500);
    check(sent[0] && sent[0].s === "instagram" && sent[0].c === "bio_link", "a tagged link is credited, made lowercase and tidy");
    await ctx.close(); }
  { const ctx = await browser.newContext({ userAgent: IPHONE }); const p = await ctx.newPage(); await p.addInitScript(ALLOW);
    await p.goto(server.url + "?utm_source=tiktok"); await p.waitForTimeout(1500);
    check(!(await p.$('link[rel="manifest"]')) && p.url().includes("utm_source=tiktok"), "iPhone Safari keeps the tag in the address so the Home Screen copy is credited");
    await ctx.close(); }

  // iPhone Safari's Add to Home Screen screen.
  { const o = await open({ ua: IPHONE });
    check(o.names().includes("install_instructions_viewed"), "the Add to Home Screen steps count as instructions viewed");
    check(o.sent.every((e) => e.p === "ios"), "and say iPhone");
    await o.ctx.close(); }

  // Android: the browser offers installing, so setup starts with the optional install card.
  { const offer = `addEventListener("load", () => setTimeout(() => { const e = new Event("beforeinstallprompt"); e.prompt = () => { window.__prompted = 1; }; e.userChoice = Promise.resolve({ outcome: "accepted" }); dispatchEvent(e); }, 100));`;
    const o = await open({ init: [offer] });
    const title = await o.p.textContent(".acct-title").catch(() => "");
    check(/Add Daydeck to your Home Screen/.test(title), "Android setup starts with the install card when the browser offers it");
    check(o.names().includes("install_instructions_viewed"), "the card counts as instructions viewed");
    await o.p.click("text=Install"); await o.p.waitForTimeout(2500);
    check(await o.p.evaluate(() => window.__prompted === 1), "Install brings up the browser's own install box");
    check(o.names().includes("install_button_clicked"), "the tap counts as install button clicked");
    check(/Welcome to Daydeck/.test(await o.p.textContent(".acct-title").catch(() => "")), "then setup carries on to Welcome");
    await o.p.evaluate(() => dispatchEvent(new Event("appinstalled"))); await o.p.waitForTimeout(2500);
    check(o.names().includes("pwa_installed") && !o.names().includes("pwa_first_launch"), "the browser's appinstalled counts as a confirmed install, never as a first launch");
    await o.ctx.close(); }
  { const o = await open();
    check(/Welcome to Daydeck/.test(await o.p.textContent(".acct-title").catch(() => "")), "without an offer, Android setup goes straight to Welcome");
    await o.ctx.close(); }

  // Offline: kept, then sent once back online.
  { const o = await open({ fail: true });
    const waiting = await o.p.evaluate(() => JSON.parse(localStorage.getItem("daydeck-acq")).q.map((e) => e.e).join());
    check(waiting === "website_visit,active_day,onboarding_started" && o.sent.length === 0, "offline, the visit and setup starting wait on the phone");
    o.up(); await o.p.evaluate(() => dispatchEvent(new Event("online"))); await o.p.waitForTimeout(1000);
    check(o.names().join() === "website_visit,active_day,onboarding_started", "back online, they go once");
    // Daily use (Analytics tab, 2026-12-02): opened today goes once a day, however often Daydeck comes back.
    await o.p.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); }); await o.p.waitForTimeout(2000);
    check(o.names().filter((e) => e === "active_day").length === 1, "opened today is counted once a day");
    check(await o.p.evaluate(() => JSON.parse(localStorage.getItem("daydeck-acq")).q.length) === 0, "and leaves the queue");
    check(await o.p.evaluate(() => !(JSON.parse(localStorage.getItem("daydeck") || "{}").acq)), "it's kept apart from the days, so it's never backed up");
    await o.ctx.close(); }

  // Never from alex's test accounts, or with Global Privacy Control.
  { const o = await open({ init: [`localStorage.setItem("daydeck-account", JSON.stringify({ user: { username: "x", test: true } }));`] });
    check(o.sent.length === 0, "a test account never sends counts");
    await o.ctx.close(); }
  { const o = await open({ init: [`Object.defineProperty(navigator, "globalPrivacyControl", { get: () => true });`] });
    check(o.sent.length === 0, "a browser with Global Privacy Control never sends counts");
    await o.ctx.close(); }

  check(errors.length === 0, "no errors" + (errors.length ? ": " + errors.join(" | ") : ""));
  await browser.close(); server.close(); done();
})();
