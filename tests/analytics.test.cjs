// The tester page's Analytics tab (alex 2026-12-02, thread "Build a tester analytics dashboard"): the service takes the
// new anonymous daily-use counts, hands sign-ups per day (counts only, never who, without alex's test and dev accounts)
// behind the tester page password, and the tab's sums, axes and comparisons add up. Run: node tests/analytics.test.cjs
const path = require("path");
const { checker, loadWorker, fakeSql } = require("./helpers.cjs");

(async () => {
  const { check, done } = checker();
  const mod = await loadWorker(), worker = mod.default, made = {};
  const scrambled = async (e) => { const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("daydeck:" + e)); return Buffer.from(d).toString("base64url"); };
  const env = { TESTER_KEY: "made-up-tester-key-123", TEST_ACCOUNTS: await scrambled("tester@example.com") };
  const ns = (Cls) => ({ idFromName: (n) => n, get: (n) => made[Cls.name + n] ||= new Cls({ storage: { sql: fakeSql(), deleteAll: async () => {} } }, env) });
  env.METRICS = ns(mod.Metrics); env.TESTERS = ns(mod.Testers); env.ACCOUNTS = ns(mod.Accounts);
  const call = async (method, p, body, { auth } = {}) => {
    const headers = { Origin: "https://daydeck.day", "CF-Connecting-IP": "203.0.113.7", "Content-Type": "text/plain" };
    if (auth) headers.Authorization = "Bearer " + auth;
    const res = await worker.fetch(new Request("https://service.example" + p, { method, headers, body: body == null ? undefined : JSON.stringify(body) }), env);
    return { status: res.status, ...(await res.json()) };
  };
  const day = new Date().toISOString().slice(0, 10);
  let n = 0; const id = () => (++n).toString(16).padStart(16, "0");
  const ev = (e) => ({ id: id(), e, d: day, p: "ios", m: "app", s: "direct", c: "" });

  // The new counts
  const NEW = ["active_day", "morning_checkin", "evening_checkin", "card_done", "photo_added", "moment_shared"];
  const r = await call("POST", "/m/hit", { events: NEW.map(ev) });
  check(r.status === 200 && r.n === NEW.length, "the six daily-use counts are taken");
  const got = await call("GET", "/m/acq", null, { auth: env.TESTER_KEY });
  check(NEW.every((e) => got.rows.some((x) => x.event === e && x.n === 1)), "and come back as daily totals");

  // Sign-ups per day
  const book = env.ACCOUNTS.get("book"), now = Date.now();
  const add = (i, name, email, at) => book.sql.exec("INSERT INTO users (id, handle, email, name, name_l, name_at, made) VALUES (?, ?, ?, ?, ?, ?, ?)", "u" + i, "h" + i, email, name, name, 0, at);
  add(1, "mia", "mia@example.com", now); add(2, "josh", "josh@example.com", now); add(3, "sam", "sam@example.com", now - 3 * 864e5);
  add(4, "alexphone", "tester@example.com", now); add(5, "test", "dev@example.com", now); add(6, "old", "old@example.com", now - 500 * 864e5);
  const su = (await call("GET", "/m/acq", null, { auth: env.TESTER_KEY })).signups;
  const syd = (t) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t));
  check(su && su[syd(now)] === 2 && su[syd(now - 3 * 864e5)] === 1, "sign-ups are counted per Sydney day");
  check(Object.values(su).reduce((a, b) => a + b, 0) === 3, "alex's test and dev accounts and accounts older than 400 days are left out");
  check(!JSON.stringify(su).match(/mia|josh|example|u1/), "sign-ups carry no names, emails or ids, only counts");
  check((await call("GET", "/m/acq")).status === 403, "they need the tester page password");

  // ---- The tab ----
  const A = await import(path.join(__dirname, "..", "js", "testers-analytics.js"));
  const t = new Date(2026, 11, 2, 12);
  const keys = A.daysBack(14, t), prev = A.daysBack(14, t, 14);
  check(keys.length === 14 && keys[13] === "2026-12-02" && prev[13] === "2026-11-18", "14 days up to today, and the 14 before them");
  check(A.axis(28).top === 30 && A.axis(3).top === 3 && A.axis(3).step === 1 && A.axis(0).top === 1, "the side numbers end on a round whole number");
  check(A.change(12, 10).t === "↑ 20%" && A.change(8, 10).t === "↓ 20%" && A.change(3, 0).t === "New" && A.change(0, 0) === null, "the change from the stretch before");
  const R = (d, event, platform, n, source = "direct") => ({ day: d, event, platform, mode: "app", source, campaign: "", n });
  const rows = [];
  keys.forEach((d) => { rows.push(R(d, "active_day", "ios", 10), R(d, "active_day", "android", 2), R(d, "website_visit", "ios", 3, "instagram"), R(d, "card_done", "ios", 4)); });
  prev.forEach((d) => { rows.push(R(d, "active_day", "ios", 8), R(d, "website_visit", "ios", 2, "instagram")); });
  rows.push(R("2025-01-01", "website_visit", "ios", 999));
  const sig = { [keys[13]]: 2, [keys[0]]: 1, [prev[5]]: 1 };
  const html = A.analyticsHtml(rows, sig, { range: 14, platform: "all" }, t);
  check(/Website visits<\/span><div class="an-v"><b>42<\/b><span class="an-ch up">↑ 50%/.test(html), "website visits add up, with the change from before");
  check(/Active phones, usual day<\/span><div class="an-v"><b>12<\/b><span class="an-ch up">↑ 50%/.test(html), "the usual day of active phones (12 against 8)");
  check(/Sign-ups<\/span><div class="an-v"><b>3<\/b><span class="an-ch up">↑ 200%/.test(html), "sign-ups add up (3 against 1)");
  check(/Cards done<\/span><div class="an-v"><b>56<\/b><span class="an-ch up">New/.test(html), "cards done, new since before");
  check(!html.includes("999"), "counts outside the stretch are left out");
  const svgs = html.match(/<svg[\s\S]*?<\/svg>/g) || [];
  check(svgs.length >= 11 && svgs.every((s) => (s.match(/class="an-axis"/g) || []).length === 2), "every chart has both axes");
  check(svgs.every((s) => />0<\/text>/.test(s) && /2 Dec<\/text>/.test(s)), "every chart has numbers up the side and dates along the bottom");
  check(/iPhone<\/span><span class="an-track"><i style="width:83%"><\/i><\/span><b>83%/.test(html), "phones in use: 10 of 12 a day are iPhones");
  const and = A.analyticsHtml(rows, sig, { range: 14, platform: "android" }, t);
  check(/Website visits<\/span><div class="an-v"><b>0<\/b>/.test(and) && /Active phones, usual day<\/span><div class="an-v"><b>2<\/b>/.test(and), "picking Android leaves out iPhone counts");
  // Counting that began today (alex 2026-12-02, "these numbers can't be right"): the days before are blank, never 0,
  // nothing is compared with a stretch that wasn't counted, and the steps from a visit all cover the same days.
  const fresh = [R(keys[13], "website_visit", "ios", 4), R(keys[13], "pwa_first_launch", "ios", 1)];
  const early = A.analyticsHtml(fresh, { [keys[2]]: 3, [keys[13]]: 1, [prev[4]]: 2 }, { range: 14 }, t);
  check(/Website visits<\/span><div class="an-v"><b>4<\/b><\/div>/.test(early) && /Counting began 2 Dec/.test(early), "visits counted only since today: no change chip, and it says when counting began");
  check(/Active phones, usual day<\/span><div class="an-v"><b>–<\/b>/.test(early) && /Counting starts as phones update/.test(early) && !/class="an-cur big"/.test(early), "active phones not counted yet: a dash and a line saying so, never a flat 0");
  check(/Made an account<\/span><span class="an-track"><i style="width:25%"><\/i><\/span><b>25% <small>1<\/small>/.test(early), "the steps count sign-ups only on days visits were counted");
  check(/Sign-ups<\/span><div class="an-v"><b>4<\/b><span class="an-ch up">↑ 100%/.test(early), "sign-ups keep their whole history");
  check(A.analyticsHtml([], null, {}, t).includes("Nothing yet"), "an empty start says counts haven't begun");
  check(!A.analyticsHtml([R(keys[13], "website_visit", "ios", 5, "<img src=x>")], {}, {}, t).includes("<img src=x>"), "sources show as text, never page code");
  done();
})();
