// Install and acquisition counts (alex 2026-12-02, thread "Track installs and acquisition in analytics"; plan
// https://claude.ai/artifact/H4ZEstRp9qJgUv2s377mZH). For everyone, but anonymous: each event goes to the service as
// "+1 <event>, <phone kind>, browser or app, <where they came from>, <day>" with no ID of any kind, and the service
// keeps only daily totals (push/metrics.js). Nothing ties a browser visit to a Home Screen launch, or either to a person.
// This is separate from tester mode (js/tester.js), which stays opt-in and is the only per-person record.
//
// Events: website_visit (a browser session), install_instructions_viewed, install_button_clicked, pwa_installed (the
// browser's appinstalled: Android and computers, never iPhone), pwa_first_launch (first standalone open on this app
// storage: the main install number), pwa_launch (every later fresh standalone open), onboarding_started,
// onboarding_completed, onboarding_returning ("I already have an account"), first_checkin_completed.
// Daily use (alex 2026-12-02, thread "Build a tester analytics dashboard": everyone, anonymous counts): active_day
// (opened Daydeck today, browser or app), morning_checkin, evening_checkin, card_done and photo_added, each at most
// once a calendar day per phone, so a day's total is how many phones did it; moment_shared every time a moment goes to
// friends (never an edit). Still no ID: the service can't tell whether two counts came from the same phone.
//
// Kept on the phone under its own key (daydeck-acq), apart from the days, so it's never backed up or in Save a copy.
// Real time on purpose (not now() from js/clock.js): these are calendar days the service checks, not app days.
import { SERVICE } from "./tester.js";
import * as sandbox from "./sandbox.js";

const KEY = "daydeck-acq", SESSION = "daydeck-acq-s";
const MAX_Q = 50, KEEP_DAYS = 7, IDLE = 30 * 60e3, SRC_DAYS = 30;
const DAY = 86400000;

let st = null;
function load() {
  if (st) return st;
  try { st = JSON.parse(localStorage.getItem(KEY)) || null; } catch { st = null; }
  if (!st || typeof st !== "object") st = { q: [], fresh: 1 };
  if (!Array.isArray(st.q)) st.q = [];
  return st;
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* storage blocked: counts are best effort */ } }

// alex's test and dev accounts, the dev rehearsal, Global Privacy Control and local copies of the app never send.
const testAccount = () => { try { const a = JSON.parse(localStorage.getItem("daydeck-account")); return !!(a && a.user && (a.user.test || a.user.dev)); } catch { return false; } };
const local = () => /^(localhost|127\.|\[::1\])/.test(location.hostname) && !localStorage.getItem("daydeck-acq-test");
export const off = () => { try { return sandbox.on() || testAccount() || navigator.globalPrivacyControl === true || local(); } catch { return true; } };

// The manifest says "display": "standalone"; an iPhone Home Screen copy also says navigator.standalone.
export const standalone = () => { try { return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; } catch { return false; } };
export function platform() {
  const ua = navigator.userAgent || "";
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/.test(ua)) return "android";
  if (/Windows|Macintosh|Linux|CrOS/.test(ua)) return "desktop";
  return "other";
}
const pad = (n) => String(n).padStart(2, "0");
const today = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");

// Where someone came from: UTM tags, else an invite link, else the site that sent them (grouped), else direct.
// Only short lowercase words travel; the service checks again. First touch wins for 30 days, but a tagged visit
// replaces a direct one.
const word = (x) => { const w = String(x || "").toLowerCase().trim().replace(/[^a-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40); return w || ""; };
const SITES = [[/(^|\.)instagram\.com$/, "instagram"], [/(^|\.)tiktok\.com$/, "tiktok"], [/(^|\.)(facebook\.com|fb\.com|messenger\.com)$/, "facebook"],
  [/(^|\.)(t\.co|twitter\.com|x\.com)$/, "x"], [/(^|\.)reddit\.com$/, "reddit"], [/(^|\.)google\./, "google"], [/(^|\.)bing\.com$/, "bing"],
  [/(^|\.)duckduckgo\.com$/, "duckduckgo"], [/(^|\.)youtube\.com$/, "youtube"], [/(^|\.)linkedin\.com$/, "linkedin"], [/(^|\.)threads\.(net|com)$/, "threads"]];
export function sourceOf(href, referrer) {
  let u; try { u = new URL(href); } catch { return { s: "direct", c: "" }; }
  const p = u.searchParams;
  if (p.get("utm_source")) return { s: word(p.get("utm_source")) || "other", c: word(p.get("utm_campaign")) };
  if (p.get("add")) return { s: "invite", c: "" };
  if (p.get("tester") != null) return { s: "tester_link", c: "" };
  let host = ""; try { host = referrer ? new URL(referrer).hostname.toLowerCase() : ""; } catch { host = ""; }
  if (!host || host === u.hostname || /(^|\.)daydeck\.day$/.test(host)) return { s: "direct", c: "" };
  const hit = SITES.find(([re]) => re.test(host));
  return { s: hit ? hit[1] : "other_site", c: "" };
}
function noteSource() {
  const s = load(), got = sourceOf(location.href, document.referrer), at = Date.now();
  const old = s.src && at - s.src.at < SRC_DAYS * DAY ? s.src : null;
  if (!old || (old.s === "direct" && got.s !== "direct")) s.src = { ...got, at };
}

// Records one event and sends what's waiting soon after. Duplicates on retry are dropped by the service (each has its
// own random one-off number); the queue keeps 50 at most and nothing older than 7 days.
export function track(e) {
  if (off()) return;
  const s = load(), src = s.src || { s: "direct", c: "" };
  s.q.push({ id: rid(), e, d: today(), p: platform(), m: standalone() ? "app" : "browser", s: src.s, c: src.c });
  trim(s); save();
  clearTimeout(soon); soon = setTimeout(flush, 1500);
}
function trim(s) {
  const oldest = today(Date.now() - KEEP_DAYS * DAY);
  s.q = s.q.filter((x) => x && x.d >= oldest);
  if (s.q.length > MAX_Q) s.q.splice(0, s.q.length - MAX_Q);
}
let soon = 0, busy = false;
export async function flush() {
  const s = load();
  if (busy || !s.q.length || off()) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  busy = true;
  const batch = s.q.slice(0, 20), body = JSON.stringify({ events: batch });
  try {
    const res = await fetch(`${SERVICE}/m/hit`, { method: "POST", headers: { "Content-Type": "text/plain" }, body, keepalive: true });
    // Taken (or refused as broken, which a retry won't fix): drop them. Too many or a service error: try later.
    if (res.ok || res.status === 400 || res.status === 413) {
      const sent = new Set(batch.map((x) => x.id));
      load().q = load().q.filter((x) => !sent.has(x.id)); save();
      busy = false;
      if (load().q.length) return flush();
    }
  } catch { /* offline: try again on the next open, return or "online" */ }
  busy = false;
}

// Once per storage: setup started, finished, and the first check-in after a new setup.
export function onceOnly(flag, e) { const s = load(); if (s[flag]) return; s[flag] = 1; save(); track(e); }
export const onboardingStarted = () => onceOnly("ob", "onboarding_started");
export function onboardingDone(path) {
  const s = load();
  if (path === "returning") { s.ret = 1; save(); return onceOnly("obr", "onboarding_returning"); }
  onceOnly("obd", "onboarding_completed");
}
// Only for a phone that went through setup as someone new, never one that signed back in or had Daydeck already.
export function checkedIn() { const s = load(); if (!s.obd || s.ret) return; onceOnly("fc", "first_checkin_completed"); }
// At most once a calendar day on this phone (the real day, like the service checks): "how many phones did it today".
export function daily(e) {
  if (off()) return;
  const s = load(), d = today();
  if (!s.dd || typeof s.dd !== "object") s.dd = {};
  if (s.dd[e] === d) return;
  s.dd[e] = d; save(); track(e);
}
export const morningDone = () => daily("morning_checkin");
export const eveningDone = () => daily("evening_checkin");
export const cardDone = () => daily("card_done");
export const photoAdded = () => daily("photo_added");
export const momentShared = () => track("moment_shared");
export const instructionsViewed = () => { if (sessionFlag("iv")) track("install_instructions_viewed"); };

// A browser session: this tab, until 30 minutes go by with Daydeck out of sight.
function sessionFlag(k) {
  try { const v = JSON.parse(sessionStorage.getItem(SESSION)) || {}; if (v[k]) return false; v[k] = 1; sessionStorage.setItem(SESSION, JSON.stringify(v)); return true; } catch { return true; }
}
function visit() {
  let v = {}; try { v = JSON.parse(sessionStorage.getItem(SESSION)) || {}; } catch { v = {}; }
  const at = Date.now(), fresh = !v.at || at - v.at > IDLE;
  if (fresh) v = { at };   // a new session: the instructions can count again too
  v.at = at;
  try { sessionStorage.setItem(SESSION, JSON.stringify(v)); } catch { /* blocked: one visit per open */ }
  if (fresh) track("website_visit");
}

// Install on Android and computers: the browser offers it (beforeinstallprompt); iPhone never does.
let offer = null;
export const canInstall = () => !!offer && !standalone();
export async function install() {
  if (!offer) return "none";
  track("install_button_clicked");
  const o = offer; offer = null;
  try { o.prompt(); const r = await o.userChoice; return r && r.outcome === "accepted" ? "accepted" : "dismissed"; } catch { return "none"; }
}
const waiters = [];
export const onOffer = (fn) => { if (offer) fn(); else waiters.push(fn); };

// hasDays: whether this phone already had Daydeck before counting began (its data shows it), so the first launch
// after this ships isn't counted as an install.
export function start({ hasDays = false } = {}) {
  const s = load();
  const first = !!s.fresh; delete s.fresh;
  noteSource();
  if (standalone()) {
    if (!s.fl) {
      s.fl = 1;
      // Opened from the Home Screen with Daydeck already here before counting began: an existing install.
      if (first && hasDays) { s.existing = 1; save(); track("pwa_launch"); }
      else { save(); track("pwa_first_launch"); }
    } else { save(); track("pwa_launch"); }
  } else { save(); visit(); }
  daily("active_day");
  if (!started) {
    started = true;
    addEventListener("beforeinstallprompt", (ev) => { ev.preventDefault(); offer = ev; waiters.splice(0).forEach((fn) => { try { fn(); } catch { /* never stop */ } }); });
    addEventListener("appinstalled", () => { offer = null; track("pwa_installed"); });
    addEventListener("online", () => flush());
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flush();
      else { if (!standalone()) visit(); daily("active_day"); }   // back after midnight counts the new day
    });
  }
  setTimeout(flush, 3000);
}
let started = false;
