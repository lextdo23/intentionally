// The photo row in End your day (js/checkin.js photoCue, alex 2026-12-02): once the card is done and there's no photo,
// one quiet row on step 1 opens the phone's own picker; the photo it saves is the day's photo. Nothing on rest days or
// when a photo's already there. SHOTS=1 saves pictures.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const { serve, checker } = require("./helpers.cjs");
const SHOTS = process.env.SHOTS ? path.join(__dirname, "..", "..", "photo-row-shots") : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const day = (n) => { const d = new Date(Date.now() - n * 864e5 - 4 * 3600e3); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

(async () => {
  const server = await serve(), { check, done } = checker();
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2, hasTouch: true });
  await ctx.addInitScript(() => { localStorage.setItem("daydeck-account", JSON.stringify({ skip: 1 })); });
  await ctx.route("https://intentionally-push.lextdo.workers.dev/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}', headers: { "access-control-allow-origin": "*" } }));
  const p = await ctx.newPage(); const errors = []; p.on("pageerror", (e) => errors.push(e.message));
  const shot = async (n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png") }); };
  const sleep = { bed: 23 * 60, wake: 7 * 60, rested: 3, tags: [] };
  const seed = (today) => {
    const days = {};
    for (let i = 1; i < 6; i++) days[day(i)] = { mood: 3, feel: ["calm"], sleep, card: { id: 1, done: true, how: 3, felt: ["Enjoyed it"] }, pil: [] };
    days[day(0)] = Object.assign({ sleep, card: { id: 2, done: true, how: 3, felt: ["Enjoyed it"] } }, today);
    return { v: 1, started: day(5), days, seen: { note: "sleep", testInvite: 1 }, levels: { reset: 2, base: 33, seen: 2, tips: { days: 1 } }, notes: { sleepHint: 1, feelOwn: 1 }, when: { asked: 1 }, ph: { noted: 1 } };
  };
  const load = async (state) => { await p.goto(server.url); await p.evaluate((s) => localStorage.setItem("daydeck", JSON.stringify(s)), state); await p.reload(); await p.waitForTimeout(1800);
    await p.evaluate(() => document.querySelectorAll(".tip-layer, .sheet-host").forEach((e) => e.remove())); };
  const open = async () => { await p.click("#pill .pill-act button.btn-main"); await p.waitForTimeout(900); };
  const data = () => p.evaluate(() => JSON.parse(localStorage.getItem("daydeck")));

  // ---- Card done, no photo: the row is there ----
  await load(seed({}));
  await open();
  const row = await p.$("#flow .photo-cue");
  check(!!row, "card done and no photo: the row shows on step 1");
  check(!!row && (await row.innerText()).includes("Add a photo from today?"), "it asks quietly");
  await shot("1-row");

  // ---- It opens the phone's own picker, and the photo becomes the day's photo ----
  const [chooser] = await Promise.all([p.waitForEvent("filechooser"), p.click("#flow .photo-cue")]);
  check(!!chooser, "tapping it opens the phone's own picker");
  await chooser.setFiles({ name: "x.png", mimeType: "image/png", buffer: await p.screenshot() });
  await p.waitForSelector(".cam .cam-after:not([hidden])", { timeout: 8000 });
  await shot("2-use");
  await p.click(".cam .cam-after .btn-main"); await p.waitForTimeout(1500);
  const st = await data(), d = st.days[day(0)];
  check(!!d.ph, "the photo is kept as today's photo");
  check(/Photo added/.test(await p.$eval("#flow .photo-cue", (e) => e.innerText)), "the row now says Photo added");
  await shot("3-added");

  // ---- Already a photo, or a rest day: no row ----
  await load(seed({ ph: { v: 1 } }));
  await open();
  check(!(await p.$("#flow .photo-cue")), "a photo is already there: no row");
  await load(seed({ rest: 1, card: undefined }));
  await open();
  check(!(await p.$("#flow .photo-cue")), "a rest day: no row");

  check(errors.length === 0, "no errors: " + errors.join("; "));
  await b.close(); server.close(); done();
})();
