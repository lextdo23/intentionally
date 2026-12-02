// ---------------- Install and acquisition counts (alex 2026-12-02, thread "Track installs and acquisition in analytics") ----------------
// Anonymous daily totals for everyone, never per person (alex chose this over testers only, or an ID per phone): each
// phone sends "+1 first launch, iPhone, from instagram" with no ID of any kind, and this keeps only the count per day.
// Each event carries a random one-off number so a retry is never counted twice; those numbers are kept 7 days, apart
// from the totals. Internet addresses are only used to stop flooding: scrambled with a secret and the day, kept an
// hour. Read on the tester page (Acquisition tab), behind the same password and lockout. Its own store, so wiping or
// removing testers never touches it. Plan: https://claude.ai/artifact/H4ZEstRp9qJgUv2s377mZH
import { DurableObject } from "cloudflare:workers";

export const EVENTS = ["website_visit", "install_instructions_viewed", "install_button_clicked", "pwa_installed", "pwa_first_launch",
  "pwa_launch", "onboarding_started", "onboarding_completed", "onboarding_returning", "first_checkin_completed",
  // Daily use (alex 2026-12-02, thread "Build a tester analytics dashboard"): each at most once a day per phone, except
  // moment_shared. Still anonymous totals.
  "active_day", "morning_checkin", "evening_checkin", "card_done", "photo_added", "moment_shared"];
const PLATFORMS = ["ios", "android", "desktop", "other"], MODES = ["browser", "app"];
const WORD = /^[a-z0-9_-]{1,40}$/, ID = /^[0-9a-f]{16}$/, DAYK = /^\d{4}-\d\d-\d\d$/;
const DAY = 86400000, HOUR = 3600000;
export const LIMITS = { batch: 20, bytes: 4000, perHour: 200, keepIds: 7 * DAY, back: 8, small: 3 };
const ymd = (t) => new Date(t).toISOString().slice(0, 10);

// Checks one event from a phone; anything not from the fixed lists is dropped or becomes "other".
export function clean(e, at = Date.now()) {
  if (!e || typeof e !== "object" || !ID.test(e.id) || !EVENTS.includes(e.e) || !DAYK.test(e.d)) return null;
  // The phone's own calendar day: up to 8 days back (offline), or a day ahead (Australia is ahead of UTC).
  if (e.d < ymd(at - LIMITS.back * DAY) || e.d > ymd(at + DAY)) return null;
  const word = (x, none) => (typeof x === "string" && WORD.test(x) ? x : x ? "other" : none);
  return { id: e.id, e: e.e, d: e.d, p: PLATFORMS.includes(e.p) ? e.p : "other", m: MODES.includes(e.m) ? e.m : "browser",
    s: word(e.s, "direct"), c: word(e.c, "") };
}

export async function metrics(req, env, path, { reply, gate, sha }) {
  const store = env.METRICS.get(env.METRICS.idFromName("all"));
  if (req.method === "GET" && path === "/m/acq") {
    const no = await gate(req, env); if (no) return no;
    // Sign-ups per day for the Analytics tab: counts of accounts made, from the accounts service (never who).
    let signups = null;
    try { if (env.ACCOUNTS) signups = await env.ACCOUNTS.get(env.ACCOUNTS.idFromName("book")).signups(); } catch { signups = null; }
    return reply({ ...(await store.acq()), signups });
  }
  if (req.method !== "POST" || path !== "/m/hit") return reply({ error: "not found" }, 404);
  const text = await req.text();
  if (text.length > LIMITS.bytes) return reply({ error: "too big" }, 413);
  let b; try { b = JSON.parse(text); } catch { return reply({ error: "bad request" }, 400); }
  if (!b || !Array.isArray(b.events)) return reply({ error: "bad request" }, 400);
  const events = b.events.slice(0, LIMITS.batch).map((e) => clean(e)).filter(Boolean);
  const who = await sha("acq:" + (req.headers.get("CF-Connecting-IP") || "unknown") + ":" + ymd(Date.now()) + ":" + (env.TESTER_KEY || ""));
  const r = await store.hit(who, events);
  return reply(r, r.error ? 429 : 200);
}

export class Metrics extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS acq_daily (day TEXT, event TEXT, platform TEXT, mode TEXT, source TEXT, campaign TEXT, n INTEGER,
        PRIMARY KEY (day, event, platform, mode, source, campaign));
      CREATE TABLE IF NOT EXISTS acq_seen (id TEXT PRIMARY KEY, t INTEGER);
      CREATE INDEX IF NOT EXISTS acq_seen_t ON acq_seen (t);
      CREATE TABLE IF NOT EXISTS acq_rate (who TEXT, hour INTEGER, n INTEGER, PRIMARY KEY (who, hour));`);
    this.tidied = 0;
  }
  tidy(at) {
    if (at - this.tidied < 10 * 60e3) return;
    this.tidied = at;
    this.sql.exec("DELETE FROM acq_seen WHERE t < ?", at - LIMITS.keepIds);
    this.sql.exec("DELETE FROM acq_rate WHERE hour < ?", Math.floor(at / HOUR));
  }
  hit(who, events, at = Date.now()) {
    this.tidy(at);
    const hour = Math.floor(at / HOUR);
    const used = (this.sql.exec("SELECT n FROM acq_rate WHERE who = ? AND hour = ?", who, hour).toArray()[0] || {}).n || 0;
    if (used >= LIMITS.perHour) return { error: "slow down" };
    const take = events.slice(0, LIMITS.perHour - used);
    let counted = 0;
    for (const e of take) {
      if (this.sql.exec("SELECT id FROM acq_seen WHERE id = ?", e.id).toArray().length) continue;   // a retry: already counted
      this.sql.exec("INSERT INTO acq_seen VALUES (?, ?)", e.id, at);
      this.sql.exec(`INSERT INTO acq_daily VALUES (?, ?, ?, ?, ?, ?, 1)
        ON CONFLICT (day, event, platform, mode, source, campaign) DO UPDATE SET n = n + 1`, e.d, e.e, e.p, e.m, e.s, e.c);
      counted++;
    }
    this.sql.exec(`INSERT INTO acq_rate VALUES (?, ?, ?) ON CONFLICT (who, hour) DO UPDATE SET n = n + ?`, who, hour, take.length, take.length);
    // Always "ok" for what was taken, so a phone drops what it sent: duplicates and dropped junk never come back.
    return { ok: true, n: counted };
  }
  // Every daily total from the last 400 days. A source or campaign with fewer than 3 counts in all is folded into
  // "other", so a link only one or two people used can't hint at who they are.
  acq(at = Date.now()) {
    const rows = this.sql.exec("SELECT day, event, platform, mode, source, campaign, n FROM acq_daily WHERE day >= ? ORDER BY day", ymd(at - 400 * DAY)).toArray();
    const tot = {}; for (const r of rows) tot[r.source + "|" + r.campaign] = (tot[r.source + "|" + r.campaign] || 0) + r.n;
    const out = {};
    for (const r of rows) {
      const small = tot[r.source + "|" + r.campaign] < LIMITS.small && r.source !== "direct";
      const k = [r.day, r.event, r.platform, r.mode, small ? "other" : r.source, small ? "" : r.campaign].join("|");
      out[k] = (out[k] || 0) + r.n;
    }
    return { at, rows: Object.entries(out).map(([k, n]) => { const [day, event, platform, mode, source, campaign] = k.split("|"); return { day, event, platform, mode, source, campaign, n }; }) };
  }
}
