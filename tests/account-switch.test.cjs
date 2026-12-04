// One phone, two accounts (js/slots.js, alex 2026-12-04): signing out and into a different account must never show
// or back up the first account's days, photos or picture, and signing back in brings them back. A pretend phone
// talks to the real backup service (push/accounts.js) run in Node; Face ID is pretend. Made-up data only.
const { chromium } = require("playwright");
const { serve, checker, loadWorker, fakeSql } = require("./helpers.cjs");

const day = (n) => { const d = new Date(Date.now() - n * 864e5 - 4 * 3600e3); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

(async () => {
  const server = await serve(), { check, done } = checker();
  const mod = await loadWorker(), worker = mod.default;
  const made = {};
  const ns = (Cls, env) => ({ idFromName: (n) => n, get: (n) => made[Cls.name + n] ||= (() => { const sql = fakeSql(); return new Cls({ storage: { sql, deleteAll: async () => { sql.exec("DELETE FROM b"); } } }, env); })() });
  const env = {}; env.ACCOUNTS = ns(mod.Accounts, env); env.VAULTS = ns(mod.Vault, env);
  const book = env.ACCOUNTS.get("book"), t0 = Date.now();
  book.sql.exec("INSERT INTO users (id, handle, email, name, name_l, name_at, made) VALUES ('u1', 'h1', 'mia@example.com', 'mia.k', 'mia.k', ?, ?)", t0, t0);
  book.sql.exec("INSERT INTO users (id, handle, email, name, name_l, name_at, made) VALUES ('u2', 'h2', 'test@example.com', 'test', 'test', ?, ?)", t0, t0);
  const tokA = await book.newSession("u1");
  const vaultOf = (id) => { const v = made["Vault" + id]; return v ? v.read() : { data: null }; };
  const who = { next: "u2" };   // whose session the pretend Face ID sign-in hands back

  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 430, height: 932 } });
  await ctx.addInitScript(() => {
    const buf = (s) => new TextEncoder().encode(s).buffer;
    window.PublicKeyCredential = window.PublicKeyCredential || function () {};
    navigator.credentials.get = async () => ({ id: "k1", rawId: buf("k1"), type: "public-key", response: { clientDataJSON: buf("{}"), authenticatorData: buf("ad"), signature: buf("sig"), userHandle: null } });
  });
  await ctx.route("https://intentionally-push.lextdo.workers.dev/**", async (route) => {
    const req = route.request(), u = new URL(req.url());
    const send = (o) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o), headers: { "access-control-allow-origin": "*" } });
    if (!u.pathname.startsWith("/a/")) return send({ ok: true });
    if (u.pathname === "/a/signin/options") return send({ ok: true, options: { challenge: "Y2hhbGxlbmdl", rpId: "daydeck.day" } });
    if (u.pathname === "/a/signin") {
      const id = who.next, tok = await book.newSession(id);
      return send({ ok: true, session: tok, user: id === "u1" ? { username: "mia.k", email: "mia@example.com" } : { username: "test", email: "test@example.com", test: true, dev: true } });
    }
    const headers = { Origin: "https://daydeck.day" };
    if (req.headers().authorization) headers.Authorization = req.headers().authorization;
    if (req.postData()) headers["Content-Type"] = "application/json";
    const res = await worker.fetch(new Request("https://service.example" + u.pathname + u.search, { method: req.method(), headers, body: req.postData() || undefined }), env);
    route.fulfill({ status: res.status, contentType: "application/json", body: await res.text(), headers: { "access-control-allow-origin": "*" } });
  });
  const p = await ctx.newPage(); const errors = []; p.on("pageerror", (e) => errors.push(e.message));
  const S = () => p.evaluate(() => JSON.parse(localStorage.getItem("daydeck")) || {});
  const acct = () => p.evaluate(() => JSON.parse(localStorage.getItem("daydeck-account")) || {});
  const photo = (k) => p.evaluate(async (k) => { const b = await (await import("./js/photos.js")).fullBlob(k); return b ? await b.text() : null; }, k);
  const settle = async () => { await p.waitForLoadState("load"); await p.waitForTimeout(2600); };

  // ---- Mia, signed in before accounts had owners on the phone: days, a photo, a picture, tester mode ----
  await p.goto(server.url);
  const daysA = { [day(2)]: { mood: 4, feel: ["calm"], note: "mia's words", ph: { w: 1 } }, [day(1)]: { mood: 5 } };
  await p.evaluate(([tok, days, k]) => new Promise((res) => {
    localStorage.setItem("daydeck", JSON.stringify({ v: 1, started: Object.keys(days)[0], days, pillars: ["Move", "Rest", "Friends"], seen: { note: "sleep", testInvite: 1, notifCard: 1 }, notify: { morning: "08:00" }, tester: { on: false, code: "T-ABCD", queue: [] }, test: { offset: 0 } }));
    localStorage.setItem("daydeck-account", JSON.stringify({ token: tok, user: { username: "mia.k", email: "mia@example.com" }, pic: { kind: "little", id: "frog" } }));
    localStorage.setItem("daydeck-friends", JSON.stringify({ seen: 123, ack: 2 }));
    const r = indexedDB.open("daydeck-photos", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("p");
    r.onsuccess = () => { const t = r.result.transaction("p", "readwrite"); t.objectStore("p").put({ full: new Blob(["mia's photo"]) }, k); t.oncomplete = () => { r.result.close(); res(); }; };
  }), [tokA, daysA, day(2)]);
  await p.reload(); await settle();
  check(await p.evaluate(() => localStorage.getItem("daydeck-owner")) === "mia@example.com", "a phone already signed in belongs to that account");
  check(await photo(day(2)) === "mia's photo", "Mia's photo is there while she's signed in");
  check(vaultOf("u1").data && vaultOf("u1").data.items["d:" + day(1)], "Mia's days are backed up to her account");

  // ---- Mia signs out: the phone is empty, nothing of hers shows ----
  await p.evaluate(async () => { const a = await import("./js/account.js"); a.signOut(); });
  await settle();
  let s = await S(), a = await acct();
  check(!a.token && !a.user && !a.pic, "signed out: no sign-in, username or picture left in view");
  check(!s.days || !Object.keys(s.days).length, "signed out: none of Mia's days show");
  check(!s.pillars, "signed out: her pillars don't show either");
  check(await photo(day(2)) === null, "signed out: her photo doesn't show");
  check(!(JSON.parse(await p.evaluate(() => localStorage.getItem("daydeck-friends")) || "{}")).seen, "signed out: her Friends notes are set aside too");
  check(s.tester && s.tester.code === "T-ABCD" && s.notify && s.notify.morning === "08:00", "tester mode and notification settings stay with the phone");
  check(await p.evaluate(() => !!localStorage.getItem("daydeck-saved:mia@example.com")), "Mia's things are kept aside on the phone, not deleted");

  // ---- The test account signs in: empty, and Mia's days never reach its backup ----
  who.next = "u2";
  await p.evaluate(async () => { const a = await import("./js/account.js"); await a.signIn(); });
  await settle();
  s = await S(); a = await acct();
  check(a.user && a.user.username === "test" && !a.pic, "the test account signs in, without Mia's picture");
  check(!s.days || !Object.keys(s.days).length, "the test account sees none of Mia's days");
  check(await photo(day(2)) === null, "or her photo");
  await p.evaluate(async ([k]) => { const store = await import("./js/store.js"); Object.assign(store.day(k), { mood: 1 }); store.save();
    // Whatever an empty phone shows first (setup, a sheet) holds backup back; clear it out of the way for this check.
    document.querySelectorAll(".sheet-host").forEach((e) => e.remove()); document.body.classList.remove("in-flow", "in-ask", "in-acct");
    return (await import("./js/sync.js")).now(); }, [day(0)]);
  const vt = vaultOf("u2").data;
  check(vt && vt.items["d:" + day(0)] && !vt.items["d:" + day(2)] && !vt.items["d:" + day(1)] && !vt.items["k:pillars"], "the test account's backup holds only its own day, nothing of Mia's");

  // ---- Test signs out, Mia signs back in: everything of hers is back, nothing of test's ----
  await p.evaluate(async () => { const a = await import("./js/account.js"); a.signOut(); });
  await settle();
  who.next = "u1";
  await p.evaluate(async () => { const a = await import("./js/account.js"); await a.signIn(); });
  await settle();
  s = await S(); a = await acct();
  check(a.user && a.user.username === "mia.k" && a.pic && a.pic.id === "frog", "Mia signs back in and her picture is back");
  check(s.days && s.days[day(2)] && s.days[day(2)].note === "mia's words" && s.days[day(1)].mood === 5 && !s.days[day(0)], "her days are back, and none of the test account's");
  check(JSON.stringify(s.pillars) === '["Move","Rest","Friends"]', "her pillars are back");
  check(await photo(day(2)) === "mia's photo", "her photo is back, never copied anywhere");
  check(s.tester && s.tester.code === "T-ABCD", "tester mode stayed with the phone through all of it");
  const va = vaultOf("u1").data;
  check(va && !va.items["d:" + day(0)], "Mia's backup never got the test account's day");

  // ---- Mia deletes her account: it's gone from the phone too, back to the start ----
  await p.evaluate(async () => { const a = await import("./js/account.js"); a.deleteAccount(); });
  await settle();
  s = await S(); a = await acct();
  check(!a.token && !a.user && !a.pic, "after deleting the account: no sign-in and no picture left");
  check(!s.days || !Object.keys(s.days).length, "after deleting the account: none of her days are left on the phone");
  check(await photo(day(2)) === null, "after deleting the account: her photo is gone");
  check(/Welcome to Daydeck/.test(await p.textContent("body")), "the app is back at the start of setup (Welcome to Daydeck)");
  check(s.tester && s.tester.code === "T-ABCD", "tester mode stays with the phone");
  check(await p.evaluate(() => !!localStorage.getItem("daydeck-saved:test@example.com")), "the test account set aside on the phone is untouched");

  // ---- A sign-in that ended on its own (an account deleted elsewhere): its picture never shows in sign-up or carries on ----
  await p.evaluate(([k]) => {
    localStorage.setItem("daydeck-owner", "gone@example.com");
    localStorage.setItem("daydeck-account", JSON.stringify({ pic: { kind: "little", id: "cat" } }));
    localStorage.setItem("daydeck", JSON.stringify({ v: 1, started: k, days: { [k]: { mood: 3, note: "gone's words" } }, seen: { setup: 1, note: "sleep", testInvite: 1, notifCard: 1 } }));
  }, [day(4)]);
  await p.reload(); await settle();
  await p.evaluate(async () => { (await import("./js/account.js")).openSignup(() => {}); });
  a = await acct();
  check(!a.pic, "the sign-up doesn't offer the old account's picture");
  who.next = "u2";
  await p.evaluate(async () => { const a = await import("./js/account.js"); await a.signIn(); });
  await settle();
  s = await S(); a = await acct();
  check(a.user && a.user.username === "test" && (!a.pic || a.pic.id !== "cat"), "signing in to another account doesn't take the old picture");
  check(!s.days || !s.days[day(4)], "or the old account's days");
  const gone = await p.evaluate(() => JSON.parse(localStorage.getItem("daydeck-saved:gone@example.com")));
  check(gone && gone.pic && gone.pic.id === "cat" && /gone's words/.test(gone.keys.daydeck), "both are set aside for that account instead");

  // ---- Delete everything clears every account kept on the phone ----
  await p.evaluate(async () => { await (await import("./js/photos.js")).wipe(); });
  check(await p.evaluate(() => !Object.keys(localStorage).some((k) => k.startsWith("daydeck-saved:")) && !localStorage.getItem("daydeck-owner")), "Delete everything removes the accounts set aside too");

  check(!errors.length, "no errors" + (errors.length ? ": " + errors.join(" | ") : ""));
  await b.close(); server.close(); done();
})();
