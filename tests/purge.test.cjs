// The one-off clean-up of alex's dev accounts @test and @test2 (PURGE in push/accounts.js, alex 2026-12-04): only those
// names made before the cutoff go, with their backups, and @test can be made again. Made-up data only.
const { checker, loadWorker, fakeSql } = require("./helpers.cjs");

(async () => {
  const { check, done } = checker();
  const mod = await loadWorker(), worker = mod.default;
  const made = {};
  const ns = (Cls, env) => ({ idFromName: (n) => n, get: (n) => made[Cls.name + n] ||= (() => { const sql = fakeSql(); return new Cls({ storage: { sql, deleteAll: async () => { sql.exec("DELETE FROM b"); } } }, env); })() });
  const env = {}; env.ACCOUNTS = ns(mod.Accounts, env); env.VAULTS = ns(mod.Vault, env);
  const book = env.ACCOUNTS.get("book"), old = Date.parse("2026-12-03T10:00:00Z");
  const add = (id, name, email, t) => book.sql.exec("INSERT INTO users (id, handle, email, name, name_l, name_at, made) VALUES (?, ?, ?, ?, ?, ?, ?)", id, "h" + id, email, name, name, t, t);
  add("u1", "test2", "t2@example.com", old);
  add("u2", "mia.k", "mia@example.com", old);
  add("u3", "test22", "t22@example.com", old);
  book.sql.exec("INSERT INTO held (name_l, until) VALUES ('test', ?)", Date.parse("2026-12-04T00:56:00Z") + 30 * 864e5);
  env.VAULTS.get("u1").write(JSON.stringify({ items: { "d:2026-12-01": { at: 1, v: { mood: 4 } } } }), 0);
  env.VAULTS.get("u2").write(JSON.stringify({ items: { "d:2026-12-01": { at: 1, v: { mood: 2 } } } }), 0);
  const tokMia = await book.newSession("u2");

  const call = (path, tok) => worker.fetch(new Request("https://service.example" + path, { headers: { Origin: "https://daydeck.day", ...(tok ? { Authorization: "Bearer " + tok } : {}) } }), env).then((r) => r.json());
  const me = await call("/a/me", tokMia);
  check(me.ok && me.user.username === "mia.k", "everyone else is untouched and still signed in");
  const names = book.sql.exec("SELECT name_l FROM users").toArray().map((r) => r.name_l).sort();
  check(JSON.stringify(names) === '["mia.k","test22"]', "only @test2 is deleted (not @mia.k, not @test22)");
  check(env.VAULTS.get("u1").read().data === null && env.VAULTS.get("u2").read().data, "@test2's backup is wiped; nobody else's");
  const free = await call("/a/name?u=test"), free2 = await call("/a/name?u=test2");
  check(free.ok && free2.ok, "@test and @test2 can be taken again");

  // The new @test, made after the cutoff, is never deleted however often the clean-up runs.
  add("u4", "test", "t@example.com", Date.parse("2026-12-04T03:00:00Z"));
  await book.purgeOld(["test", "test2"], Date.parse("2026-12-04T01:29:00Z"));
  check(!!book.sql.exec("SELECT 1 AS x FROM users WHERE id = 'u4'").toArray()[0], "a @test made after the cutoff stays");
  done();
})();
