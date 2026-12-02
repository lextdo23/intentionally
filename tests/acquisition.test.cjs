// Install and acquisition counts (alex 2026-12-02, push/metrics.js and js/testers-acq.js): the service keeps only
// anonymous daily totals, counts a retried event once, drops anything not on its lists, stops flooding, folds tiny
// sources into "other", and only shows the totals behind the tester page password. Then the Acquisition tab's sums.
// Runs the real service in Node with made-up events. Run: node tests/acquisition.test.cjs
const path = require("path");
const { checker, loadWorker, fakeSql } = require("./helpers.cjs");

(async () => {
  const { check, done } = checker();
  const mod = await loadWorker(), worker = mod.default;
  const made = {};
  const ns = (Cls, env) => ({ idFromName: (n) => n, get: (n) => made[Cls.name + n] ||= new Cls({ storage: { sql: fakeSql() } }, env) });
  const env = { TESTER_KEY: "made-up-tester-key-123" }; env.METRICS = ns(mod.Metrics, env); env.TESTERS = ns(mod.Testers, env);
  const call = async (method, p, body, { ip = "203.0.113.1", auth } = {}) => {
    const headers = { Origin: "https://daydeck.day", "CF-Connecting-IP": ip, "Content-Type": "text/plain" };
    if (auth) headers.Authorization = "Bearer " + auth;
    const res = await worker.fetch(new Request("https://service.example" + p, { method, headers, body: body == null ? undefined : typeof body === "string" ? body : JSON.stringify(body) }), env);
    return { status: res.status, ...(await res.json()) };
  };
  const day = new Date().toISOString().slice(0, 10);
  let n = 0; const id = () => (++n).toString(16).padStart(16, "0");
  const ev = (e, x = {}) => ({ id: id(), e, d: day, p: "ios", m: "app", s: "instagram", c: "bio", ...x });
  const read = async () => (await call("GET", "/m/acq", null, { auth: env.TESTER_KEY })).rows;
  const total = (rows, e, f = () => true) => rows.filter((r) => r.event === e && f(r)).reduce((a, r) => a + r.n, 0);

  // Counting
  const first = ev("pwa_first_launch");
  let r = await call("POST", "/m/hit", { events: [first, ev("pwa_first_launch"), ev("website_visit", { m: "browser" })] });
  check(r.status === 200 && r.n === 3, "three good events are counted");
  r = await call("POST", "/m/hit", { events: [first] });
  check(r.status === 200 && r.n === 0, "the same event sent again (a retry after a lost reply) isn't counted twice");
  let rows = await read();
  check(total(rows, "pwa_first_launch") === 2 && total(rows, "website_visit") === 1, "the totals add up");
  check(rows.every((x) => !("id" in x) && !("who" in x)), "the totals carry no one-off numbers or internet addresses");
  const store = made["Metricsall"];
  check(store.sql.exec("SELECT COUNT(*) AS c FROM acq_daily").one().c > 0 && store.sql.exec("SELECT * FROM acq_daily").toArray().every((x) => Object.keys(x).join() === "day,event,platform,mode,source,campaign,n"), "the daily table holds only the day, event, platform, mode, source, campaign and a count");

  // Checking what comes in
  r = await call("POST", "/m/hit", { events: [ev("made_up_event"), ev("website_visit", { id: "nope" }), ev("website_visit", { d: "2020-01-01" }), ev("website_visit", { d: "2999-01-01" })] });
  check(r.n === 0, "unknown events, bad numbers, and days too old or in the future are dropped");
  r = await call("POST", "/m/hit", { events: [ev("website_visit", { p: "fridge", m: "car", s: "<script>alert(1)</script>", c: "x".repeat(80) })] });
  rows = await read();
  const odd = rows.find((x) => x.platform === "other" && x.event === "website_visit");
  check(!!odd && odd.mode === "browser", "an unknown platform becomes \"other\" and an unknown mode becomes browser");
  check(!rows.some((x) => /[<>]/.test(x.source + x.campaign) || x.campaign.length > 40), "odd sources and campaigns never reach the totals as given");
  check((await call("POST", "/m/hit", "not json")).status === 400, "something that isn't JSON is refused");
  check((await call("POST", "/m/hit", "x".repeat(5000))).status === 413, "anything over 4 KB is refused");
  r = await call("POST", "/m/hit", { events: Array.from({ length: 30 }, () => ev("website_visit", { s: "big", c: "" })) });
  check(r.n === 20, "at most 20 events from one send");

  // Flooding
  let last;
  for (let i = 0; i < 12; i++) last = await call("POST", "/m/hit", { events: Array.from({ length: 20 }, () => ev("website_visit", { s: "flood", c: "" })) }, { ip: "198.51.100.9" });
  check(last.status === 429, "one internet address can't add more than 200 an hour");
  check(total(await read(), "website_visit", (x) => x.source === "flood") === 200, "and exactly 200 were kept");
  check((await call("POST", "/m/hit", { events: [ev("website_visit")] }, { ip: "198.51.100.10" })).status === 200, "another address isn't held back");
  check(store.sql.exec("SELECT who FROM acq_rate").toArray().every((x) => /^[0-9a-f]{64}$/.test(x.who) && !x.who.includes("198.51")), "internet addresses are only kept scrambled");

  // Tiny groups fold into "other"
  await call("POST", "/m/hit", { events: [ev("website_visit", { s: "rare", c: "one" })] });
  rows = await read();
  check(!rows.some((x) => x.source === "rare") && rows.some((x) => x.source === "other"), "a source used fewer than 3 times shows as \"other\"");
  check(rows.some((x) => x.source === "instagram" && x.campaign === "bio"), "a source used 3 times or more shows by name");

  // The password
  check((await call("GET", "/m/acq", null, { ip: "192.0.2.50" })).status === 403, "the totals need the tester page password");
  check((await call("GET", "/m/acq", null, { ip: "192.0.2.50", auth: "wrong-password-12" })).status === 403, "a wrong password doesn't read them");
  check((await call("GET", "/m/hit")).status === 404, "nothing else answers under /m/");

  // Old one-off numbers go after 7 days
  store.tidied = 0; store.hit("x", [], Date.now() + 8 * 864e5);
  check(store.sql.exec("SELECT COUNT(*) AS c FROM acq_seen").one().c === 0, "one-off numbers are deleted after 7 days");

  // ---- The Acquisition tab's sums ----
  const { acqHtml, periodOf, periods } = await import(path.join(__dirname, "..", "js", "testers-acq.js"));
  check(periodOf("2026-12-02", "week") === "2026-11-30" && periodOf("2026-11-30", "week") === "2026-11-30", "a week starts on Monday");
  check(periodOf("2026-12-02", "month") === "2026-12", "a month is its month");
  const t = new Date(2026, 11, 2, 12);
  check(periods("day", 14, t).length === 14 && periods("day", 14, t)[13] === "2026-12-02", "14 days up to today");
  check(periods("month", 12, t)[0] === "2026-01", "12 months back");
  const R = (day, event, platform, mode, source, n) => ({ day, event, platform, mode, source, campaign: "", n });
  const data = [R("2026-12-01", "website_visit", "ios", "browser", "instagram", 10), R("2026-12-01", "install_instructions_viewed", "ios", "browser", "instagram", 8),
    R("2026-12-01", "pwa_first_launch", "ios", "app", "instagram", 4), R("2026-12-01", "pwa_installed", "android", "browser", "direct", 2),
    R("2026-12-02", "onboarding_started", "ios", "app", "instagram", 4), R("2026-12-02", "onboarding_completed", "ios", "app", "instagram", 3),
    R("2026-12-02", "first_checkin_completed", "ios", "app", "instagram", 2), R("2025-01-01", "website_visit", "ios", "browser", "old", 99)];
  const html = acqHtml(data, { period: "week", platform: "all" }, t);
  check(/Installed \(first opened from the Home Screen\).*?<span class="n">4 <small>50%<\/small>/s.test(html), "the funnel shows 4 installs, half of those who saw how");
  check(/<b>2<\/b>new activated/.test(html) && /<b>75%<\/b>finish setup/.test(html), "2 new activated users and 75% finishing setup");
  check(!html.includes(">old<") && !html.includes("99"), "counts outside the chosen stretch are left out");
  check(/Android<\/span><span class="t"><i style="width:100%"><\/i><\/span><span class="n">2/.test(html), "confirmed installs are shown for Android");
  const ios = acqHtml(data, { period: "week", platform: "android" }, t);
  check(/Browser sessions<\/span><span class="t"><i style="width:0%"><\/i><\/span><span class="n">0/.test(ios), "picking Android leaves out iPhone counts");
  check(acqHtml([], {}, t).includes("Nothing yet"), "an empty start says counts haven't begun");
  check(!acqHtml([R("2026-12-02", "website_visit", "ios", "browser", "<img src=x>", 5)], {}, t).includes("<img src=x>"), "sources are shown as text, never as page code");
  done();
})();
