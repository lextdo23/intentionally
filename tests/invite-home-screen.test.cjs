// An invite link opened in Safari on an iPhone (alex 2026-11-29, thread "Grow Daydeck through friend referrals"):
// Safari has to add Daydeck to the Home Screen first, and the Home Screen copy has its own memory. So in Safari the
// link stays in the address and the manifest goes, so the Home Screen copy opens with it. Elsewhere the address is
// tidied as before. A link already used is never noted again (the Home Screen copy opens with it every time).
const { chromium } = require("playwright");
const { serve, checker } = require("./helpers.cjs");
const { check, done } = checker();
const T = "abcdefghijklmnopqrstuvwxyz012345";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

(async () => {
  const server = await serve();
  const browser = await chromium.launch();
  const errors = [];
  const open = async (ua, before) => {
    const ctx = await browser.newContext({ userAgent: ua, viewport: { width: 390, height: 844 } });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    if (before) await p.addInitScript(before);
    await p.goto(server.url + "?add=" + T); await p.waitForTimeout(1500);
    return { ctx, p };
  };

  // Safari on an iPhone: the link stays, the manifest goes, and the link is noted.
  { const { ctx, p } = await open(IPHONE);
    check(p.url().includes("add=" + T), "iPhone Safari: the invite stays in the address for the Home Screen copy");
    check(!(await p.$('link[rel="manifest"]')), "iPhone Safari: the manifest is taken off so its start address can't replace it");
    const j = await p.evaluate(() => JSON.parse(localStorage.getItem("daydeck-friends") || "{}").join);
    check(j === T, "iPhone Safari: the invite is noted too");
    await ctx.close(); }

  // Anywhere else (and the Home Screen copy itself): tidied as before, manifest kept.
  { const { ctx, p } = await open(undefined);
    check(!p.url().includes("add="), "elsewhere: the invite is tidied from the address");
    check(!!(await p.$('link[rel="manifest"]')), "elsewhere: the manifest stays");
    await ctx.close(); }

  // A link already used isn't noted again.
  { const { ctx, p } = await open(undefined, `localStorage.setItem("daydeck-friends", JSON.stringify({ usedJoin: ["${T}"] }))`);
    const j = await p.evaluate(() => JSON.parse(localStorage.getItem("daydeck-friends") || "{}").join);
    check(!j, "a link already used is left alone, so a request someone said no to never comes back");
    await ctx.close(); }

  check(errors.length === 0, "no errors" + (errors.length ? ": " + errors.join(" | ") : ""));
  await browser.close(); server.close(); done();
})();
