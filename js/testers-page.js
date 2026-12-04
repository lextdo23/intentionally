// The tester page (testers.html). Kept in its own file so the page can refuse any inline or outside script.
import { MOODS, MOOD_COL } from "./util.js";
import { SLEEP_TAGS, SLEEP_MORE, FEELINGS } from "./words.js";
import { BANK } from "./cards-data.js";
import { usageHtml, wireGrid } from "./testers-usage.js";
import { wireAcq } from "./testers-acq.js";
import { wireAnalytics } from "./testers-analytics.js";
const HOW = ["Didn't get to it", "Drained", "Okay", "Good", "Loved it"];
// Same order as FELT in js/deck.js: testers send positions in this list, never words.
const FELT = ["Enjoyed it", "Proud of myself", "Glad it's done", "Calmer", "Closer to someone", "More energy", "Felt like me", "Hard", "Drained me", "Not for me"];

const SERVICE = "https://intentionally-push.lextdo.workers.dev";
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const median = (a) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
const hm = (v) => { const [h, m] = String(v).split(":").map(Number); return Number.isFinite(h) ? `${h % 12 || 12}:${String(m || 0).padStart(2, "0")} ${h < 12 ? "am" : "pm"}` : esc(v); };
const pct = (a, b) => (b ? Math.round(a / b * 100) : 0);
const kd = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d, 12); };
const dayDiff = (a, b) => Math.round((kd(b) - kd(a)) / 864e5);
const keyOf = (t) => { const d = new Date(t - 4 * 3600e3); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

let pw = ""; try { pw = localStorage.getItem("daydeck-tester-pw") || ""; } catch {}
const forget = () => { pw = ""; $("pw").value = ""; try { localStorage.removeItem("daydeck-tester-pw"); } catch {} };
$("pw").value = pw;
$("login").addEventListener("submit", (e) => { e.preventDefault(); pw = $("pw").value.trim(); try { localStorage.setItem("daydeck-tester-pw", pw); } catch {} load(); });
if (pw) load();

let raw = null, removedMsg = "";
async function load() {
  $("status").textContent = "Loading…";
  try {
    const res = await fetch(`${SERVICE}/t/all`, { headers: { Authorization: "Bearer " + pw } });
    // A wrong password is forgotten at once, so opening the page again doesn't use up another try.
    if (res.status === 403) { forget(); const left = (await res.json().catch(() => ({}))).left;
      $("status").textContent = left > 0 ? `That password didn't work. ${left} ${left === 1 ? "try" : "tries"} left before this connection is locked for a week.`
        : "That password didn't work. This connection is now locked for a week."; return; }
    if (res.status === 429) { forget(); $("status").textContent = "This connection is locked for a week after 3 wrong passwords. To get back in sooner, set a new TESTER_KEY on GitHub and run \"Push service\"."; return; }
    if (!res.ok) throw new Error(res.status);
    raw = await res.json();
  } catch { $("status").textContent = "Couldn't reach the Daydeck service. Check you're online and try again."; return; }
  $("login").hidden = true;
  render(raw);
}

function bars(rows, max, unit = "") {
  max = max || Math.max(1, ...rows.map((r) => r[1]));
  return `<div class="bars">${rows.map(([l, v]) => `<div class="bar"><span>${esc(l)}</span><span class="t"><i style="width:${Math.min(100, v / max * 100)}%"></i></span><span class="n">${v}${unit}</span></div>`).join("")}</div>`;
}
const GROUP = { "Do people choose when?": "cards", "Does giving the feeling back help?": "cards", "Do people use the week's focus?": "cards", "Do days without the card still give something back?": "cards", "Which cards are \"Not for me\"?": "cards", "Do dates and week cards get used?": "cards", "Which cards need a look?": "cards", "Card thumbs": "cards", "Cards people make": "cards", "Do card reminders help?": "cards",
  "How did testers feel?": "checkins", "Do nudges bring people in?": "checkins", "Which morning lines get tapped?": "checkins", "Who has notifications on?": "checkins", "Which words do people use, and which never?": "checkins", "Dragging the sun and moon": "checkins", "Going to sleep": "checkins", "Do the patterns feel true?": "checkins", "Is the sleep chart read?": "checkins", "Do people share with their doctor?": "checkins", "Do people use Crumbs?": "checkins", "Do people read how activities felt?": "cards",
  "How does setup go?": "setup", "How does signing up go?": "setup", "How do people get around?": "setup", "Do people add friends?": "setup", "Do people share moments?": "setup", "Do people comment?": "setup", "Do friend notifications help?": "setup", "Which pillars and mindsets do people choose?": "setup", "How fast do people level up?": "setup", "Do people open their boxes?": "setup", "Which looks do people collect?": "setup", "Do people open their weekly wrapped?": "checkins", "Do weekly recap reminders help?": "checkins", "Do people take photos?": "cards", "Cards waiting for you": "library", "Reports waiting for you": "reports", "How the card library is used": "library" };
// The Usage tab (alex 2026-11-26, js/testers-usage.js): its sections all sit on that tab.
["Every tester's days", "How long has each tester been on Daydeck?", "What does each tester do each day?", "Do people come back after day one?", "How often do people open it?", "How long do people stay?", "What do people do each visit?", "When do people do their card?", "Recent visits", "Does it run smoothly?"].forEach((t) => (GROUP[t] = "usage"));
const TABS = [["analytics", "Analytics"], ["overview", "Overview"], ["usage", "Usage"], ["reports", "Reports"], ["cards", "Cards"], ["library", "Library"], ["checkins", "Check-ins"], ["setup", "Setup"], ["testers", "Testers"]];
const sec = (title, ask, body, means, later) => `<section data-g="${GROUP[title] || "overview"}" class="${later ? "later" : ""}"><h2>${title}</h2><p class="ask">${ask}</p>${body}${means ? `<p class="means"><b>What this means:</b> ${means}</p>` : ""}</section>`;
const item = (q, meta, chip, look) => `<div class="item"><span>${esc(q)}</span><span class="meta">${esc(meta)}</span>${chip ? `<span class="chip ${look ? "look" : "ok"}">${esc(chip)}</span>` : ""}</div>`;
const notYet = (title, what) => sec(title, `Starts filling in once ${what} is built in the app.`, "", "", true);

// ---- Checking records before they're used ----
const BAD = Symbol("bad");
const parse = (j) => { try { return JSON.parse(j); } catch { return BAD; } };
const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const isNum = Number.isFinite, isInt = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
const isArr = (x) => Array.isArray(x), arrOrNone = (x) => x == null || Array.isArray(x);
// What each level opens (same ids as UNLOCKS in levels.js).
const UNLOCK_NAMES = [["days", "Your days"], ["friends", "Friends"], ["recap", "Weekly recap"], ["library", "Cards"], ["own", "Own card"], ["months", "Month and Year"]];
const SHAPE = {
  // The feeling first (alex 2026-12-02, js/feeling.js): which screen tonight, dots in the hand, the echo, the kept card.
  tonight_seen: (v) => ["a1", "a3", "n2", "n3", "n7"].includes(v), helped: (v) => isInt(v, 0, 4), am_feel_line: (v) => v === "rough" || v === "rested", rough_card: isNum, rough_pick: isNum, hand_dot: (v) => isInt(v, 1, 3), hand_dot_pick: isNum, echo_seen: isNum, kept_memory: isNum,
  now_face: (v) => v === "skip" || isInt(v, 0, 4),
  card_tap_start: (v) => v === "am" || v === "draw",   // tapped the face-down card to start the morning (alex 2026-11-27)
  open: (v) => v == null || v === "nudge", close: (v) => isInt(v, 0, 14400),   // close: seconds the app was open (alex 2026-11-26)
  level: (v) => isInt(v, 1, 9999), levels_open: (v) => isInt(v, 1, 9999), unlock: (v) => UNLOCK_NAMES.some(([id]) => id === v), locked_tap: (v) => UNLOCK_NAMES.some(([id]) => id === v), unlock_act: (v) => isObj(v) && UNLOCK_NAMES.some(([id]) => id === v.id) && (v.open === 0 || v.open === 1), level_start: (v) => isInt(v, 1, 9999), level_reset: (v) => isInt(v, 1, 9999), box_seen: (v) => isInt(v, 1, 9999),
  box_open: (v) => isObj(v) && isInt(v.n, 1, 9999) && isArr(v.c) && v.c.every(isNum) && isArr(v.x) && v.x.every((x) => ["draw", "rest", "pick", "send"].includes(x)) && (v.s == null || /^[a-z]{1,20}$/.test(v.s)) && isInt(v.p, 0, 99),
  extra_use: (v) => ["draw", "rest", "pick", "send"].includes(v),
  friend: (v) => ["ask", "accept", "decline", "cancel", "remove", "block", "unblock", "invite", "join", "find"].includes(v),
  friends_adult: (v) => v === 1, friends_add_open: (v) => v === 1, notes_open: (v) => Number.isInteger(v) && v >= 0 && v <= 50, friend_profile: (v) => v === 0 || v === 1, common_open: (v) => v === 1,
  // People you may know (alex 2026-11-28): where it showed (Add friends or the Friends tab), how many, whether it was alex
  // alone; and each Add or × with how many friends in common. Never who.
  pymk_seen: (v) => isObj(v) && ["add", "tab"].includes(v.w) && isInt(v.n, 1, 50) && isInt(v.m, 0, 1),
  // Card with a friend (alex 2026-11-28): which card number and spot, never who. pal_line: how many friends on the line.
  pal_offer: (v) => isObj(v) && isNum(v.id) && isInt(v.at, 0, 2), pal_keep: isNum, pal_done: isNum, pal_line: (v) => isInt(v, 1, 150),
  fbox_got: (v) => v == null, fbox_seen: (v) => v === 1, fbox_open: (v) => isObj(v) && isArr(v.s) && v.s.length <= 3 && v.s.every((x) => /^[a-z]{1,20}$/.test(x)),
  pal_sheet: (v) => ["seen", "invite", "username", "later"].includes(v), pal_row: (v) => ["seen", "tap", "away"].includes(v),
  // "Send the invite" under a card that says invite (alex 2026-11-29): which card, and whether the share sheet was sent (1) or closed (0), or Invite friends on Daydeck was opened (2). Never the words.
  invite_card: (v) => isObj(v) && isNum(v.id) && isInt(v.s, 0, 2),
  pymk_add: (v) => isObj(v) && isInt(v.m, 0, 1) && isInt(v.n, 0, 150), pymk_hide: (v) => isObj(v) && isInt(v.m, 0, 1) && isInt(v.n, 0, 150),
  share: (v) => isObj(v) && ["photo", "card", "own", "rest", "week"].includes(v.kind) && isInt(v.ago, 0, 4) && isInt(v.mood, 0, 1) && isInt(v.cap, 0, 1) && isInt(v.again, 0, 1) && ["pill", "home", "recap"].includes(v.from) && (v.card === undefined || isInt(v.card, 0, 1)) && (v.pos === undefined || ["t", "b", "o"].includes(v.pos)) && (v.crop === undefined || isInt(v.crop, 0, 1)) && (v.look === undefined || ["daydeck", "cherry", "mono", "matcha", "mushroom", "pals", "chrome"].includes(v.look)) && (v.aud === undefined || isInt(v.aud, 0, 1)),
  report: (v) => isObj(v) && ["moment", "comment", "person", "invite"].includes(v.kind) && isInt(v.why, 0, 4), report_open: (v) => ["moment", "comment", "person", "invite"].includes(v),
  comment: (v) => isObj(v) && isInt(v.own, 0, 1) && ["feed", "button", "bell"].includes(v.from) && (v.reply == null || isInt(v.reply, 0, 1)), csee: (v) => v === 0 || v === 1, comment_open: (v) => ["feed", "button", "bell"].includes(v), uncomment: (v) => v === "own" || v === "theirs",
  feed_seen: (v) => isObj(v) && ["tab", "bell", "grid"].includes(v.w) && isInt(v.n, 0, 500) && isInt(v.end, 0, 1),   // friends' moments read in a visit (alex 2026-11-29)
  share_open: (v) => ["pill", "home"].includes(v), see: (v) => v === 0 || v === 1, seen_by: (v) => v === "own" || v === "theirs", unshare: (v) => v === 1, hide: (v) => v === 1, unhide: (v) => v === 1, grid_open: (v) => v === 1, photo_backed: (v) => v === 1, photo_backup: (v) => v === "on" || v === "off", photo_backup_note: (v) => v === 1, photo_backup_wait: (v) => ["daily_limit", "photos_full", "photos_off"].includes(v), friends_list: (v) => v === 1, photo_card: (v) => v === 1, photo_zoom: (v) => v === 1, see_double: (v) => v === 1,
  edit_open: (v) => ["photo", "card", "own", "rest"].includes(v), photo_adjust_open: (v) => v === "share" || v === "edit", photo_adjust: (v) => v === 1, photo_replace: (v) => v === "cam" || v === "lib",
  moment_edit: (v) => isObj(v) && ["photo", "card", "own", "rest"].includes(v.kind) && isInt(v.cap, 0, 1) && isInt(v.rep, 0, 1) && (v.crop === undefined || isInt(v.crop, 0, 1)) && (v.pos === undefined || ["t", "b", "o"].includes(v.pos)) && (v.aud === undefined || isInt(v.aud, 0, 1)),
  // alex's own account (alex 2026-12-04): a moment changed to everyone (1) or friends only (0); the Personal (0) / Everyone (1) tab on alex's profile.
  moment_aud: (v) => v === 0 || v === 1, prof_tab: (v) => v === 0 || v === 1,
  friend_pings: (v) => ["on_bell", "on_settings", "off", "later", "on_setup", "off_setup", "on_card"].includes(v), notif_card: (v) => ["ask", "denied", "rest"].includes(v), notif_card_on: (v) => typeof v === "string" && /^(allowed|not|later|okay|none|(am|pm|card|fr)(,(am|pm|card|fr))*)$/.test(v),
  setup: (v) => isObj(v) && isInt(v.hs, 0, 1) && ["new", "returning"].includes(v.path) && ["new", "back_in", "without", "none"].includes(v.acct) && isInt(v.secs, 0, 86400) && (v.n == null || (isObj(v.n) && ["a", "p", "c", "s", "y"].every((k) => isInt(v.n[k], -1, 1)))),
  setup_done: (v) => v === "deck" || v === "back", deck_skip: (v) => v == null, pick_remove: (v) => typeof v === "string" && v.length < 30, signup_shown_name: (v) => v === 0 || v === 1, nudge_allow: (v) => ["yes", "no", "blocked"].includes(v), badge: (v) => isInt(v, 1, 10), friend_ping_open: (v) => v == null,
  friend_set: (v) => isObj(v) && Object.keys(v).every((k) => ["requests", "count", "mood"].includes(k)) && Object.values(v).every((x) => x === 0 || x === 1),
  profile: (v) => isObj(v) && isInt(v.name, 0, 1) && isInt(v.season, 0, 1),
  card_draw: arrOrNone, card_redraw: arrOrNone, helps_seen: arrOrNone, pick_pillars: arrOrNone,
  card_keep: (v) => isObj(v) && isNum(v.id), card_did: isNum,
  // Cards that happen later (alex 2026-11-27, js/later.js): days ahead only, never the date.
  plan_date: (v) => isObj(v) && isNum(v.id) && isInt(v.d, -1, 60), week_tick: (v) => isObj(v) && isNum(v.id) && isInt(v.t, 1, 7) && isInt(v.n, 1, 7) && isInt(v.day, 0, 6),
  week_untick: isNum, stack_front: (v) => ["today", "date", "week"].includes(v), plan_photo: (v) => v === "date" || v === "week",
  plan_invite: (v) => isObj(v) && isNum(v.id) && isInt(v.n, 0, 5) && isInt(v.f, 0, 1) && (v.t === undefined || isInt(v.t, 0, 1)), plan_join: (v) => isObj(v) && isInt(v.y, 0, 1) && isInt(v.f, 0, 1),
  plan_invite_open: (v) => v === 0 || v === 1 || v === 2, plan_leave: (v) => v == null || v === true || v === 1, plan_off: (v) => v == null || v === true || v === 1,
  card_how: (v) => isObj(v) && isNum(v.id) && isInt(v.how, 0, 4),
  card_felt: (v) => isObj(v) && isNum(v.id) && isArr(v.f) && v.f.every((i) => isInt(i, 0, 9)),
  card_thumb: (v) => isObj(v) && isNum(v.id) && isNum(v.v) && arrOrNone(v.m),
  card_smaller: (v) => isObj(v) && isNum(v.from),
  card_never: (v) => isObj(v) && isNum(v.id) && isInt(v.r, 0, 3), card_never_undo: isNum, nfm_open: isNum, rest_ask: (v) => v == null,
  own_card: (v) => isObj(v) && typeof v.p === "string" && v.p.length < 30 && isArr(v.f) && v.f.every((i) => isInt(i, 0, 9)) && isInt(v.deck, 0, 1),
  pick_mindset: (v) => v == null || (isObj(v) && arrOrNone(v.m)),
  acts_seen: (v) => ["worth", "moment", "both", "lift", "empty"].includes(v), acts_open: (v) => v == null, lifts_view: (v) => v === "any" || v === "harder",
  lifts_seen: (v) => isObj(v) && isInt(v.any, 0, 3) && isInt(v.harder, 0, 3),
  doctor_open: (v) => v == null,
  crumbs_offer: (v) => v == null, crumb_open: (v) => v == null, crumb_closed_tap: (v) => v == null, crumb_delete: (v) => v == null,
  crumbs_on: (v) => ["offer", "settings", "off", "later"].includes(v), crumbs_seen: (v) => isInt(v, 1, 20),
  crumb_add: (v) => isObj(v) && isInt(v.n, 0, 1), crumb_edit: (v) => isObj(v) && isInt(v.n, 0, 1),
  doctor_made: (v) => isObj(v) && isInt(v.d, 1, 84) && typeof v.p === "string" && /^m?s?a?h?$/.test(v.p) && isInt(v.t, 0, 1) && isInt(v.n, 0, 1),
  sleep_seen: (v) => ["up", "range", "down", "none", "steady", "empty"].includes(v), sleep_view: (v) => v === "hours" || v === "date",
  repick: (v) => v === "pick" || v === "later", repick_shown: (v) => isObj(v) && isInt(v.gone, 0, 20),
};
const okEvent = (name, val) => typeof name === "string" && (!SHAPE[name] || SHAPE[name](val));
const okDay = (d) => isObj(d) && (d.mood == null || isInt(d.mood, 0, 6)) && arrOrNone(d.feel) && arrOrNone(d.pil)
  && (d.sleep == null || (isObj(d.sleep) && arrOrNone(d.sleep.tags)));
let skipped = 0;
const PLACES = 60; // same as PLACES in push/worker.js
// Only a real number counts. Anyone can send the service records, so text where a number belongs must never reach the page.
const count = (x) => (Number.isFinite(x) && x > 0 ? x : 0);

// Tapping a square in "Do people do their card?" says which day it was (titles don't show on a phone).
document.addEventListener("click", (e) => {
  const c = e.target.closest && e.target.closest("button.c1"); if (!c) return;
  document.querySelectorAll(".cell.sel").forEach((x) => x.classList.remove("sel")); c.classList.add("sel");
  const r = c.closest("section").querySelector(".cread"), [when, what] = c.dataset.w.split(": ");
  r.textContent = ""; const b = document.createElement("b"); b.textContent = when; r.append(b, " · " + what);
});

function render(D) {
  skipped = 0;
  try { drawAll(D); }
  catch (err) {
    // Last resort: still show the tester list (with its Remove buttons) so a bad record can be removed.
    drawAll({ ...D, days: [], events: [] });
    $("status").textContent += ` · Some data couldn't be shown (${String(err && err.message || err).slice(0, 80)}). Remove the tester it came from, or send the downloaded data to Claude.`;
    return;
  }
  if (skipped) $("status").textContent += ` · ${skipped} record${skipped === 1 ? "" : "s"} skipped because ${skipped === 1 ? "it" : "they"} didn't look right`;
}

function drawAll(D) {
  const testers = D.testers, T = testers.length;
  // Records that don't look the way the app sends them (a bug, or someone sending junk) are skipped, not shown.
  const days = {}; D.days.forEach((r) => { const d = parse(r.data); if (okDay(d)) (days[r.code] = days[r.code] || {})[r.day] = d; else skipped++; });
  const ev = []; D.events.forEach((e) => { const val = e.val == null ? null : parse(e.val); if (val !== BAD && okEvent(e.name, val) && Number.isFinite(e.t)) ev.push({ code: e.code, t: e.t, name: e.name, val }); else skipped++; });
  const by = (n) => ev.filter((e) => e.name === n);
  const who = (n) => new Set(by(n).map((e) => e.code)).size;
  const today = keyOf(Date.now());
  $("status").textContent = `${T} tester${T === 1 ? "" : "s"} · updated ${new Date(D.at).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}`;
  // Reports show even before there are testers: they come from everyone using friends, not just testers.
  if (!T) { $("out").innerHTML = `<p class="sub">No testers yet. Send testers the invite link: <b>https://daydeck.day/?tester</b></p>` + reportsSec().replace(/ data-g="reports"/, ""); reportsView(); return; }

  // Tiles
  const active = testers.filter((t) => Object.keys(days[t.code] || {}).some((k) => dayDiff(k, today) < 7)).length;
  const pmSecs = median(by("pm_done").map((e) => e.val && e.val.secs).filter(Number.isFinite));
  const errors = by("error").length;
  let html = `<div class="tiles" data-g="overview"><div class="tile"><b>${active} of ${T}</b><span>checked in this past week</span></div>
    <div class="tile"><b>${pmSecs == null ? "–" : pmSecs + " s"}</b><span>a usual evening check-in</span></div>
    <div class="tile"><b>${errors}</b><span>error${errors === 1 ? "" : "s"} so far</span></div></div>`;

  // 1. Coming back
  const span = Math.min(42, Math.max(7, ...testers.map((t) => t.started ? dayDiff(t.started, today) + 1 : 1)));
  let grid = `<div class="grid" style="grid-template-columns:auto repeat(${span},16px)"><span></span>${Array.from({ length: span }, (_, i) => `<span class="hd">${(i + 1) % 7 === 1 ? i + 1 : ""}</span>`).join("")}`;
  testers.forEach((t) => {
    grid += `<span class="lab">${esc(t.code)}</span>`;
    const ds = days[t.code] || {}, start = t.started || keyOf(t.joined), len = dayDiff(start, today) + 1;
    for (let i = 0; i < span; i++) {
      if (i >= len) { grid += `<span class="cell none"></span>`; continue; }
      const k = keyOf(kd(start).getTime() + 4 * 3600e3 + i * 864e5), d = ds[k] || {};
      grid += `<span class="cell" title="${k}"><i class="a ${d.sleep ? "on" : ""}"></i><i class="p ${d.mood != null ? "on" : ""}"></i></span>`;
    }
  });
  grid += "</div>";
  html += sec("Do people come back?", "Each row is one tester, each square one day since they started. Top half is the morning, bottom half the evening.",
    `<div class="gridbox">${grid}</div><div class="key"><span><i style="background:var(--sun)"></i>Morning done</span><span><i style="background:var(--cool)"></i>Evening done</span><span><i style="background:var(--faint)"></i>Not that day</span></div>`,
    "look for the day where rows go quiet. That's where people drift off, and the screen to look at first.");

  // 1b. Did they do their card (alex 2026-11-25): same rows as above, one square a day, from the day records the phones already send.
  const CW = { done: "Did their card", kept: "Kept a card, didn't do it", drew: "Drew, didn't keep one", rest: "Rest day", "": "No card that day" };
  const cardOf = (d) => { if (d.rest === true) return "rest"; const c = isObj(d.card) ? d.card : null; if (!c) return "";
    if (c.done === true) return "done"; if (isNum(c.id)) return "kept"; return Array.isArray(c.hands) && c.hands.length ? "drew" : ""; };
  const ct = { done: 0, kept: 0, rest: 0 };
  let cg = `<div class="grid" style="grid-template-columns:auto auto repeat(${span},16px);justify-content:start"><span></span><span></span>${Array.from({ length: span }, (_, i) => `<span class="hd">${(i + 1) % 7 === 1 ? i + 1 : ""}</span>`).join("")}`;
  testers.forEach((t) => {
    const ds = days[t.code] || {}, start = t.started || keyOf(t.joined), len = dayDiff(start, today) + 1;
    let row = "", did = 0, kept = 0;
    for (let i = 0; i < span; i++) {
      if (i >= len) { row += `<span class="cell none"></span>`; continue; }
      const k = keyOf(kd(start).getTime() + 4 * 3600e3 + i * 864e5), st = cardOf(ds[k] || {});
      if (st === "done") did++; if (st === "done" || st === "kept") kept++; if (st === "rest") ct.rest++;
      const w = `${kd(k).toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short" })} · ${t.code}: ${CW[st]}`;
      row += `<button type="button" class="cell c1 ${st}" title="${esc(w)}" data-w="${esc(w)}" aria-label="${esc(w)}"></button>`;
    }
    ct.done += did; ct.kept += kept;
    cg += `<span class="lab">${esc(t.code)}</span><span class="tot">${did} <span>of ${kept}</span></span>${row}`;
  });
  cg += "</div>";
  html += sec("Do people do their card?", "Each row is one tester, each square one day since they started. The number beside each tester is days they did their card, out of days they kept one.",
    `<div class="gridbox">${cg}</div><p class="cread" aria-live="polite"><span class="note">Tap a square to see that day.</span></p>
     <div class="key"><span><i style="background:var(--ok)"></i>Did it</span><span><i style="box-shadow:inset 0 0 0 2px var(--ok)"></i>Kept, didn't do it</span><span><i class="dot"></i>Drew, didn't keep one</span><span><i style="box-shadow:inset 0 0 0 2px var(--cool)"></i>Rest day</span><span><i style="background:var(--faint)"></i>No card that day</span></div>
     <p class="note">All testers together</p>${bars([["Days with a card kept", ct.kept], ["Did it", ct.done], ["Kept, didn't do it", ct.kept - ct.done], ["Rest days", ct.rest]], ct.kept)}`,
    "a row full of rings means someone keeps a card but doesn't get to it. That points at the cards being too big, not at the person.");

  // 2. Where people give up
  const quits = (k) => by(k + "_quit").map((e) => e.val);
  const amS = by("am_start").length, amD = by("am_done").length, amQ = quits("am");
  const pmS = by("pm_start").length, pmF = by("pm_feelings").length, pmD = by("pm_done").length;
  const amRest = amD + amQ.filter((s) => s === "rested" || s === "extras").length;
  html += sec("Where do people give up?", "Of every check-in that was started, how many reached each screen. People sometimes close a check-in on purpose to come back later, so expect a few.",
    `<p class="note">Start your day</p>${bars([["Opened", 100], ["Picked how rested", pct(amRest, amS)], ["Done", pct(amD, amS)]], 100, "%")}
     <p class="note">End of your day</p>${bars([["Opened", 100], ["Reached feelings", pct(pmF, pmS)], ["Done", pct(pmD, pmS)]], 100, "%")}
     <p class="note">${amS} morning and ${pmS} evening check-ins opened.</p>`,
    "the biggest drop between two bars is the screen to make simpler.");

  // 3. Homework
  const wk = (e) => { const t = testers.find((x) => x.code === e.code); return Math.floor((e.t - (t ? t.joined : e.t)) / (7 * 864e5)) + 1; };
  const timeRows = [];
  for (const [k, l] of [["am", "Morning"], ["pm", "Evening"]]) {
    const done = by(k + "_done").filter((e) => e.val && Number.isFinite(e.val.secs)), weeks = [...new Set(done.map(wk))].sort((a, b) => a - b);
    weeks.slice(0, 6).forEach((w) => timeRows.push([`${l} · week ${w}`, median(done.filter((e) => wk(e) === w).map((e) => e.val.secs))]));
  }
  html += sec("Does it feel like homework?", "How long a usual check-in takes, by week of testing.", timeRows.length ? bars(timeRows, 90, " s") : `<p class="sub">No check-ins yet.</p>`,
    "check-ins should get quicker as people learn them. Over about a minute is a warning sign.");

  // 4. Features used
  const restWho = testers.filter((t) => Object.values(days[t.code] || {}).some((d) => d.rest)).length;
  html += sec("Which features get used?", `How many of the ${T} testers used each one at least once.`,
    bars([["Your days", who("days_open")], ["Tapped a day in Your days", who("day_tap")], ["Switched Week, Month, Year", who("days_view")], ["Glided the month chart", who("days_glide")], ["Snapped or jumped to a month", who("days_snap")], ["Arranged Your days", who("arrange")],
      ["Added more about last night", who("am_extras")], ["Opened Show more", who("show_more")], ["Added their own word", who("own_word")], ["Rest day", restWho], ["Sleep button", who("sleep_button")], ["Saw the update note", who("update_note")], ["Opened Settings", who("settings_open")], ["Saved a copy", who("save_copy")], ["Restored from a file", who("restore")]], T),
    "features hardly anyone uses can stay small or go. Ones used a lot are worth polishing.");

  // 5. Mood by week
  const moodWeeks = [];
  testers.forEach((t) => Object.entries(days[t.code] || {}).forEach(([k, d]) => { if (d.mood == null) return; const w = Math.floor(dayDiff(t.started || k, k) / 7); (moodWeeks[w] = moodWeeks[w] || Array(7).fill(0))[d.mood]++; }));
  html += sec("How did testers feel?", "Every evening mood from every tester, by week of testing. This is for interest only: a small group can't prove the app helps.",
    `<div class="bars">${moodWeeks.map((w, i) => { if (!w) return ""; const tot = w.reduce((a, b) => a + b, 0); return `<div class="mw"><span>Week ${i + 1}</span><span class="stack">${w.map((n, j) => `<i title="${MOODS[j]}: ${n}" style="width:${n / tot * 100}%;background:${MOOD_COL[j]}"></i>`).join("")}</span></div>`; }).join("") || `<p class="sub">No moods yet.</p>`}</div>
     <div class="mkey">${MOODS.map((m, j) => `<span><i style="background:${MOOD_COL[j]}"></i>${m}</span>`).join("")}</div>`, "");

  // 6. Nudges
  const nud = testers.map((t) => { try { return JSON.parse(t.nudges || "{}"); } catch { return {}; } });
  const amOn = nud.filter((n) => n.am && n.am !== "off").length, pmOn = nud.filter((n) => n.pm && n.pm !== "off").length;
  const fromNudge = by("open").filter((e) => e.val === "nudge").length;
  const nSent = (k) => by("nudge_sent").filter((e) => e.val === k).length, nTap = (k) => by("nudge_tap").filter((e) => e.val === k).length;
  const sAm = nSent("am"), sPm = nSent("pm"), tAm = nTap("am"), tPm = nTap("pm");
  const hours = (n) => { const c = Array(24).fill(0); by(n).forEach((e) => c[new Date(e.t).getHours()]++); return c; };
  const hRows = (c) => c.map((n, h) => [`${h % 12 || 12} ${h < 12 ? "am" : "pm"}`, n]).filter((r) => r[1]);
  const within = (k) => { let hit = 0, all = 0; by(k + "_done").forEach((e) => { const t = testers.findIndex((x) => x.code === e.code), set = nud[t] && nud[t][k]; if (!set || set === "off") return; all++; const [hh, mm] = set.split(":").map(Number), d = new Date(e.t), n = new Date(d); n.setHours(hh, mm, 0, 0); const gap = (d - n) / 6e4; if (gap >= 0 && gap <= 60) hit++; }); return [hit, all]; };
  const [wa, aa] = within("am"), [wp, ap] = within("pm");
  // One row per tester (alex 2026-11-26): every notification on or off, and whether the phone lets them arrive.
  // Older phones that haven't sent the new switches yet show a dash.
  { const val = (v, y = "On") => v == null || v === "" ? `<td class="n">–</td>` : v === "off" ? `<td class="n">Off</td>` : v === "-" ? `<td class="n">Old app</td>` : `<td>${esc(v === "on" ? y : /^\d/.test(v) ? hm(v) : v)}</td>`;
    const ago = (t) => { const d = Math.floor((Date.now() - t) / 864e5); return d <= 0 ? "Today" : d === 1 ? "Yesterday" : `${d} days ago`; };
    const rows = testers.map((t, i) => [t, nud[i]]).sort((a, b) => b[0].seen - a[0].seen);
    const allow = (n) => n.allow === "yes", anyNudge = (n) => [n.am, n.pm].some((x) => x && x !== "off"), off = (n) => !anyNudge(n) && n.fr !== "on";
    const known = rows.filter(([, n]) => n.allow);
    html += sec("Who has notifications on?", "Each tester by their code: which notifications they have on, and whether their phone lets them arrive. Greyed rows can't get any, because the phone hasn't allowed Daydeck to send them.",
      (known.length ? bars([["Phone allows notifications", known.filter(([, n]) => allow(n)).length], ["Has a morning or evening nudge on", known.filter(([, n]) => anyNudge(n)).length], ["Has Friends notifications on", known.filter(([, n]) => n.fr === "on").length], ["Has everything off", known.filter(([, n]) => off(n)).length]], known.length) : "") +
      (rows.length ? `<div class="tbl"><table><thead><tr><th>Tester</th><th>Phone allows</th><th>Start your day</th><th>End your day</th><th>Card reminders</th><th>Friends</th><th>Last open</th></tr></thead><tbody>${rows.map(([t, n]) =>
        `<tr${n.allow === "no" ? ' style="opacity:.5"' : ""}><td>${esc(t.code)}</td>${n.allow ? `<td>${n.allow === "yes" ? "Yes" : "No"}</td>` : `<td class="n">–</td>`}${val(n.am)}${val(n.pm)}${val(n.card)}${val(n.fr)}<td>${ago(t.seen)}</td></tr>`).join("")}</tbody></table></div>` : `<p class="sub">No testers yet.</p>`) +
      (rows.some(([, n]) => n.fr === "-") ? `<p class="note">"Old app" under Friends: that phone last reported from a version before Friends opened for everyone (28 Nov). It shows the real switch once the tester opens the new version.</p>` : "") +
      `<p class="note">The weekly recap reminder has no switch: it reaches everyone whose phone allows notifications.</p>` +
      (by("notif_card").length ? `<p class="note">The one-time "Turn on notifications?" card</p>` + bars([["Saw it", new Set(by("notif_card").map((e) => e.code)).size],
        ["Allowed notifications from it", new Set(by("notif_card_on").filter((e) => e.val === "allowed").map((e) => e.code)).size],
        ["Turned some switches on from it", new Set(by("notif_card_on").filter((e) => /^(am|pm|card|fr)/.test(e.val)).map((e) => e.code)).size],
        ["Said not now", new Set(by("notif_card_on").filter((e) => e.val === "later").map((e) => e.code)).size]]) : ""),
      "lots of \"No\" under Phone allows means people think nudges are coming when they aren't; the setup step asking for notifications may need to explain why.");
  }
  // Choosing when (alex 2026-11-28, js/when.js): which moments people keep cards for, and when they really do them.
  { const cw = by("card_when"), dn = by("card_when_done"), stl = by("still_minute"), su = by("when_setup").filter((e) => e.val && !e.val.later);
    const W = { breakfast: "Breakfast", way: "On the way", lunch: "Lunch", work: "After work or class", dinner: "After dinner", now: "Now" };
    const val = (e) => (e.val && e.val.w) || "";
    if (cw.length || su.length) html += sec("Do people choose when?", "Which moment people keep their card for, how long after it they do it, and what happens when the moment passes.",
      bars(Object.keys(W).map((k) => [W[k], cw.filter((e) => val(e) === k).length])) +
      `<p class="note">Kept by choosing (not from a card's own time): ${cw.filter((e) => e.val && e.val.f === "keep").length} · changed on home: ${cw.filter((e) => e.val && e.val.f === "change").length}</p>` +
      `<p class="note">Done, by minutes after the moment</p>` + bars([["Before it", dn.filter((e) => e.val && e.val.m != null && e.val.m < 0).length], ["Within an hour", dn.filter((e) => e.val && e.val.m >= 0 && e.val.m < 60).length],
        ["1 to 3 hours after", dn.filter((e) => e.val && e.val.m >= 60 && e.val.m < 180).length], ["Later", dn.filter((e) => e.val && e.val.m >= 180).length], ["Kept for Now", dn.filter((e) => val(e) === "now").length]]) +
      `<p class="note">"Still got a minute?" at the end of the day</p>` + bars([["I did it", stl.filter((e) => e.val === "did").length], ["Let it rest", stl.filter((e) => e.val === "rest").length]]) +
      `<p class="note">Moments set up: ${su.length} (from the offer ${su.filter((e) => e.val.f === "offer").length}, from Settings ${su.filter((e) => e.val.f === "settings").length})</p>`,
      "If cards kept for a moment mostly get done well after it, the reminder is doing the work, and suggesting Now may help (build 9).");
  }
  html += sec("Do nudges bring people in?", "Who has nudges on, how often a nudge opened the app, and when people actually check in.",
    bars([["Morning nudge on", amOn], ["Evening nudge on", pmOn]], T) +
    `<p class="note">Nudges that reached phones, and how many were tapped</p>` +
    bars([["Morning: sent", sAm], ["Morning: tapped", tAm], ["Evening: sent", sPm], ["Evening: tapped", tPm]]) +
    bars([["Morning: checked in within an hour of the nudge", pct(wa, aa)], ["Evening: checked in within an hour of the nudge", pct(wp, ap)]], 100, "%") +
    `<p class="note">The app was opened from a nudge ${fromNudge} time${fromNudge === 1 ? "" : "s"}.</p>
     <p class="note">When mornings get done</p>${bars(hRows(hours("am_done")))}<p class="note">When evenings get done</p>${bars(hRows(hours("pm_done")))}`,
    "if most check-ins happen well after the nudge time, the default time should move closer to when people really check in.");

  // The morning line (alex 2026-11-28, js/morning.js): which kind each morning got, and how often each was tapped.
  { const NAME = { friends: "Friend news", memory4: "Four weeks ago today", memory1: "This time last week", sleep: "Sleep finding", helps: "What seems to help", acts: "Mood and activities", lifts: "What lifts you", harder: "Helped on harder days",
      look: "A look nearly open", level: "A level about to open", yesterday: "Yesterday, in a line", plain: "How did you sleep?" };
    const sent = {}, tap = {};
    by("am_line").forEach((e) => (sent[e.val] = (sent[e.val] || 0) + 1)); by("am_line_tap").forEach((e) => (tap[e.val] = (tap[e.val] || 0) + 1));
    const kinds = Object.keys(NAME).filter((k) => sent[k]);
    html += sec("Which morning lines get tapped?", "Each morning notification says one thing. How often each kind went out, and how many of those were tapped.",
      kinds.length ? `<div class="tbl"><table><thead><tr><th>Line</th><th>Sent</th><th>Tapped</th><th>Tapped %</th></tr></thead><tbody>${kinds.sort((a, b) => sent[b] - sent[a]).map((k) =>
        `<tr><td>${NAME[k]}</td><td>${sent[k]}</td><td>${tap[k] || 0}</td><td>${Math.round((tap[k] || 0) / sent[k] * 100)}%</td></tr>`).join("")}</tbody></table></div>` +
        `<p class="note">Landed on the answer in Your days ${by("am_open").filter((e) => e.val !== "day").length} times, opened a past day ${by("am_open").filter((e) => e.val === "day").length} times.</p>`
        : `<p class="sub">No morning lines yet.</p>`,
      "kinds that are rarely tapped can go, so the mornings keep only what people want to open (research: fresh, useful messages get tapped; repeats get notifications switched off).");
  }

  // 7. Words never picked
  const allDays = testers.flatMap((t) => Object.values(days[t.code] || {}));
  const tagC = {}, feelC = {}; let pmDays = 0, notSure = 0, ownW = 0;
  allDays.forEach((d) => { (d.sleep && d.sleep.tags || []).forEach((w) => (tagC[w] = (tagC[w] || 0) + 1)); ownW += count(d.sleep && d.sleep.own) + count(d.feelOwn);
    if (d.mood != null) { pmDays++; (d.feel || []).forEach((w) => (feelC[w] = (feelC[w] || 0) + 1)); if ((d.feel || []).includes("Not sure")) notSure++; } });
  const tagRows = SLEEP_TAGS.concat(SLEEP_MORE).map((w) => [w, tagC[w] || 0]).sort((a, b) => a[1] - b[1]);
  const feelRows = FEELINGS.map((f) => [f[0], feelC[f[0]] || 0]).sort((a, b) => a[1] - b[1]);
  const never = tagRows.filter((r) => !r[1]).map((r) => r[0]), neverF = feelRows.filter((r) => !r[1]).map((r) => r[0]);
  html += sec("Which words do people use, and which never?", "How often each sleep tag and feeling was picked, least picked first.",
    `<p class="sub">Never picked: ${never.length ? esc(never.join(", ")) : "none"} (sleep) · ${neverF.length ? esc(neverF.join(", ")) : "none"} (feelings)</p>
     <p class="note">"Not sure" was picked on ${pct(notSure, pmDays)}% of evenings. People added their own words ${ownW} times (the words themselves are never sent).</p>
     <details><summary class="note" style="cursor:pointer;min-height:44px;display:flex;align-items:center">Show every word</summary>${bars(tagRows)}<div style="height:16px"></div>${bars(feelRows)}</details>`,
    "words nobody picks can move into Show more or be cut, so the first six are ones people really use.");

  // 8. Drag vs wheel
  const sets = {}; by("am_done").forEach((e) => { const s = (e.val && e.val.set) || "none"; sets[s] = (sets[s] || 0) + 1; });
  html += sec("Dragging the sun and moon", "How bed and wake times were set in each morning check-in.",
    bars([["Dragged the sun and moon", sets.drag || 0], ["Tapped a box for the time wheel", sets.wheel || 0], ["Both", sets.both || 0], ["Left as it was", sets.none || 0]]),
    "if most people use the wheel, dragging may be too fiddly. \"Left as it was\" means last night's times were already right.");

  // 8b. Going to sleep (sleep button + sounds)
  const sndN = {}; by("sleep_sound").forEach((e) => (sndN[e.val] = (sndN[e.val] || 0) + 1));
  const lenN = {}; by("sleep_len").forEach((e) => (lenN[e.val] = (lenN[e.val] || 0) + 1));
  const pre = by("sleep_prefill"), moved = pre.filter((e) => e.val && e.val.moved).length;
  const SND = { none: "No sound", brown: "Brown noise", pink: "Pink noise", white: "White noise", fan: "Fan", "gentle-rain": "Gentle rain", "window-rain": "Rain on a window", storm: "Rainstorm", river: "River", waves: "Ocean waves", wind: "Wind", pad: "Soft pad", hum: "Soft hum" };
  const LEN = { 15: "15 minutes", 30: "30 minutes", 60: "1 hour", 120: "2 hours", 0: "All night" };
  html += sec("Going to sleep", `${who("sleep_button")} of ${T} testers have used the sleep button, ${by("sleep_button").length} nights in all. Which sounds they pick (each pick or switch counts once), how long they play, and whether the morning times needed moving.`,
    by("sleep_button").length ? `${bars(Object.keys(SND).map((k) => [SND[k], sndN[k] || 0]))}<div style="height:16px"></div>${bars(Object.keys(LEN).map((k) => [LEN[k], lenN[k] || 0]))}
     <p class="note">Mornings that started from the button: ${pre.length}. Times moved: ${moved} (${pct(moved, pre.length)}%). Changed their mind within a minute: ${by("sleep_cancel").length}.</p>` : `<p class="sub">Nobody has used the sleep button yet.</p>`,
    "sounds nobody picks can go. If most mornings need moving, people tap the button long before sleeping, or open the app long after waking.");

  // 9. Patterns
  const shown = {}, hid = {};
  by("helps_seen").forEach((e) => (e.val || []).forEach((id) => (shown[id] = (shown[id] || 0) + 1)));
  by("help_hide").forEach((e) => (hid[e.val] = (hid[e.val] || 0) + 1));
  const pats = Object.keys(shown).sort((a, b) => (hid[b] || 0) / shown[b] - (hid[a] || 0) / shown[a]);
  html += sec("Do the patterns feel true?", "Lines shown in \"What seems to help you\", and how often testers tapped \"That's not it\". Lines starting r- are from research; the rest are people's own patterns.",
    pats.length ? `<div class="items">${pats.map((id) => item(id, `Shown ${shown[id]} times · dismissed ${hid[id] || 0}`, (hid[id] || 0) / shown[id] >= 0.25 ? "Often dismissed" : "Feels true", (hid[id] || 0) / shown[id] >= 0.25)).join("")}</div>` : `<p class="sub">Nobody has opened Your days yet.</p>`,
    "lines people dismiss a lot need rewording or removing.");

  // 9b. Mood and sleep card (alex 2026-11-22)
  const sk = {}; by("sleep_seen").forEach((e) => (sk[e.val] = (sk[e.val] || 0) + 1));
  const KIND = { up: "Best days after X hours or more", range: "Best days after X to Y hours", down: "Best days after under X hours", none: "No clear link yet", steady: "Sleep has been steady", empty: "Still filling in" };
  const sv = { hours: 0, date: 0 }; by("sleep_view").forEach((e) => (sv[e.val] = (sv[e.val] || 0) + 1));
  html += sec("Is the sleep chart read?", "What the Mood and sleep card told testers, and whether they slid across it, switched order or opened a day from it.",
    by("sleep_seen").length ? `${bars(Object.keys(KIND).map((k) => [KIND[k], sk[k] || 0]))}<div style="height:16px"></div>${bars([["Slid across the nights", who("sleep_slide")], ["Opened a day from it", who("sleep_day_open")], ["Switched to By date", who("sleep_view")], ["Followed the link to What seems to help", who("sleep_to_helps")]], T)}
     <p class="note">Switches: By date ${sv.date}, back to By hours ${sv.hours}.</p>` : `<p class="sub">Nobody has opened Your days since the new sleep chart.</p>`,
    "if hardly anyone slides across or opens a day, the chart is being read at a glance only, which is fine. Lots of 'No clear link' means people's moods hang on other things, or need more nights.");

  // 9c. How activities felt (alex 2026-11-22): Mood and activities, What lifts you, Getting easier
  const ak = {}; by("acts_seen").forEach((e) => (ak[e.val] = (ak[e.val] || 0) + 1));
  const AK = { worth: "Hard to do, but the day went well", moment: "Helped in the moment, on lower days", both: "Lifted you, and the days went well", lift: "Lifted you most", empty: "Still filling in" };
  const hardSide = by("lifts_seen").filter((e) => e.val && e.val.harder > 0).length;
  html += sec("Do people read how activities felt?", "What the Mood and activities card told testers, and whether they opened a pillar's cards or the Harder days side of What lifts you.",
    by("acts_seen").length ? `${bars(Object.keys(AK).map((k) => [AK[k], ak[k] || 0]))}<div style="height:16px"></div>${bars([["Opened a pillar's cards", who("acts_open")], ["Switched to Harder days", who("lifts_view")]], T)}
     <p class="note">Times What lifts you had a Harder days side to show: ${hardSide}.</p>` : `<p class="sub">Nobody has opened Your days since these cards arrived.</p>`,
    "lots of 'Still filling in' means people answer few cards. If nobody opens Harder days, it may need a gentler way in.");

  const made = by("doctor_made").filter((e) => e.val);
  const partN = (c) => made.filter((e) => e.val.p.includes(c)).length;
  html += sec("Do people share with their doctor?", "Who opened Share with your doctor, who made the summary, and what they put in it. Never what it said.",
    by("doctor_open").length ? `${bars([["Opened it", who("doctor_open")], ["Made a summary", who("doctor_made")]], T)}
     ${made.length ? `<div style="height:16px"></div>${bars([["Mood and feelings", partN("m")], ["Sleep", partN("s")], ["Activities", partN("a")], ["Health notes", partN("h")], ["Added things to talk about", made.filter((e) => e.val.t).length], ["Put their name on it", made.filter((e) => e.val.n).length]], made.length)}
     <p class="note">Summaries made: ${made.length}. Usual length: ${Math.round(made.map((e) => e.val.d).sort((a, b) => a - b)[Math.floor(made.length / 2)])} days.</p>` : ""}` : `<p class="sub">Nobody has opened Share with your doctor yet.</p>`,
    "lots of opens but few summaries could mean the screen asks too much. If health notes are rarely added, that's fine: they're off unless chosen.");

  // Crumbs (alex 2026-11-23): only that things happened, and whether words were added. Never the face or the words.
  const onFrom = (x) => new Set(by("crumbs_on").filter((e) => e.val === x).map((e) => e.code)).size;
  const added = by("crumb_add").filter((e) => e.val);
  html += sec("Do people use Crumbs?", "Who was offered Crumbs, who turned it on, and who drops crumbs and sees them when ending the day. Never which face or what they wrote.",
    by("crumbs_offer").length || by("crumbs_on").length ? `${bars([["Offered it", who("crumbs_offer")], ["Turned it on from the offer", onFrom("offer")], ["Turned it on in Settings", onFrom("settings")], ["Said not now", onFrom("later")], ["Turned it off", onFrom("off")]], T)}
     <div style="height:16px"></div>${bars([["Dropped a crumb", who("crumb_add")], ["Saw their crumbs when ending the day", who("crumbs_seen")], ["Changed or removed one", new Set(by("crumb_edit").concat(by("crumb_delete")).map((e) => e.code)).size], ["Tapped it after ending the day (closed)", who("crumb_closed_tap")]], T)}
     <p class="note">Crumbs dropped: ${added.length}. With words: ${added.filter((e) => e.val.n).length}.</p>` : `<p class="sub">Nobody has been offered Crumbs yet.</p>`,
    "lots of 'not now' is fine: it's for people who find ending the day hard. If people turn it on but rarely drop crumbs, the button may be hard to find.");

  // 10. Errors and phones
  const errs = {}; by("error").forEach((e) => { const k = String(e.val); (errs[k] = errs[k] || { n: 0, who: new Set() }).n++; errs[k].who.add(e.code); });
  const phones = {}; testers.forEach((t) => (phones[t.phone || "?"] = (phones[t.phone || "?"] || 0) + 1));
  const ver = {}; testers.forEach((t) => (ver[t.version || "?"] = (ver[t.version || "?"] || 0) + 1));
  const errList = Object.entries(errs).sort((a, b) => b[1].who.size - a[1].who.size || b[1].n - a[1].n);
  html += sec("Errors and phones", "Problems the app ran into, and which phones and app versions testers have.",
    (errList.length ? `<div class="items">${errList.slice(0, 20).map(([m, x]) => item(m, `${x.who.size} tester${x.who.size === 1 ? "" : "s"} · ${x.n} time${x.n === 1 ? "" : "s"}`, x.who.size > 1 ? "Fix first" : "Minor", x.who.size > 1)).join("")}</div>` : `<p class="sub">No errors so far.</p>`) +
    bars(Object.entries(phones).sort((a, b) => b[1] - a[1]), T) + `<p class="note">App versions: ${esc(Object.entries(ver).map(([v, n]) => `${v} (${n})`).join(", "))}</p>`,
    "download the data and send it to Claude to look into any error.");

  // 11. Not built yet
  // 11. Cards
  const cs = {}; const C = (id) => (cs[id] = cs[id] || { drawn: 0, kept: 0, passed: 0, up: 0, down: 0, how: [0, 0, 0, 0, 0], smaller: 0, saved: 0 });
  by("card_draw").concat(by("card_redraw")).forEach((e) => (e.val || []).forEach((id) => C(id).drawn++));
  by("card_keep").forEach((e) => C(e.val.id).kept++);
  by("card_how").forEach((e) => C(e.val.id).how[e.val.how]++);
  const misfit = {}; by("card_thumb").forEach((e) => { const c = C(e.val.id); if (e.val.v > 0) c.up++; else { c.down++; (e.val.m || []).forEach((m) => { const k = `${e.val.p}: ${m}`; (misfit[k] = misfit[k] || 0); misfit[k]++; }); (c.downM = c.downM || new Set()); (e.val.m || []).forEach((m) => c.downM.add(m)); } });
  by("card_smaller").forEach((e) => C(e.val.from).smaller++);
  by("card_save").forEach((e) => C(e.val).saved++);
  const draws = by("card_draw").length, howAll = [0, 0, 0, 0, 0]; by("card_how").forEach((e) => howAll[e.val.how]++);
  const feltAll = FELT.map(() => 0); by("card_felt").forEach((e) => e.val.f.forEach((i) => feltAll[i]++));
  delete cs[0];   // 0 = a card someone made themselves: never named here
  const look = Object.entries(cs).map(([id, c]) => [+id, c, c.down * 3 + c.how[0] + c.how[1] + (c.drawn - c.kept > 3 && !c.kept ? 2 : 0)]).filter((x) => x[2] > 0).sort((a, b) => b[2] - a[2]);
  const name = (id) => { const r = BANK[id - 1]; return r ? `#${id} ${r[4]}` : `#${id}`; };
  // Card reminders (alex 2026-11-17): sent, tapped, card done afterwards, switched off. "First" is the day's first
  // reminder (usually lunch), "second" the later one (usually after work).
  {
    const sent = by("nudge_sent").filter((e) => e.val === "card"), taps = by("nudge_tap").filter((e) => e.val === "card");
    const slot = new Map(), seen = {};
    sent.slice().sort((a, b) => a.t - b.t).forEach((e) => { const k = e.code + keyOf(e.t); seen[k] = (seen[k] || 0) + 1; slot.set(e, seen[k] === 1 ? 0 : 1); });
    const tapSlot = (e) => { const s = sent.filter((x) => x.code === e.code && x.t <= e.t).sort((a, b) => b.t - a.t)[0]; return s ? slot.get(s) : 0; };
    // Done after a reminder = "I did it" later that day, before the day's next reminder (so each one counts once).
    const did = (e) => { const nx = sent.filter((x) => x.code === e.code && x.t > e.t && keyOf(x.t) === keyOf(e.t)).reduce((m, x) => Math.min(m, x.t), Infinity);
      return by("card_did").some((x) => x.code === e.code && x.t > e.t && x.t < nx && keyOf(x.t) === keyOf(e.t)); };
    const row = (i) => { const s = sent.filter((e) => slot.get(e) === i); return [s.length, taps.filter((e) => tapSlot(e) === i).length, s.filter(did).length]; };
    const [s1, t1, d1] = row(0), [s2, t2, d2] = row(1), off = new Set(by("nudge_card").filter((e) => e.val === "off").map((e) => e.code)).size;
    html += sec("Do card reminders help?", "Reminders sent when a tester's card wasn't done yet, how many were tapped, and how often the card got done afterwards (before the next reminder, or by the end of the day). First is the day's first reminder (usually 12:30pm), second the later one (usually after work).",
      sent.length ? `<p class="note">First reminder</p>${bars([["Sent", s1], ["Tapped", t1], ["Card done after", d1]], Math.max(1, s1))}
        <p class="note">Second reminder</p>${bars([["Sent", s2], ["Tapped", t2], ["Card done after", d2]], Math.max(1, s2))}
        <p class="note">Testers who turned card reminders off</p>${bars([["Turned off", off]], Math.max(1, T))}` : `<p class="sub">No card reminders sent yet. They count once a tester opens the app after one arrives.</p>`,
      "if the second reminder gets done more often than the first, lunch may be too early; if few cards get done after either, the reminder words or times need a rethink.");
  }

  // Dates and week cards (alex 2026-11-27, js/later.js): days ahead only, ticks, and the stack.
  {
    const pd = by("plan_date"), wt = by("week_tick"), set = pd.filter((e) => e.val.d >= 0);
    const ahead = [["The same week", 0, 7], ["1 to 2 weeks", 7, 15], ["2 to 4 weeks", 15, 29], ["Further", 29, 61]];
    const fin = wt.filter((e) => e.val.t >= e.val.n).length;
    html += sec("Do dates and week cards get used?", "Set-a-date cards ask \"When is it?\" after \"I did it\", then wait behind today's card until the date, when they come to the front for a photo. Week cards run 7 days and tick a day at a time. Only how many days ahead, never the date.",
      pd.length || wt.length ? bars([["Set a date", set.length], ["Chose \"Not set yet\"", pd.length - set.length], ["Set it later from Your days", pd.filter((e) => e.val.f === 1).length], ["Photos on a date", by("plan_photo").filter((e) => e.val === "date").length]]) +
        (set.length ? `<p class="note">How far ahead</p>` + bars(ahead.map(([l, a, b]) => [l, set.filter((e) => e.val.d >= a && e.val.d < b).length]), set.length) : "") +
        `<p class="note">Week cards: ${wt.length} days ticked, ${fin} finished. Photos on a tick: ${by("plan_photo").filter((e) => e.val === "week").length}. Brought a waiting card to the front: ${by("stack_front").filter((e) => e.val !== "today").length} times.</p>`
      : `<p class="sub">Nobody has drawn a set-a-date or week card yet.</p>`,
      "lots of \"Not set yet\" means people make the plan but don't want to pin it down in the app; few ticks after day one means the week card gets forgotten once it's behind today's card.");
  }
  // Shared dates (alex 2026-11-27, js/plans.js): how many friends were invited and how they answered. Never who.
  {
    const inv = by("plan_invite"), ans = by("plan_join"), yes = ans.filter((e) => e.val.y === 1);
    html += sec("Do people share dates with friends?", "A set-a-date card can be shared with up to 5 friends from \"When is it?\". It lands on their home as \"From Mia\" with \"I'm in\" or \"Not this time\". Only how many were invited, never who.",
      inv.length || ans.length ? bars([["Dates shared", inv.filter((e) => e.val.f === 0).length], ["More friends added later", inv.filter((e) => e.val.f === 1).length], ["Said I'm in", yes.length], ["Said Not this time", ans.length - yes.length],
        ["Answered from the bell page", ans.filter((e) => e.val.f === 1).length], ["Opened Invite friends after setting the date", by("plan_invite_open").length], ["…of those, from the Invited line under the card", by("plan_invite_open").filter((e) => e.val === 2).length], ["Couldn't make it after all", by("plan_leave").length], ["Called off", by("plan_off").length]]) +
        (inv.length ? `<p class="note">Friends invited each time: ${(inv.reduce((a, e) => a + e.val.n, 0) / inv.length).toFixed(1)} on average</p>` : "")
      : `<p class="sub">Nobody has shared a date yet.</p>`,
      "lots of \"Not this time\" means invites feel like pressure; lots shared but few answered means the invite gets lost behind today's card.");
  }
  // Card with a friend (alex 2026-11-28): a card a friend kept today, now and then in the morning hand. Never who.
  { const off = by("pal_offer"), kp = by("pal_keep"), dn = by("pal_done"), ln = by("pal_line");
    html += sec("Do people do a card with a friend?", "At most once a week, a card a friend already kept today can be one of the three, with \"Sam drew this one too\". Keep it, and home says \"You and Sam are both doing this today\" (the friend sees it too). Only card numbers, never who.",
      off.length || ln.length ? bars([["Friend's card dealt", off.length], ["Kept it", kp.length], ["Done, with a friend on the same card", dn.length], ["Saw \"both doing this today\"", ln.length]])
        + (off.length ? `<p class="note">Kept ${Math.round(100 * kp.length / off.length)}% of the times it was dealt. Spot in the hand: left ${off.filter((e) => e.val.at === 0).length}, middle ${off.filter((e) => e.val.at === 1).length}, right ${off.filter((e) => e.val.at === 2).length}.</p>` : "")
        : `<p class="sub">No friend's card has been dealt yet.</p>`,
      "kept far more often than other cards means doing it with a friend helps; rarely kept means it reads as pressure.");
  }
  // Not for me (alex 2026-11-25): beside Draw again. Card numbers and which reason only.
  {
    const NFM = ["It doesn't fit my life", "I can't do this one", "I already do this", "Not where I'm at right now"];
    const nv = by("card_never"), undone = by("card_never_undo").length, per = {};
    nv.forEach((e) => { const c = (per[e.val.id] = per[e.val.id] || [0, 0, 0, 0]); c[e.val.r]++; });
    const top = Object.entries(per).filter(([id]) => +id > 0).map(([id, c]) => [+id, c, c.reduce((a, b) => a + b, 0)]).sort((a, b) => b[2] - a[2]);
    html += sec("Which cards are \"Not for me\"?", "\"Not for me\" sits beside \"Draw again\" in the morning hand: pick a card, then a reason, and it's never dealt to that person again (\"Not where I'm at right now\" rests it for 8 weeks). Only the card number and the reason are sent.",
      nv.length || by("nfm_open").length ? bars([["Opened \"Not for me\"", by("nfm_open").length], ["Picked a reason", nv.length], ["Pressed Undo", undone], ["Tapped the rest day moon", by("rest_ask").length], ["Then made it a rest day", by("card_rest").length]], Math.max(1, by("nfm_open").length, by("rest_ask").length)) +
        `<p class="note">Why:</p>` + bars(NFM.map((w, i) => [w, nv.filter((e) => e.val.r === i).length]), Math.max(1, nv.length)) +
        (top.length ? `<div class="items">${top.slice(0, 25).map(([id, c, n]) => item(name(id), NFM.map((w, i) => c[i] ? `${w} ${c[i]}` : "").filter(Boolean).join(" · "), n > 1 ? `${n} people` : "1 person", true)).join("")}</div>` : "")
      : `<p class="sub">Nobody has said a card is not for them yet.</p>`,
      "a card that several people say doesn't fit their life, or that they can't do, is a split the pretend people may have missed: rewrite it or give it a label for About you. Lots of \"I already do this\" means the card is too easy for that mindset.");
  }

  // The feeling first (alex 2026-12-02): giving the feeling back, never a number.
  {
    const ts = by("tonight_seen"), hd = by("hand_dot"), hp = by("hand_dot_pick"), nf = by("now_face"), faced = nf.filter((e) => e.val !== "skip");
    const FW = ["Hard", "Low", "Okay", "Good", "Great"];
    html += sec("Does giving the feeling back help?", "Daydeck gives back how a card felt, in words, at the moments it can change something: a screen at the end of the evening (before and after, or \"it's happened before\" on other nights), a green dot on hand cards that lifted them last time, \"Calmer, like last time.\" as they pick a feeling, and last time's memory on the kept card (\"How are you right now?\" was taken out on 4 Dec). Only which screen, how many dots, card numbers and the face picked are sent.",
      ts.length || hd.length || nf.length ? bars([["Saw before and after tonight", ts.filter((e) => e.val === "a1").length], ["Saw \"it's happened before\" tonight", ts.filter((e) => e.val === "a3").length], ["Hands with a green dot", hd.length], ["Kept a card with a green dot", hp.length], ["Saw the echo while picking a feeling", by("echo_seen").length], ["Saw last time's memory on the kept card", by("kept_memory").length], ["Tapped how they are right now", faced.length], ["Left how they are right now", nf.length - faced.length]]) +
        (hd.length ? `<p class="note">A dotted card was kept in ${Math.round(100 * hp.length / hd.length)}% of hands that had one. By chance it would be about ${Math.round(100 * hd.reduce((a, e) => a + e.val, 0) / hd.length / 3)}%.</p>` : "") +
        (faced.length ? `<p class="note">How they were right now:</p>` + bars(FW.map((w, i) => [w, faced.filter((e) => e.val === i).length]), Math.max(1, faced.length)) : "")
      : `<p class="sub">Nothing given back yet.</p>`,
      "dotted cards kept well above chance means the feeling pulls people back to what helped. If the face is mostly left, the evening's before and after leans on how rested they were instead.");
  }
  // The week's focus (alex 2026-12-03): picked in setup, asked once of people already using Daydeck, kept or changed after the Sunday recap.
  {
    const fs = by("focus_seen"), fp = by("focus_pick"), fl = by("focus_later"), land = by("fan_land"), bx = by("fan_box");
    const of = (list, v) => list.filter((e) => e.val === v || (e.val && e.val.f === v)).length;
    html += sec("Do people use the week's focus?", "Each week people pick a focus (one of their pillars and where they're at with it); two of their three morning cards are for it, and home shows a fan of the week's cards. Done cards fly into the fan, then a box shows what they did and asks for a photo. Only which screen, the pillar, whether a second focus was picked and counts are sent.",
      fs.length || land.length ? bars([["Asked in setup", of(fs, "setup")], ["Asked on home", of(fs, "ask")], ["Asked after the recap", of(fs, "recap")], ["Picked a focus", fp.length], ["Picked a second one too", fp.filter((e) => e.val && e.val.two).length], ["Kept the same focus after the recap", fp.filter((e) => e.val && e.val.f === "recap" && e.val.keep).length], ["Changed it after the recap", fp.filter((e) => e.val && e.val.f === "recap" && !e.val.keep).length], ["Closed it without picking", fl.length], ["Cards flown into the fan", land.length], ["Weeks reaching 4 cards", land.filter((e) => e.val && e.val.n === 4).length], ["Box: what they did", bx.filter((e) => e.val === "1b").length], ["Box: the line through time", bx.filter((e) => e.val === "d").length], ["Tapped the box's camera", by("fan_box_cam").length], ["Opened a photo from the box", by("fan_box_photo").length], ["Opened a photo from the fan", by("fan_photo").length]]) +
        (fp.length ? `<p class="note">Focus pillars picked:</p>` + bars([...new Set(fp.map((e) => e.val && e.val.p).filter(Boolean))].map((p) => [p, fp.filter((e) => e.val && e.val.p === p).length]), Math.max(1, fp.length)) : "")
      : `<p class="sub">No focus picked yet.</p>`,
      "if most people pick a focus and keep it after the recap, it's giving the week a shape. If many close it without picking, the ask comes at the wrong moment or the choices don't fit.");
  }
  // Days the card wasn't done (alex 2026-12-02): something still given back, from their own past days.
  {
    const ts = by("tonight_seen"), hl = by("helped"), ml = by("am_feel_line"), rc = by("rough_card"), rp = by("rough_pick");
    const n = (v) => ts.filter((e) => e.val === v).length;
    html += sec("Do days without the card still give something back?", "On an evening the card wasn't done, a low day ends on \"You've had days like this before.\" or \"On a day like this, this still helped.\" (taking turns), and a good day asks \"Anything that helped?\" (at most twice a week). The morning check-in adds a line under How rested when their past mornings make it true, and after a rough night or a low evening one hand card can be one that helped on a harder day. Only which screen, how many things were tapped, which morning line and card numbers are sent, never the words.",
      n("n2") || n("n3") || n("n7") || ml.length || rc.length ? bars([["Low evening: days like this before", n("n2")], ["Low evening: what still helped", n("n3")], ["Good evening: asked what helped", n("n7")], ["Tapped at least one thing that helped", hl.filter((e) => e.val > 0).length], ["Morning line after a rough night", ml.filter((e) => e.val === "rough").length], ["Morning line after a rested night", ml.filter((e) => e.val === "rested").length], ["Hands with a card that helped on a rough day", rc.length], ["Kept that card", rp.length]]) +
        (rc.length ? `<p class="note">That card was kept in ${Math.round(100 * rp.length / rc.length)}% of hands that had it. By chance it would be about 33%.</p>` : "")
      : `<p class="sub">Nothing given back on a day without the card yet.</p>`,
      "if people who skip the card still come back for End your day, these screens are doing their job. If \"Anything that helped?\" is mostly left empty, the low-day screens will rarely have words to show; ask fewer times or with different choices.");
  }

  html += sec("Which cards need a look?", "How the daily card draw goes, and which cards people pass over, don't get to, or mark as needing work. Only card numbers are sent; the words come from the app's own list.",
    draws ? bars([["Mornings with a draw", draws], ["Drew again", by("card_redraw").length], ["Kept a card", by("card_keep").length], ["Made it smaller", by("card_smaller").length], ["Saved for later", by("card_save").length], ["Rest days", by("card_rest").length], ["Said \"Not now\"", by("card_later").length], ["Tapped \"I did it\" on home", by("card_did").length], ["Took \"I did it\" back", by("card_undo").length], ["Said how it felt right after \"I did it\"", by("card_felt").filter((e) => e.val && e.val.home).length], ["Said \"Not now\" to how it felt", by("card_felt_later").length], ["Turned the card by hand", by("card_spin").length]], draws) +
      `<p class="note">How it went, in the evening:</p>` + bars(HOW.map((w, i) => [w, howAll[i]])) +
      (feltAll.some(Boolean) ? `<p class="note">How doing it felt (pick any, from 17 Nov):</p>` + bars(FELT.map((w, i) => [w, feltAll[i]]).sort((a, b) => b[1] - a[1])) : "") +
      (look.length ? `<div class="items">${look.slice(0, 25).map(([id, c]) => item(name(id), `Drawn ${c.drawn} · kept ${c.kept} · didn't get to it ${c.how[0]} · drained ${c.how[1]} · loved ${c.how[4]} · fits ${c.up}, doesn't fit ${c.down}${c.downM && c.downM.size ? ` (for: ${[...c.downM].join(", ")})` : ""}`, c.down ? "Doesn't fit" : "Watch", true)).join("")}</div>` : `<p class="sub">No card stands out as a problem yet.</p>`) +
      (Object.keys(misfit).length ? `<p class="note">"Doesn't fit" by pillar and mindset:</p>` + bars(Object.entries(misfit).sort((a, b) => b[1] - a[1]).slice(0, 12)) : "")
    : `<p class="sub">No cards drawn yet.</p>`,
    "thumbs ask testers whether a card fits their pillar and where they're at with it, not whether the card is good. A card that doesn't fit may belong under a different mindset. Cards with thumbs down, or often \"Didn't get to it\" or \"Drained\", are the first to rewrite or cut. Lots of \"Drew again\" means the first three often don't fit.");
  // Card thumbs: every rated card (not only the problem ones), by pillar then mindset, with filters (alex 2026-11-17)
  // Cards people make themselves in the evening (from 17 Nov): pillar, feelings and the deck switch. Never their words.
  { const made = by("own_card"), opened = by("own_open").length, byP = {}, felt = FELT.map(() => 0);
    made.forEach((e) => { const p = e.val.p === "own" ? "A pillar of their own" : e.val.p; byP[p] = (byP[p] || 0) + 1; e.val.f.forEach((i) => felt[i]++); });
    html += sec("Cards people make", "In the evening, people can make a card for something else they did that went well. Only the pillar and the feelings they tap are sent, never what they wrote.",
      made.length || opened ? bars([["Started making a card", opened], ["Kept a card", made.length], ["Added it to their deck", made.filter((e) => e.val.deck).length]], Math.max(opened, made.length)) +
        (made.length ? `<p class="note">Which pillar:</p>` + bars(Object.entries(byP).sort((a, b) => b[1] - a[1])) : "") +
        (felt.some(Boolean) ? `<p class="note">How it felt:</p>` + bars(FELT.map((w, i) => [w, felt[i]]).filter((r) => r[1]).sort((a, b) => b[1] - a[1])) : "")
      : `<p class="sub">No one has made a card yet.</p>`,
      "If people make lots of cards for one pillar, the deck may be missing cards they'd like there."); }
  // The card library (alex 2026-11-18): cards people chose to show to everyone wait here for alex's Yes or No.
  // The waiting list comes straight from the service (libraryView), not from tester data.
// Reports (social step 5): what friends reported, for alex to look at. Typed words only ever go on the page as text.
  html += reportsSec();
  html += sec("Cards waiting for you", "Cards people chose to show to everyone. Fix the words if you need to, then say Yes or No. Only Yes cards are ever shown, and the maker only hears back on a Yes.",
    `<details class="rules"><summary>Your rules for checking</summary><p class="note"><b>Say No if the card:</b> is rude, cruel, sexual, or mentions drugs or getting drunk · could hurt someone (risky stunts, extreme fasting, pushing past pain) · mentions calories, weight, or good and bad food · names a real person, phone number, address, @handle or website · is an ad or tells you to buy something · is a joke or nonsense, not something you could do · talks about self-harm or suicide (never public).</p><p class="note"><b>Fix and say Yes if:</b> it has spelling or grammar slips · it's too long (trim to one clear action). Things like a partner, a car or a coffee are fine; a trip overseas isn't.</p></details><div id="libq"><p class="sub">Loading…</p></div>`, "");
  { const opens = by("lib_open").length, views = by("lib_view").length, adds = by("lib_add"), shares = by("lib_share"), ups = by("lib_up").length, removes = by("lib_remove").length;
    const addP = {}; adds.forEach((e) => { const p = e.val && e.val.p; if (typeof p === "string" && p.length < 30) addP[p] = (addP[p] || 0) + 1; });
    html += sec("How the card library is used", "From testers only: opening Cards, looking at a card, adding it, sharing their own, and thumbs up. Never what anyone wrote.",
      opens ? bars([["Opened Cards", opens], ["Looked at a library card", views], ["Added one to their deck", adds.length], ["Took one back out", removes], ["Shared a card they made", shares.length], ["Gave a thumbs up", ups]], Math.max(opens, views)) +
        (adds.length ? `<p class="note">Cards added, by pillar:</p>` + bars(Object.entries(addP).sort((a, b) => b[1] - a[1])) : "")
      : `<p class="sub">No tester has opened Cards yet.</p>`,
      "lots of looking but little adding means the library cards don't fit yet; shared cards show which pillars people feel the deck is missing."); }
  html += sec("Card thumbs", "Every card a tester has rated: does it fit their pillar and where they're at with it? Tap a pillar to see only its cards.", `<div id="thumbs"></div>`,
    "a thumbs down asks \"does this fit me\", not \"is this a good card\". A card that doesn't fit may belong under a different mindset.");
  // Setup: choosing pillars and where you're at
  const pStart = by("pick_start").filter((e) => e.val === "setup"), pDone = by("pick_done").filter((e) => e.val && e.val.first);
  const pQuit = {}; by("pick_quit").forEach((e) => { const k = String(e.val).startsWith("mindset_") ? "On a pillar's question" : "Choosing pillars"; pQuit[k] = (pQuit[k] || 0) + 1; });
  const pSecs = median(pDone.map((e) => e.val.secs).filter(Number.isFinite));
  html += sec("How does setup go?", "Getting started: choosing 3 to 5 pillars, and where they are with each on a card (one screen since 29 Nov 2026). How many finish, where people stop, and how long it takes.",
    pStart.length ? bars([["Started", 100], ["Chose their pillars", pct(new Set(by("pick_pillars").map((e) => e.code)).size, new Set(pStart.map((e) => e.code)).size)], ["Finished", pct(new Set(pDone.map((e) => e.code)).size, new Set(pStart.map((e) => e.code)).size)]], 100, "%") +
      `<p class="note">A usual setup took ${pSecs == null ? "–" : pSecs + " seconds"}. Stopped part way: ${Object.entries(pQuit).map(([k, n]) => `${esc(k)} ${n}`).join(", ") || "nobody"}. Changed pillars later in Settings: ${by("pick_done").filter((e) => e.val && !e.val.first).length} times.</p>`
    : `<p class="sub">Nobody has started yet.</p>`,
    "if lots of people stop on the pillar screen, there may be too many to choose from. Over two minutes means it feels like homework.");

  // First-time setup (alex 2026-11-26, js/setup.js). Only people who said Share on its last question are here, so it
  // shows how setup went for them: the path they took, the account, the notification switches, and how long it took.
  { const ev = by("setup").map((e) => e.val), n = ev.length, c = (f) => ev.filter(f).length, nn = ev.filter((v) => v.n);
    const secs = median(ev.map((v) => v.secs).filter(Number.isFinite));
    html += sec("How does the new setup go?", "From the welcome to Your deck is ready (26 Nov 2026 on). Only testers who said Share at its end, so everyone here finished it.",
      n ? bars([["Came from Safari (Add to Home Screen first)", c((v) => v.hs === 1)], ["I already have an account", c((v) => v.path === "returning")], ["Made an account", c((v) => v.acct === "new")], ["Back into their account", c((v) => v.acct === "back_in")], ["Without an account", c((v) => v.acct === "without")]], n) +
        (nn.length ? `<p class="note">Notifications screen:</p>` + bars([["Pressed Turn on", nn.filter((v) => v.n.y >= 0).length], ["The phone allowed them", nn.filter((v) => v.n.y === 1).length], ["Kept Start your day on", nn.filter((v) => v.n.a === 1).length], ["Kept End your day on", nn.filter((v) => v.n.p === 1).length], ["Kept Today's card on", nn.filter((v) => v.n.c === 1).length], ["Kept Social on (with an account)", nn.filter((v) => v.n.s === 1).length]], nn.length) : "") +
        // Day one by the time setup finished (js/firstday.js, alex 2026-11-28): sleep check-in only before 10am, no card after 8pm.
        (by("first_window").length ? `<p class="note">When their first day began:</p>` + bars([["Before 10am (the full morning)", by("first_window").filter((e) => e.val === "am").length], ["10am to 8pm (straight to the card)", by("first_window").filter((e) => e.val === "day").length], ["After 8pm (first card the next morning)", by("first_window").filter((e) => e.val === "late").length]], by("first_window").length) : "") +
        `<p class="note">A usual setup took ${secs == null ? "–" : secs + " seconds"}. Added a name friends see: ${by("signup_shown_name").filter((e) => e.val === 1).length} of ${by("signup_shown_name").length}. Tapped to skip the deck dealing: ${by("deck_skip").length} of ${by("setup_done").filter((e) => e.val === "deck").length}.</p>`
      : `<p class="sub">Nobody has been through the new setup yet.</p>`,
      "lots pressing Not now on notifications means the screen doesn't show why they help; over three minutes means setup feels long."); }

  // Day one, shown by doing (js/guide.js, alex 2026-11-29): when someone pauses at a step, the next thing to tap breathes.
  // One record each time a light ends: tapped the lit thing, tapped somewhere else, or (Add a photo) it stopped by itself.
  { const ev = by("guide").map((e) => e.val || {}), names = [["start", "Start your day / Draw your card"], ["flip", "Turn a card over"], ["keep", "Keep this one"], ["when", "The time on the kept card"], ["kept", "Done on the kept card"], ["did", "I did it"], ["felt", "Done after how it felt"], ["photo", "Add a photo"], ["end", "End your day"], ["days", "The Your days row"], ["days_why", "Day one bubble in Your days"], ["slide", "End your day's slider (sways)"], ["tonight", "\"This comes back\" bubble at night"], ["own", "Make my own card"], ["sleep", "Going to sleep"]];
    const SHOWN = ["Day one bubble in Your days", "End your day's slider (sways)", "\"This comes back\" bubble at night"];
    const rows = names.map(([id, label]) => { const x = ev.filter((v) => v.s === id); return [label, x.length, x.filter((v) => v.a === "tap").length]; });
    html += sec("Do the day-one lights help?", "New people only, in their first week. A light shows only when someone stops at a step for a moment. Shown, then how many tapped the lit thing (the rest tapped elsewhere or let it stop).",
      ev.length ? bars(rows.filter((r) => r[1]).map(([l, n, t]) => [SHOWN.includes(l) ? `${l}: shown ${n}` : `${l}: ${t} of ${n} tapped it`, n]), Math.max(...rows.map((r) => r[1])))
      : `<p class="sub">No lights shown yet.</p>`,
      "a step that lights for most people is a step that isn't clear on its own; lights tapped elsewhere mean the light pointed at the wrong thing."); }

  // Accounts (alex 2026-11-20): the sign-up screens. Only steps and choices; never an email, username or code.
  { const people = (n, f = () => true) => new Set(by(n).filter(f).map((e) => e.code)).size;
    const opened = people("signup_open");
    const steps = [["Saw Keep your days safe", opened], ["Got a code", people("signup_step", (e) => e.val === "code")],
      ["Picked a username", people("signup_step", (e) => e.val === "faceid" || e.val === "name")], ["Made an account", people("signup_done", (e) => e.val === "new")]];
    const face = {}; by("signup_faceid").forEach((e) => (face[e.val] = (face[e.val] || 0) + 1));
    const errs = {}; by("signup_error").forEach((e) => { if (typeof e.val === "string" && e.val.length < 30) errs[e.val] = (errs[e.val] || 0) + 1; });
    const pics = {}; by("avatar").forEach((e) => { if (typeof e.val === "string" && e.val.length < 20) pics[e.val] = (pics[e.val] || 0) + 1; });
    html += sec("How does signing up go?", "The sign-up screens (test mode only for now): email, code, username (Face ID taken out 26 Nov 2026; older Face ID numbers below are from before). How far people get, who carries on without an account, and which pictures they pick. Never anyone's email, username or code.",
      opened ? bars(steps, opened) +
        `<p class="note">Carried on without an account: ${people("signup_without", (e) => e.val === "yes")}. Got back into an account they already had: ${people("signup_done", (e) => e.val === "back_in")}. Face ID: added ${face.yes || 0}, not now ${face.not_now || 0}, stopped part way ${face.stopped || 0}. Signed in with Face ID later: ${by("signin").filter((e) => e.val === "ok").length}. Signed out: ${by("signout").length}. Deleted their account: ${by("account_delete").length}.</p>` +
        `<p class="note">Things that went wrong: ${Object.entries(errs).map(([k, n]) => `${esc(k)} ${n}`).join(", ") || "nothing"}.</p>` +
        `<p class="note">Backups: first ones ${by("sync").filter((e) => e.val === "first").length}, since then ${by("sync").filter((e) => e.val === "ok").length}, changes brought in from another phone ${by("sync_in").length}, phones emptied and signed out (backup kept) ${by("sync").filter((e) => e.val === "cleared").length}. Problems: ${(() => { const c = {}; by("sync_error").forEach((e) => { if (typeof e.val === "string" && e.val.length < 30) c[e.val] = (c[e.val] || 0) + 1; }); return Object.entries(c).map(([k, n]) => `${esc(k)} ${n}`).join(", ") || "none"; })()}.</p>` +
        (Object.keys(pics).length ? `<p class="note">Pictures picked:</p>` + bars(Object.entries(pics).sort((a, b) => b[1] - a[1])) : "")
      : `<p class="sub">Nobody has seen the sign-up yet.</p>`,
      "lots stopping at the code means emails are slow or landing in junk; lots choosing \"without an account\" means the first screen doesn't explain why it helps."); }

  // The glass pill (social stage 1, alex 2026-11-20): which tabs people open. Test mode only for now.
  { const t = {}; by("tab").forEach((e) => { if (["today","friends","you"].includes(e.val)) t[e.val] = (t[e.val] || 0) + 1; });
    const n = Object.values(t).reduce((a, b) => a + b, 0);
    html += sec("How do people get around?", "Taps on the glass pill's tabs: Today, Friends and You (test mode only while friends are being built).",
      n ? bars([["Today", t.today || 0], ["Friends", t.friends || 0], ["You", t.you || 0]], n) : `<p class="sub">Nobody has used the pill yet.</p>`,
      "lots of Friends taps means people want it; very few means it can wait."); }
  // Photo backup: how many photos went up, who turned it off, and any limits reached.
  { const up = by("photo_backed").length, offs = by("photo_backup").filter((e) => e.val === "off").length, ons = by("photo_backup").filter((e) => e.val === "on").length, waits = by("photo_backup_wait");
    html += sec("Is photo backup working?", "Photos backed up to people's accounts (privately; you never see them), and anyone who turned it off.",
      `<p class="note">${up} photos backed up. Turned off: ${offs} (turned back on: ${ons}). Saw the one-time note: ${by("photo_backup_note").length}. Limits reached: ${waits.length ? waits.map((e) => e.val.replace("_", " ")).join(", ") : "none"}.</p>`,
      "lots of people turning it off means the note or the reason isn't landing; \"photos full\" means it's time to raise the 50 GB ceiling."); }
  // Friends (social step 2): what people do, never who or what they typed.
  { const f = {}; by("friend").forEach((e) => (f[e.val] = (f[e.val] || 0) + 1));
    const who = (n) => new Set(by(n).map((e) => e.code)).size;
    const adults = who("friends_adult"), askers = new Set(by("friend").filter((e) => ["ask", "invite", "accept"].includes(e.val)).map((e) => e.code)).size;
    const prof = {}; by("profile").forEach((e) => (prof[e.code] = e.val)); const P = Object.values(prof);
    const quiet = {}; by("friend_set").forEach((e) => { for (const [k, v] of Object.entries(e.val || {})) if (v === 0) quiet[k] = (quiet[k] || 0) + 1; });
    html += sec("Do people add friends?", "Friends opens at level 4. Only what people do is counted: never names, usernames or what they type.",
      adults ? bars([["Requests sent", f.ask || 0], ["Accepted", f.accept || 0], ["Not now", f.decline || 0], ["Invite links shared", f.invite || 0], ["Invite links opened", f.join || 0], ["Removed a friend", f.remove || 0], ["Blocked someone", f.block || 0]]) +
        `<p class="note">${adults} ticked "I'm 18 or over"; ${askers} have reached out to someone. Profiles edited: ${P.length} (${P.filter((v) => v.name).length} with a name, ${P.filter((v) => v.season).length} with a This season line). Turned requests off: ${quiet.requests || 0}. Hid their friends: ${quiet.count || 0}. Opened "Friends you both have": ${by("common_open").length}.</p>`
        + (() => { const seen = who("pymk_seen"), adds = by("pymk_add"), hides = by("pymk_hide"), mk = (l) => l.filter((e) => e.val.m).length;
          return `<p class="note">People you may know: seen by ${seen} (${by("pymk_seen").filter((e) => e.val.m).length} times as just alex). Added from it: ${adds.length} (${mk(adds)} of them alex). Hidden with ×: ${hides.length} (${mk(hides)} of them alex).</p>`; })()
        + (() => { const n = (name, v) => by(name).filter((e) => v == null || e.val === v).length;
          return `<p class="note">Day 2's "Add a friend" sheet: seen ${n("pal_sheet", "seen")}, Invite a friend ${n("pal_sheet", "invite")}, Add by username ${n("pal_sheet", "username")}, Not now ${n("pal_sheet", "later")}. The quiet row under the card: seen ${n("pal_row", "seen")} times, tapped ${n("pal_row", "tap")}, swiped away ${n("pal_row", "away")}. "Send the invite" under an invite card: message sent ${by("invite_card").filter((e) => e.val.s === 1).length}, closed ${by("invite_card").filter((e) => e.val.s === 0).length}, opened "Invite friends on Daydeck" ${by("invite_card").filter((e) => e.val.s === 2).length}.</p>`; })()
        + `<p class="note">Friend boxes (someone new came through a link and did their first card): arrived ${by("fbox_got").length}, opened ${by("fbox_open").length}, by ${who("fbox_open")} testers.</p>`
        : `<p class="sub">Nobody has opened Friends yet.</p>`,
      "lots of ticks but few requests means adding friends is too hard, or people aren't sure who to add. Blocks are worth a look if they climb."); }
  // Moments (social step 3): what kind of thing, and whether words or a mood came with it. Never the words.
  { const sh = by("share"), opens = by("share_open"), n = sh.length;
    const k = {}; sh.forEach((e) => (k[e.val.kind] = (k[e.val.kind] || 0) + 1));
    const pct = (f) => (n ? Math.round(100 * sh.filter(f).length / n) + "%" : "–");
    const sees = by("see").filter((e) => e.val === 1).length, from = (w) => opens.filter((e) => e.val === w).length;
    html += sec("Do people share moments?", "Shares from Share a moment (in the pill), Share with friends (under a done card) and Share to profile (at the end of the weekly recap). Only what kind of thing was shared, never the words.",
      opens.length ? bars([["Their photo", k.photo || 0], ["Their card", k.card || 0], ["A card they made", k.own || 0], ["A rest day", k.rest || 0], ["Their week's card (from the recap)", k.week || 0], ["A card's photos together (a card done over several days)", k.photos || 0]], n || 1) +
        `<p class="note">Opened ${opens.length} times (${from("pill")} from the pill, ${from("home")} from under the card); shared ${n} (${opens.length ? Math.round(100 * n / opens.length) : 0}% of opens). With a caption: ${pct((e) => e.val.cap)}. With how the day felt: ${pct((e) => e.val.mood)}. From an earlier day: ${pct((e) => e.val.ago > 0)}. "I see you" said ${sees} times (${by("see_double").length} by double-tapping a photo; taken back ${by("see").filter((e) => e.val === 0).length}). Who said it opened: ${by("seen_by").filter((e) => e.val === "own").length} on their own moments, ${by("seen_by").filter((e) => e.val === "theirs").length} on friends'. Moments removed: ${by("unshare").length}. Friends' moments hidden: ${by("hide").length}. Grids opened: ${by("grid_open").length}. Friends list opened: ${by("friends_list").length}. Photos shared with their card on them: ${sh.filter((e) => e.val.card === 1).length} (left off: ${sh.filter((e) => e.val.card === 0).length}). Tapped to read a whole card on a photo: ${by("photo_card").length}. Photos pinched to zoom: ${by("photo_zoom").length}. Card on a shared photo: top ${sh.filter((e) => e.val.pos === "t").length}, bottom ${sh.filter((e) => e.val.pos === "b").length}, off ${sh.filter((e) => e.val.pos === "o").length}. Photos moved or zoomed before sharing: ${sh.filter((e) => e.val.crop === 1).length} (Adjust opened ${by("photo_adjust_open").length} times). Photos replaced: ${by("photo_replace").length}. Shared with everyone by @alex: ${sh.filter((e) => e.val.aud === 1).length} (changed later: ${by("moment_aud").filter((e) => e.val === 1).length} to everyone, ${by("moment_aud").filter((e) => e.val === 0).length} to friends only; Everyone tab on @alex's profile opened ${by("prof_tab").filter((e) => e.val === 1).length} times). Moments edited: ${by("moment_edit").length} (Edit opened ${by("edit_open").length} times; caption changed ${by("moment_edit").filter((e) => e.val.cap === 1).length}, photo replaced ${by("moment_edit").filter((e) => e.val.rep === 1).length}). A card's photos shared together: ${(k.photos || 0)} (photos in each, usually ${(() => { const v = sh.filter((e) => e.val.kind === "photos").map((e) => e.val.n || 1).sort((x, y) => x - y); return v.length ? v[Math.floor(v.length / 2)] : "–"; })()}; swiped past the first: ${by("set_swipe").filter((e) => e.val === 1).length} on friends' moments). Cards shared, by look: ${Object.entries(sh.filter((e) => e.val.look).reduce((o, e) => ((o[e.val.look] = (o[e.val.look] || 0) + 1), o), {})).map(([k, n]) => `${k} ${n}`).join(", ") || "none yet"}.</p>`
        : `<p class="sub">Nobody has shared a moment yet.</p>`,
      "many opens but few shares means the share screen asks too much; lots of hides means feeds feel noisy."); }
  // Comments (alex 2026-11-26): only that comments were opened, written, deleted or reported, never the words.
  { const opens = by("comment_open"), cs = by("comment"), from = (w) => opens.filter((e) => e.val === w).length, un = by("uncomment");
    const reps = by("report").filter((e) => e.val.kind === "comment").length;
    html += sec("Do people comment?", "Comments on friends' moments: opened from the speech bubble, the latest comment under a post, or the bell, plus replies and suns on comments. Only that it happened, never the words.",
      opens.length ? bars([["Opened from the speech bubble", from("button")], ["Opened from a comment under a post", from("feed")], ["Opened from the bell", from("bell")]], opens.length) +
        `<p class="note">Comments written: ${cs.length} (${cs.filter((e) => e.val.own === 1).length} on their own moment; ${cs.filter((e) => e.val.reply === 1).length} were replies to a comment). Suns ("I see you") on comments: ${by("csee").filter((e) => e.val === 1).length} said, ${by("csee").filter((e) => e.val === 0).length} taken back. Deleted their own: ${un.filter((e) => e.val === "own").length}. Removed someone else's from their moment: ${un.filter((e) => e.val === "theirs").length}. Comments reported: ${reps}.</p>`
        : `<p class="sub">Nobody has opened comments yet.</p>`,
      "lots of opens but few comments means people read but don't feel like writing; removals or reports mean comments may not feel safe."); }
  // Friend notifications and the number on the icon (alex 2026-11-25): only choices and counts, never names.
  { const fp = (v) => new Set(by("friend_pings").filter((e) => e.val === v).map((e) => e.code)).size, who = (n) => new Set(by(n).map((e) => e.code)).size;
    const b = by("badge").map((e) => e.val), mid = b.length ? b.slice().sort((x, y) => x - y)[Math.floor(b.length / 2)] : 0;
    html += sec("Do friend notifications help?", "Friend notifications start on (since 26 Nov 2026; before that people turned them on from the bell page or Settings). Who changed them, and how big the number on the Daydeck icon gets. Never whose names were in them.",
      by("friend_pings").length || b.length ? bars([["Turned it on from the bell page", fp("on_bell")], ["Turned it on in Settings", fp("on_settings")], ["Said not now", fp("later")], ["Turned it off", fp("off")], ["Opened Daydeck from one", who("friend_ping_open")]]) +
        `<p class="note">The number on the icon was shown ${b.length} times (to ${who("badge")} testers); usually ${mid}${b.some((x) => x >= 10) ? ", sometimes 10 or more" : ""}.</p>`
        : `<p class="sub">Nobody has been offered friend notifications yet.</p>`,
      "lots of 'not now' is fine. If people turn it on and then off, the pings may feel like too much. A number that's often big may feel like homework."); }

  // Which pillars and mindsets
  const lastPick = {}; by("pick_pillars").forEach((e) => (lastPick[e.code] = e.val || []));
  const pc = {}; Object.values(lastPick).forEach((l) => l.forEach((n) => (pc[n] = (pc[n] || 0) + 1)));
  const mc = {}, other = {}, kinds = {}; const lastM = {};
  by("pick_mindset").forEach((e) => { if (e.val && e.val.p && e.val.p !== "Own") lastM[e.code + "|" + e.val.p] = e.val; });
  Object.values(lastM).forEach((v) => { (v.m || []).forEach((m) => (mc[v.p + " · " + m] = (mc[v.p + " · " + m] || 0) + 1)); if (v.other) other[v.p] = (other[v.p] || 0) + 1; if (v.kind) kinds[v.kind] = (kinds[v.kind] || 0) + 1; });
  // Outdoors, Learn, Give, Food and Money are set aside for now (alex 2026-11-19); they show only if someone picked them before.
  const PILL = ["Friends", "Family", "Love", "Community", "Move", "Rest", "Work and study", "Play and create", "Meaning", "Self", "Own"]
    .concat(["Outdoors", "Learn", "Give", "Food", "Money"].filter((n) => pc[n]));
  const N = Object.keys(lastPick).length;
  html += sec("Which pillars and mindsets do people choose?", `Each tester's latest choice (${N} so far). "Own" is a pillar they named themselves; the name is never sent.`,
    N ? bars(PILL.map((n) => [n === "Own" ? "Their own pillar" : n, pc[n] || 0]).sort((a, b) => b[1] - a[1]), N) +
      `<details><summary class="note" style="cursor:pointer;min-height:44px;display:flex;align-items:center">Show where people are at, per pillar</summary>${bars(Object.entries(mc).sort((a, b) => b[1] - a[1]))}</details>
       <p class="note">"Something else" picked (before it was taken out on 20 Nov): ${Object.entries(other).map(([k, n]) => `${esc(k)} ${n}`).join(", ") || "never"}. Kinds of moving: ${Object.entries(kinds).map(([k, n]) => `${esc(k)} ${n}`).join(", ") || "none picked"}.</p>`
    : `<p class="sub">Nobody has chosen pillars yet.</p>`,
    "pillars nobody picks can be cut or merged.");
  // Pillars and mindsets were reworked on 20 Nov: people with old answers are asked once to pick again.
  { const shown = new Set(by("repick_shown").map((e) => e.code)).size, again = new Set(by("repick").filter((e) => e.val === "pick").map((e) => e.code)).size,
      later = new Set(by("repick").filter((e) => e.val === "later").map((e) => e.code)).size, lost = by("repick_shown").filter((e) => e.val && e.val.gone > 0).length;
    html += sec("Picking again after the rework", "On 20 Nov the pillars and where-you're-at answers changed. Testers with old answers are asked once to pick again.",
      shown ? `<p class="note">Asked: ${shown}. Picked again: ${again}. Said not now: ${later}. Had a pillar that's now set aside: ${lost}.</p>` : `<p class="sub">Nobody has been asked yet.</p>`,
      "lots of \"not now\" means the screen feels like a chore; check their decks still have enough cards."); }
  // Levels (from 17 Nov): each level reached, and the level a tester started at (people from before levels start higher).
  // Everyone went back to level 1 on 18 Nov (level_reset): only levels after a tester's reset count.
  { const top = {}, reach = {}, resetAt = {};
    by("level_reset").forEach((e) => (resetAt[e.code] = Math.max(resetAt[e.code] || 0, e.t)));
    by("level_reset").forEach((e) => (top[e.code] = top[e.code] || 1));
    by("level_start").concat(by("level")).filter((e) => !resetAt[e.code] || e.t > resetAt[e.code]).forEach((e) => { if (Number.isInteger(e.val)) top[e.code] = Math.max(top[e.code] || 1, e.val); });
    by("level").filter((e) => !resetAt[e.code] || e.t > resetAt[e.code]).forEach((e) => { const t = testers.find((x) => x.code === e.code), from = resetAt[e.code] || (t && t.joined); if (from && [2, 3, 5, 10].includes(e.val)) (reach[e.val] = reach[e.val] || []).push(Math.max(1, Math.round((e.t - from) / 864e5) + 1)); });
    const n = Object.keys(top).length, hist = {}; Object.values(top).forEach((l) => { const k = l >= 10 ? "Level 10 or more" : `Level ${l}`; hist[k] = (hist[k] || 0) + 1; });
    const day = (l) => { const m = median(reach[l] || []); return m == null ? "–" : `day ${m}`; };
    html += sec("How fast do people level up?", "Each tester's level now, and on which day after joining people usually reach a level. Each level brings a box.",
      n ? bars(Object.entries(hist).sort((a, b) => (parseInt(a[0].replace(/\D/g, "")) || 0) - (parseInt(b[0].replace(/\D/g, "")) || 0)), n) +
        `<p class="note">Usually reached: level 2 on ${day(2)}, level 3 on ${day(3)}, level 5 on ${day(5)}, level 10 on ${day(10)}. Planned for a usual week: level 2 on day 1, level 3 by day 3, level 5 by day 8, level 10 by day 28.</p>` +
        `<p class="note">New things opened by a level (testers who joined after 18 Nov): ${UNLOCK_NAMES.map(([id, nm]) => `${nm} ${new Set(by("unlock").filter((e) => e.val === id).map((e) => e.code)).size}`).join(", ")}. Your levels page opened ${by("levels_open").length} time${by("levels_open").length === 1 ? "" : "s"} by ${who("levels_open")} tester${who("levels_open") === 1 ? "" : "s"}. From the level-up card: opened straight away ${by("unlock_act").filter((e) => e.val && e.val.open === 1).length}, Later ${by("unlock_act").filter((e) => e.val && e.val.open === 0).length}. Tapped before it opened (the dashed ring): ${UNLOCK_NAMES.map(([id, nm]) => `${nm} ${by("locked_tap").filter((e) => e.val === id).length} by ${new Set(by("locked_tap").filter((e) => e.val === id).map((e) => e.code)).size}`).join(", ")}.</p>`
      : `<p class="sub">No levels yet. They start counting once a tester opens the new version.</p>`,
      "if people are much slower than planned, boxes feel far away and the points or the curve need easing; much faster and boxes lose their meaning."); }

  // Boxes (from 18 Nov): earned, seen, opened, kept for later, finished; which extras came and which got used.
  { const seen = who("box_seen"), opened = who("box_open"), fin = who("box_done"), later = by("box_later").length;
    const XN = { draw: "One more draw", rest: "A rest day", pick: "Pick my own", send: "Send a card" };
    const got = {}, used = {}; by("box_open").forEach((e) => e.val.x.forEach((x) => (got[x] = (got[x] || 0) + 1))); by("extra_use").forEach((e) => (used[e.val] = (used[e.val] || 0) + 1));
    const looks = {}; by("box_open").forEach((e) => { if (e.val.s) looks[e.val.s] = Math.max(looks[e.val.s] || 0, e.val.p); });
    html += sec("Do people open their boxes?", "Testers who saw a box, opened one and reached the end. Then which extras came out of boxes and how many got used.",
      seen || opened ? bars([["Saw a box", seen], ["Opened one", opened], ["Reached the end", fin]], Math.max(seen, opened)) +
        `<p class="note">Boxes opened: ${by("box_open").length}. Kept for later: ${later} times.</p>` +
        bars(Object.keys(XN).filter((k) => got[k]).map((k) => [`${XN[k]} came`, got[k]]), 0) +
        `<p class="note">Used: ${Object.keys(XN).filter((k) => used[k]).map((k) => `${XN[k]} ${used[k]}`).join(", ") || "none yet"}. Furthest into a look: ${Object.entries(looks).map(([k, n]) => `${esc(k)} ${n}`).join(", ") || "none yet"}.</p>`
      : `<p class="sub">No boxes yet. They come with each level from level 2.</p>`,
      "lots of boxes kept for later, or opened but never finished, means opening isn't wanted (or takes too long); extras that come but never get used can be swapped out."); }

  // Card looks (alex 2026-11-25): which look people pick to collect (in the first box, after one opens, or on the
  // shelf), how often they choose later, which looks open, and whether they put them on today's card.
  { const picks = by("look_pick"), seen = who("look_pick_seen");
    const names = { cherry: "Cherry Coquette", mono: "Mono", matcha: "Matcha", mushroom: "Shrooomy", pals: "Softies Social Club", chrome: "Chrome" };
    const count = (list) => { const o = {}; list.forEach((e) => { const k = e.val && e.val.l; if (k) o[k] = (o[k] || 0) + 1; }); return o; };
    const pk = count(picks), op = {}; by("look_open").forEach((e) => (op[e.val] = (op[e.val] || 0) + 1));
    const used = by("look_use").filter((e) => e.val && e.val.l !== "daydeck"), back = by("look_use").filter((e) => e.val && e.val.l === "daydeck").length;
    html += sec("Which looks do people collect?", "Which look testers pick to collect (first box, after a look opens, or on the Looks shelf), how often they choose later, which looks they open, and whether they put one on today's card.",
      seen || picks.length ? bars(Object.keys(names).filter((k) => pk[k]).map((k) => [`${names[k]} picked`, pk[k]]), 0) +
        `<p class="note">Saw the picker: ${seen} tester${seen === 1 ? "" : "s"}. Chose later: ${by("look_later").length} times. Picked from the first box ${picks.filter((e) => e.val.f === "first").length}, after a look opened ${picks.filter((e) => e.val.f === "next").length}, on the shelf ${picks.filter((e) => e.val.f === "shelf").length}.</p>` +
        `<p class="note">Opened: ${Object.entries(op).map(([k, n]) => `${esc(names[k] || k)} ${n}`).join(", ") || "none yet"}. Put on today's card: ${used.length} times (straight away ${used.filter((e) => e.val.f === "open").length}, from the shelf ${used.filter((e) => e.val.f === "shelf").length}); back to the Daydeck card ${back}. Not now when one opened: ${by("look_notnow").length}.</p>` +
        `<p class="note">Looked at up close: ${Object.entries(count(by("look_view").map((e) => ({ val: { l: e.val } })))).map(([k, n]) => `${esc(names[k] || k)} ${n}`).join(", ") || "none yet"}. Picked from up close ${picks.filter((e) => e.val.f === "view").length}, put on today's card from up close ${used.filter((e) => e.val.f === "view").length}.</p>`
      : `<p class="sub">No looks picked yet. The first box asks which one to collect.</p>`,
      "lots of choose later means picking feels like a chore at that moment; looks that open but never go on the card may not suit a daily card; one look picked far more than the rest says which kind of art people want next."); }

  // Weekly recap reminders (alex 2026-11-22): Sunday's heads-up ("Weekly recap tonight", before ending the day) and
  // Monday's catch-up ("Weekly recap ready", only if it's still waiting). Sent, tapped, and recaps opened from a tap.
  { const n = (what, k) => by("nudge_" + what).filter((e) => e.val === k).length;
    const sun = [n("sent", "recap-sun"), n("tap", "recap-sun")], mon = [n("sent", "recap-mon"), n("tap", "recap-mon")];
    html += sec("Do weekly recap reminders help?", "Sunday's reminder arrives at the evening nudge time (7pm if evenings are off) until the day is ended. Monday's arrives at the morning nudge time (8am if mornings are off), only if the recap is still waiting. How many were sent and tapped, and recaps opened straight from Monday's.",
      sun[0] || mon[0] ? `<p class="note">Sunday: Weekly recap tonight</p>${bars([["Sent", sun[0]], ["Tapped", sun[1]]], Math.max(1, sun[0]))}
        <p class="note">Monday: Weekly recap ready</p>${bars([["Sent", mon[0]], ["Tapped", mon[1]], ["Recap opened from it", by("wrap_from_nudge").length]], Math.max(1, mon[0]))}`
      : `<p class="sub">None sent yet. The first go out on a tester's first Sunday from day 7, if they have morning or evening nudges on.</p>`,
      "if many Monday reminders go out, people aren't ending Sunday, so Sunday's words or time need a rethink; if few are tapped, the reminders may be noise."); }

  // Weekly wrapped (from 17 Nov): ready vs opened vs finished, where people stop, the guess, what they keep, sharing.
  { const ready = who("wrap_ready"), opened = who("wrap_open"), fin = who("wrap_done");
    const quits = {}; by("wrap_quit").forEach((e) => (quits[e.val || "?"] = (quits[e.val || "?"] || 0) + 1));
    const SCR = { name: "1 Name of the week", best: "2 Guess your best day", find: "3 Something we noticed", works: "4 What works for you", next: "5 Shape next week", poster: "6 Your week on a card", share: "7 Share it" };
    const g = {}; by("wrap_guess").forEach((e) => (g[e.val] = (g[e.val] || 0) + 1));
    const keep = {}; by("wrap_keep").forEach((e) => String(e.val || "").split(",").filter(Boolean).forEach((k) => (keep[k] = (keep[k] || 0) + 1)));
    const KEEP = { nudge: "Wind-down nudge", more: "More cards from what worked", try: "Try a rarely drawn pillar", tiny: "Only tiny cards", rest: "A rest day midweek", same: "Keep it as it is" };
    const stops = {}; by("wrap_stop").forEach((e) => (stops[e.val] = (stops[e.val] || 0) + 1));
    const names = {}; by("wrap_name").forEach((e) => (names[e.val] = (names[e.val] || 0) + 1));
    html += sec("Do people open their weekly wrapped?", "Testers whose wrapped was ready, who opened it and who reached the last card. Then where people closed it, how the best-day guess went, what they kept for next week, and sharing.",
      ready || opened ? bars([["Wrapped was ready", ready], ["Opened it", opened], ["Reached the last card", fin]], Math.max(ready, opened)) +
        `<p class="note">Closed early on: ${Object.entries(quits).map(([k, n]) => `${esc(SCR[k] || k)} ${n}`).join(", ") || "never"}.</p>` +
        `<p class="note">Best-day guess: right ${g.right || 0}, close ${g.close || 0}, off ${g.off || 0}, no guess ${g.none || 0}.</p>` +
        bars(Object.entries(KEEP).map(([k, l]) => [l, keep[k] || 0]).sort((a, b) => b[1] - a[1])) +
        `<p class="note">"Not now" ${by("wrap_notnow").length}. Stopped early from home or Settings: ${Object.entries(stops).map(([k, n]) => `${esc(KEEP[k] || k)} ${n}`).join(", ") || "never"}. Shared ${by("wrap_share").length} (without moods ${by("wrap_share").filter((e) => e.val === "no_moods").length}). Week names given: ${Object.entries(names).map(([k, n]) => `${esc(k)} ${n}`).join(", ") || "none yet"}.</p>` +
        `<p class="note">Opened a past week again from Your weeks: ${by("wrap_replay").length} times by ${who("wrap_replay")} testers, ${by("wrap_replay_end").filter((e) => e.val === "share").length} to the end.</p>`
      : `<p class="sub">No wrapped yet. The first one is ready on a tester's day 7.</p>`,
      "lots of closing on one screen means that screen is slow or unclear; ideas nobody keeps, or keep then stop, can be cut."); }

  // Photos of the daily card (from 18 Nov). Only that a photo was added, changed or removed, never the picture.
  { const off = who("photo_offer"), add = who("photo_add"), cam = by("photo_add").filter((e) => e.val === "cam").length, lib = by("photo_add").filter((e) => e.val === "lib").length;
    const views = {}; by("photos_view").forEach((e) => { const v = e.val && e.val.v; if (v) views[v] = (views[v] || 0) + 1; });
    html += sec("Do people take photos?", "Testers offered \"Add a photo\" after doing their card, who added one, and how they took it. Then whether people look back at them. Only the fact that a photo was added is sent, never the photo.",
      off || add ? bars([["Were offered a photo", off], ["Added one", add], ["Opened Your photos", who("photos_open")]], Math.max(off, add)) +
        `<p class="note">Photos added: ${by("photo_add").length} (camera ${cam}, from their photos ${lib}). Offered ${by("photo_offer").length} times. Changed ${by("photo_change").length}, removed ${by("photo_remove").length}.</p>` +
        `<p class="note">Your photos opened ${by("photos_open").length} times, a photo opened ${by("photo_open").length} times, its day slid up ${by("photo_info").length} times. Zoom picked: ${Object.entries(views).map(([k, n]) => `${esc(k)} ${n}`).join(", ") || "never"}.</p>` +
        `<p class="note">The line above the shutter (what to photograph), by kind of card, for photos saved: ${(() => { const k = {}; by("photo_idea").forEach((e) => { const v = typeof e.val === "string" ? e.val : ""; if (v) k[v] = (k[v] || 0) + 1; }); return Object.entries(k).sort((a, b) => b[1] - a[1]).map(([n, c]) => `${esc(n)} ${c}`).join(", ") || "none yet"; })()}.</p>` +
        `<p class="note">The photo row in End your day: shown ${by("photo_row").filter((e) => e.val === "seen").length} times, tapped ${by("photo_row").filter((e) => e.val === "tap").length}, photo saved from it ${by("photo_row").filter((e) => e.val === "saved").length}.</p>` +
        `<p class="note">Camera not allowed: ${by("photo_cam_denied").length}. Card words turned off: ${by("photo_words").filter((e) => e.val === "off").length}. Shared a photo ${by("photo_share").length}, saved all ${by("photos_save").length}. Copies saved with photos in them: ${by("save_copy").filter((e) => e.val > 0).length}; restores that brought photos back: ${by("restore").filter((e) => e.val > 0).length}. iPhone agreed to keep the photos: ${by("photo_keep").filter((e) => e.val === "yes").length} of ${by("photo_keep").length}.</p>`
      : `<p class="sub">No photos yet. "Add a photo" shows after a tester does their card.</p>`,
      "few photos after lots of offers means it isn't wanted or is too fiddly; lots of \"camera not allowed\" means the ask needs explaining first; photos added but never looked at means the record isn't the draw."); }

  // 12. Safety
  html += sec("Safety", "Counts only, never tied to anything a tester wrote. For the safety reviewer.",
    bars([["\"Need to talk to someone?\" tapped", by("lifeline_tap").length], ["Testers who tapped it", who("lifeline_tap")]]), "");

  // Usage tab (alex 2026-11-26)
  html += usageHtml(testers, ev, today, { bars, sec, esc, median, keyOf, dayDiff, pct });

  // Analytics tab (alex 2026-12-02, js/testers-analytics.js), first: anonymous daily totals from every phone and sign-ups
  // per day, loaded on their own; the Acquisition detail (js/testers-acq.js) sits under it on the same tab.
  html += `<div data-g="analytics" id="anbox"><section><h2>Analytics</h2><p class="sub">Loading…</p></section></div>`;
  html += `<div data-g="analytics" id="acqbox"></div>`;

  // Testers table + actions
  const fmt = (t) => new Date(t).toLocaleDateString("en-AU", { day: "numeric", month: "short" });
  html += `<section data-g="testers"><h2>Testers</h2><p class="ask">Everyone sharing with you.</p><p class="note">${testers.length} of ${PLACES} places used. The service takes up to ${PLACES} testers; remove someone to free a place.</p>${removedMsg ? `<p class="sub" aria-live="polite">${esc(removedMsg)}</p>` : ""}
    <div class="items">${testers.map((t) => `<div class="tcard" data-code="${esc(t.code)}"><div class="ttop"><div class="who"><b>${esc(t.code)}</b>
      <span>${esc(t.phone || "")} · app ${esc(t.version || "?")} · joined ${fmt(t.joined)} · last sent ${fmt(t.seen)} · ${Object.keys(days[t.code] || {}).length} days noted</span></div>
      <button class="rm">Remove</button></div></div>`).join("")}</div>
    <p class="note">Invite link for testers: https://daydeck.day/?tester</p></section>`;
  html += `<section data-g="testers" class="foot"><h2>Your data</h2><p class="ask" style="margin:0">Download everything to keep a copy or to send to Claude. When testing ends, delete it all.</p>
    <div class="row"><button id="dl" class="main">Download all data</button><button id="wipe">Delete all tester data</button></div><p class="note" id="wipemsg" aria-live="polite"></p></section>`;
  // Needs a look: the few things worth seeing first, each one opens its tab.
  const needs = [];
  const tLast = {}; by("card_thumb").forEach((e) => { if (e.val && e.val.id) tLast[e.code + "|" + e.val.id] = e.val.v; });
  const downCards = new Set(Object.entries(tLast).filter(([, v]) => v < 0).map(([k]) => k.split("|")[1])).size;
  if (downCards) needs.push(["cards", `${downCards} card${downCards === 1 ? "" : "s"} marked "doesn't fit"`, "Cards"]);
  if (errors) needs.push(["overview", `${errors} error${errors === 1 ? "" : "s"} from testers' phones`, "Errors and phones"]);
  if (amS >= 5 && pct(amD, amS) < 70) needs.push(["overview", `Only ${pct(amD, amS)}% of mornings get finished`, "Where people give up"]);
  if (pmS >= 5 && pct(pmD, pmS) < 70) needs.push(["overview", `Only ${pct(pmD, pmS)}% of evenings get finished`, "Where people give up"]);
  if (pmSecs != null && pmSecs > 60) needs.push(["overview", `A usual evening takes ${pmSecs} seconds`, "Homework"]);
  const quiet = testers.filter((t) => { const ks = Object.keys(days[t.code] || {}).sort(); const lastK = ks[ks.length - 1]; return t.joined < Date.now() - 3 * 864e5 && (!lastK || dayDiff(lastK, today) >= 3); }).length;
  if (quiet) needs.push(["overview", `${quiet} tester${quiet === 1 ? " hasn't" : "s haven't"} checked in for 3 days or more`, "Coming back"]);
  const needsBox = `<div class="needs" data-g="overview"><h2>NEEDS A LOOK</h2>${needs.length ? needs.map(([g, t, w], i) => `<button type="button" data-go="${g}"><span>${esc(t)}</span><span>${esc(w)} ›</span></button>`).join("") : `<p>Nothing stands out right now.</p>`}</div>`;
  html = html.replace('<div class="tiles" data-g="overview">', needsBox + '<div class="tiles" data-g="overview">');
  $("out").innerHTML = `<nav class="ttabs" role="tablist" aria-label="Sections">${TABS.map(([k, l]) => `<button type="button" role="tab" data-tab="${k}">${l}</button>`).join("")}</nav>` + html;
  thumbsView(by("card_thumb"));
  wireGrid($("out"));
  libraryView();
  reportsView();
  acqView();
  let tab = "analytics"; try { tab = localStorage.getItem("daydeck-tester-tab") || tab; } catch {}
  if (tab === "acq") tab = "analytics";   // the Acquisition tab folded into Analytics (2026-12-02)
  const show = (k, top) => {
    if (!TABS.some(([x]) => x === k)) k = "overview";
    document.querySelectorAll("#out [data-g]").forEach((el) => (el.hidden = el.dataset.g !== k));
    document.querySelectorAll(".ttabs button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === k)));
    try { localStorage.setItem("daydeck-tester-tab", k); } catch {}
    if (top) document.querySelector(".ttabs").scrollIntoView({ block: "start" });
  };
  document.querySelectorAll(".ttabs button").forEach((b) => (b.onclick = () => show(b.dataset.tab, true)));
  document.querySelectorAll(".needs [data-go]").forEach((b) => (b.onclick = () => show(b.dataset.go, true)));
  show(tab, false);

  // Remove a tester: one tap asks, the second removes. Deletes what they shared and stops their phone sending.
  document.querySelectorAll(".tcard").forEach((card) => {
    const code = card.dataset.code;
    card.querySelector(".rm").onclick = () => {
      card.querySelector(".rm").hidden = true;
      const box = document.createElement("div"); box.className = "confirm";
      box.innerHTML = `<p>Remove ${esc(code)}? Everything they've shared is deleted and their phone stops sending. This can't be undone.</p><div class="row two"><button class="keep">Keep</button><button class="danger">Remove tester</button></div><p class="note" aria-live="polite"></p>`;
      card.append(box);
      box.querySelector(".keep").onclick = () => { box.remove(); card.querySelector(".rm").hidden = false; };
      box.querySelector(".danger").onclick = async () => {
        const res = await fetch(`${SERVICE}/t/remove`, { method: "POST", headers: { Authorization: "Bearer " + pw, "Content-Type": "application/json" }, body: JSON.stringify({ code }) }).catch(() => null);
        if (!res || !res.ok) { box.querySelector(".note").textContent = "Couldn't remove. Check you're online and try again."; return; }
        raw.testers = raw.testers.filter((t) => t.code !== code); raw.days = raw.days.filter((d) => d.code !== code); raw.events = raw.events.filter((e) => e.code !== code);
        removedMsg = `${code} removed. Their data is deleted.`; render(raw);
      };
    };
  });
  $("dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(raw, null, 1)], { type: "application/json" })); a.download = `daydeck-testers-${today}.json`; a.click(); };
  let armed = false;
  $("wipe").onclick = async () => {
    if (!armed) { armed = true; $("wipe").textContent = "Tap again to delete everything"; $("wipemsg").textContent = "This can't be undone. Download a copy first if you want one."; return; }
    const res = await fetch(`${SERVICE}/t/wipe`, { method: "POST", headers: { Authorization: "Bearer " + pw } }).catch(() => null);
    $("wipemsg").textContent = res && res.ok ? "Deleted. Reload to see the empty page." : "Couldn't delete. Check you're online and try again.";
  };
}
window.__render = (d) => { raw = d; $("login").hidden = true; render(d); };
// ---------------- Card thumbs ----------------
const PCOL = { Friends: "#d9b3a6", Family: "#d9b3a6", Love: "#d9b3a6", Community: "#d9b3a6", Move: "#a9c4b5", Outdoors: "#a9c4b5",
  Food: "#cfc59b", "Work and study": "#cfc59b", Money: "#cfc59b", Rest: "#a9b9d6", Learn: "#a9b9d6", "Play and create": "#c4b4c9", Give: "#c4b4c9", Meaning: "#c4b4c9",
  Self: "#a9c9cf" };
const TH = `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M7 10v11H4V10h3zM7 10l4-8a2.5 2.5 0 0 1 2.5 2.5V9h5.6a2 2 0 0 1 2 2.3l-1.4 8A2 2 0 0 1 17.7 21H7"/></svg>`;
function thumbsView(events) {
  const box = $("thumbs"); if (!box) return;
  // One answer per tester per card (the latest), then add them up per card.
  const last = {}; events.forEach((e) => { if (e.val && e.val.id) last[e.code + "|" + e.val.id] = e; });
  const cards = {};
  Object.values(last).forEach((e) => {
    const r = BANK[e.val.id - 1]; if (!r) return;
    const c = (cards[r[0]] = cards[r[0]] || { id: r[0], pillar: r[1], size: r[2], forWho: Array.isArray(r[3]) ? r[3] : [r[3]], text: r[4], up: 0, down: 0, upBy: [], downBy: [] });
    if (e.val.v > 0) { c.up++; c.upBy.push(e.code); } else { c.down++; c.downBy.push(e.code); }
  });
  const all = Object.values(cards);
  if (!all.length) { box.innerHTML = `<p class="sub">No thumbs yet.</p>`; return; }
  const ups = all.reduce((a, c) => a + c.up, 0), downs = all.reduce((a, c) => a + c.down, 0);
  // Pillars, most rated first; each split by the mindset the card was written for.
  const pil = {}; all.forEach((c) => {
    const p = (pil[c.pillar] = pil[c.pillar] || { name: c.pillar, up: 0, down: 0, ms: {} }); p.up += c.up; p.down += c.down;
    c.forWho.forEach((m) => { const x = (p.ms[m] = p.ms[m] || [0, 0]); x[0] += c.up; x[1] += c.down; });
  });
  const pils = Object.values(pil).sort((a, b) => (b.up + b.down) - (a.up + a.down) || a.name.localeCompare(b.name));
  const st = { pillar: "", show: "all", sort: "liked", more: false };
  const draw = () => {
    const tot = (p) => p.up + p.down;
    let list = all.filter((c) => (!st.pillar || c.pillar === st.pillar) && (st.show === "all" || (st.show === "up" ? c.up : c.down)));
    const net = (c) => c.up - c.down;
    list.sort(st.sort === "liked" ? (a, b) => net(b) - net(a) || b.up - a.up || a.id - b.id
      : st.sort === "least" ? (a, b) => net(a) - net(b) || b.down - a.down || a.id - b.id
      : (a, b) => (b.up + b.down) - (a.up + a.down) || a.id - b.id);
    const shown = st.more ? list : list.slice(0, 20);
    box.innerHTML = `<div style="display:flex;flex-direction:column;gap:16px">
      <div class="tiles"><div class="tile"><b>${all.length}</b><span>cards rated, of ${BANK.length}</span></div>
        <div class="tile"><b>${ups}</b><span>thumbs up</span></div><div class="tile"><b>${downs}</b><span>thumbs down</span></div></div>
      <div class="pils">${pils.map((p) => `<button type="button" class="pil" data-p="${esc(p.name)}" aria-pressed="${st.pillar === p.name}">
        <span class="ph"><i class="dot" style="background:${PCOL[p.name] || "#a9a59d"}"></i>${esc(p.name)}<span class="n">${p.up} fit · ${p.down} ${p.down === 1 ? "doesn't" : "don't"}</span></span>
        <span class="split"><i class="u" style="width:${p.up / tot(p) * 100}%"></i><i class="d" style="width:${p.down / tot(p) * 100}%"></i></span>
        ${st.pillar === p.name ? `<span class="ms">${Object.entries(p.ms).sort((a, b) => (b[1][0] + b[1][1]) - (a[1][0] + a[1][1])).map(([m, [u, d]]) => `<span class="m${d ? " warn" : ""}"><span>${esc(m)}</span><b>${u} fit · ${d} ${d === 1 ? "doesn't" : "don't"}</b></span>`).join("")}</span>` : ""}
      </button>`).join("")}</div>
      <div class="row"><select id="tpil" aria-label="Pillar"><option value="">All pillars</option>${pils.map((p) => `<option ${st.pillar === p.name ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select>
        <select id="tsort" aria-label="Order"><option value="liked" ${st.sort === "liked" ? "selected" : ""}>Most liked first</option><option value="least" ${st.sort === "least" ? "selected" : ""}>Least liked first</option><option value="most" ${st.sort === "most" ? "selected" : ""}>Most rated first</option></select></div>
      <div class="seg" role="group" aria-label="Show">${[["all", "All"], ["up", "Fits"], ["down", "Doesn't fit"]].map(([k, l]) => `<button type="button" data-s="${k}" aria-pressed="${st.show === k}">${l}</button>`).join("")}</div>
      <div class="items">${shown.map((c) => `<div class="titem"><span>#${c.id} ${esc(c.text)}</span><span class="meta">${esc(c.pillar)} · ${esc(c.forWho.join(", "))} · ${esc(c.size)}</span>
        <span class="votes">${c.up ? `<span class="v up" title="Fits">${TH}${c.up}</span>` : ""}${c.down ? `<span class="v dn" title="Doesn't fit">${TH}${c.down}</span>` : ""}
        ${c.upBy.length ? `<span class="v who">fits: ${esc(c.upBy.join(", "))}</span>` : ""}${c.downBy.length ? `<span class="v who">doesn't fit: ${esc(c.downBy.join(", "))}</span>` : ""}</span></div>`).join("") || `<p class="sub">No cards here yet.</p>`}</div>
      ${list.length > shown.length ? `<button type="button" id="tmore">Show all ${list.length}</button>` : ""}</div>`;
    box.querySelectorAll(".pil").forEach((b) => (b.onclick = () => { st.pillar = st.pillar === b.dataset.p ? "" : b.dataset.p; st.more = false; draw(); }));
    box.querySelectorAll(".seg button").forEach((b) => (b.onclick = () => { st.show = b.dataset.s; st.more = false; draw(); }));
    $("tpil").onchange = (e) => { st.pillar = e.target.value; st.more = false; draw(); };
    $("tsort").onchange = (e) => { st.sort = e.target.value; draw(); };
    if ($("tmore")) $("tmore").onclick = () => { st.more = true; draw(); };
  };
  draw();
}

// ---------------- The card library: cards waiting for alex ----------------
// Everything here is typed by people, so it's only ever put on the page as text (esc / textContent), never as HTML.
const ago = (t) => { const d = Math.round((Date.now() - t) / 864e5); return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`; };
async function libraryView() {
  const box = $("libq"); if (!box) return;
  let q, list;
  try {
    const [a, b] = await Promise.all([fetch(`${SERVICE}/l/queue`, { headers: { Authorization: "Bearer " + pw } }), fetch(`${SERVICE}/l/list`)]);
    if (!a.ok) throw new Error(a.status);
    q = await a.json(); list = b.ok ? await b.json() : { cards: [] };
  } catch { box.innerHTML = `<p class="sub">Couldn't load the waiting cards. Check you're online and reload.</p>`; return; }
  const ups = {}; (list.cards || []).forEach((c) => (ups[c.id] = c.up || 0));
  const PILS = Object.keys(PCOL);
  const draw = () => {
    const wait = q.wait || [], done = (q.done || []).slice(0, 30);
    box.innerHTML = `<div class="items">${wait.length ? "" : `<p class="sub">Nothing waiting. New cards show here when someone shares one.</p>`}</div>
      ${done.length ? `<p class="note" style="margin-top:16px">Checked lately:</p><div class="items done"></div>` : ""}`;
    const items = box.querySelector(".items");
    wait.forEach((c) => {
      const el = document.createElement("div"); el.className = "lcard";
      el.innerHTML = `<p class="meta"><i class="dot"></i><span class="m"></span></p>
        <label class="note">Card<textarea rows="2" maxlength="90" class="lt"></textarea></label>
        <div class="row"><label class="note" style="flex:1 1 160px">Name on card<input class="ln" maxlength="24" placeholder="Anonymous daydeck user"></label>
          <label class="note" style="flex:1 1 140px">Pillar<select class="lp">${PILS.map((p) => `<option>${esc(p)}</option>`).join("")}</select></label></div>
        <div class="row two"><button class="no">No</button><button class="main yes">Yes</button></div><p class="note msg" aria-live="polite"></p>`;
      el.querySelector(".dot").style.background = PCOL[c.pillar] || "#a9a59d";
      el.querySelector(".m").textContent = `${c.pillar}${c.mind && c.mind.length ? " · " + c.mind.join(", ") : ""} · ${ago(c.t)}`;
      el.querySelector(".lt").value = c.text; el.querySelector(".ln").value = c.name || ""; el.querySelector(".lp").value = PILS.includes(c.pillar) ? c.pillar : "Friends";
      const answer = async (ok) => {
        const body = { id: c.id, ok, text: el.querySelector(".lt").value.trim(), name: el.querySelector(".ln").value.trim(), pillar: el.querySelector(".lp").value };
        if (ok && !body.text) { el.querySelector(".msg").textContent = "The card needs some words."; return; }
        el.querySelectorAll("button").forEach((b) => (b.disabled = true));
        const res = await fetch(`${SERVICE}/l/review`, { method: "POST", headers: { Authorization: "Bearer " + pw, "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
        if (!res || !res.ok) { el.querySelector(".msg").textContent = "Couldn't save. Check you're online and try again."; el.querySelectorAll("button").forEach((b) => (b.disabled = false)); return; }
        q.wait = q.wait.filter((x) => x.id !== c.id);
        q.done = [Object.assign({}, c, ok ? { text: body.text, name: body.name, pillar: body.pillar } : {}, { state: ok ? "in" : "no", seen: Date.now() })].concat(q.done || []);
        draw();
      };
      el.querySelector(".yes").onclick = () => answer(true);
      el.querySelector(".no").onclick = () => answer(false);
      items.append(el);
    });
    const dl = box.querySelector(".items.done");
    if (dl) done.forEach((c) => {
      const el = document.createElement("div"); el.className = "item";
      el.innerHTML = `<span class="t"></span><span class="meta"></span><span class="chip"></span>`;
      el.querySelector(".t").textContent = c.text;
      el.querySelector(".meta").textContent = `${c.pillar} · ${c.name || "Anonymous daydeck user"} · ${ago(c.seen || c.t)}${c.state === "in" ? ` · ${ups[c.id] || 0} thumbs up` : ""}`;
      const chip = el.querySelector(".chip"); chip.textContent = c.state === "in" ? "Yes" : "No"; chip.classList.add(c.state === "in" ? "ok" : "look");
      dl.append(el);
    });
  };
  draw();
}

// ---------------- Reports: what friends reported ----------------
// Install and acquisition counts (push/metrics.js): same password and lockout as everything else here.
async function acqView() {
  const box = $("acqbox"); if (!box) return;
  try {
    const res = await fetch(`${SERVICE}/m/acq`, { headers: { Authorization: "Bearer " + pw } });
    if (!res.ok) throw new Error(res.status);
    const d = await res.json(); if (!Array.isArray(d.rows)) throw new Error("shape");
    const an = $("anbox"); if (an) wireAnalytics(an, d.rows, d.signups || null);
    wireAcq(box, d.rows);
  } catch { const an = $("anbox"); if (an) an.innerHTML = `<section><h2>Analytics</h2><p class="sub">Couldn't load the counts. Check you're online and reload.</p></section>`; }
}

// Reports (social step 5): what friends reported, for alex to look at. Typed words only ever go on the page as text.
function reportsSec() {
  return sec("Reports waiting for you", "Things people reported from the ••• on a friend's moment or profile. The person reported is never told who reported them. A moment reported by three people is already held back from feeds until you answer.",
    `<details class="rules"><summary>Your rules for reports</summary><p class="note">These follow the <a href="guidelines.html" target="_blank" rel="noopener">Friends guidelines</a> people agree to. <b>Remove the moment</b> if it's cruel, bullying, hateful, sexual, violent, about drugs or getting drunk, shows or encourages self-harm, suicide or disordered eating (weights, calories, before and after), or shares someone else's private details or a photo of them they wouldn't want shared. <b>Pause their sharing</b> if they keep doing it, or the account looks fake or spammy. <b>Keep it</b> if it's just something the reporter didn't like. For "They might not be safe": the reporter has already been shown 000 and Lifeline; keep the moment unless it encourages self-harm.</p></details><div id="repq"><p class="sub">Loading…</p></div>`, "");
}
const WHY = { hurtful: "Hurtful, bullying or hateful", sexual: "Sexual or violent", risk: "They might not be safe", spam: "Spam or a fake account", else: "Something else" };
const STATE = { kept: ["Kept", "ok"], removed: ["Removed", "look"], paused: ["Sharing paused", "look"] };
async function reportsView() {
  const box = $("repq"); if (!box) return;
  let q;
  try { const a = await fetch(`${SERVICE}/t/reports`, { headers: { Authorization: "Bearer " + pw } }); if (!a.ok) throw new Error(a.status); q = await a.json(); if (!Array.isArray(q.open) || !Array.isArray(q.done)) throw new Error("shape"); }
  catch { box.innerHTML = `<p class="sub">Couldn't load reports. Check you're online and reload.</p>`; return; }
  const tabBtn = document.querySelector('.ttabs [data-tab="reports"]');
  if (tabBtn && q.open.length) tabBtn.textContent = `Reports (${q.open.length})`;
  const what = (r) => {
    const s = r.snap || {}, wrap = document.createElement("div"); wrap.className = "rsnap";
    if (r.comment) {
      const p = document.createElement("p"); p.className = "rtext"; p.textContent = `"${s.comment || ""}"`; wrap.append(p);
      const on = s.on || {}, n = document.createElement("p"); n.className = "note";
      n.textContent = `A comment on @${on.by || "someone"}'s ${on.kind === "rest" ? "rest day" : on.kind === "photo" ? "photo" : "moment"}${on.text ? `: ${on.text}` : ""}${on.cap ? ` (caption "${on.cap}")` : ""}`;
      wrap.append(n);
    } else if (r.moment) {
      if (r.photo) { const im = document.createElement("img"); im.alt = "The reported photo"; im.src = r.photo; wrap.append(im); }
      (r.photos || []).forEach((src, i) => { const im = document.createElement("img"); im.alt = `The reported moment's photo ${i + 2}`; im.src = src; wrap.append(im); });   // a card's other photos
      if (!r.photo && (s.kind === "photo" || s.kind === "week" || s.kind === "photos")) { const p = document.createElement("p"); p.className = "note"; p.textContent = "(The photo was let go after review.)"; wrap.append(p); }
      if (s.text) { const p = document.createElement("p"); p.className = "rtext"; p.textContent = s.text; wrap.append(p); }
      if (s.kind === "rest") { const p = document.createElement("p"); p.className = "rtext"; p.textContent = "A rest day"; wrap.append(p); }
      if (s.cap) { const p = document.createElement("p"); p.textContent = `Caption: "${s.cap}"`; wrap.append(p); }
      if (s.mood) { const p = document.createElement("p"); p.className = "note"; p.textContent = `Felt ${s.mood}${s.feel && s.feel.length ? " · " + s.feel.join(", ") : ""}`; wrap.append(p); }
    } else {
      if (s.invite) { const p = document.createElement("p"); p.textContent = `Their invite to ${s.invite.what || "a plan"} on ${s.invite.day}: "${s.invite.note || "(no note)"}"`; wrap.append(p); }
      const p = document.createElement("p"); p.textContent = `Their profile: name "${(s.profile || {}).name || "(none)"}", This season "${(s.profile || {}).season || "(none)"}".`; wrap.append(p);
      if (r.photo) { const im = document.createElement("img"); im.alt = "Their profile photo"; im.src = r.photo; wrap.append(im); const n = document.createElement("p"); n.className = "note"; n.textContent = "Their profile photo. Pausing their sharing also hides it from friends (they see the smile)."; wrap.append(n); }
    }
    return wrap;
  };
  const draw = () => {
    box.innerHTML = `<div class="items open">${q.open.length ? "" : `<p class="sub">Nothing waiting. New reports show here, and you'll get an email at hello@daydeck.day.</p>`}</div>
      ${q.done.length ? `<p class="note" style="margin-top:16px">Answered lately (kept for 90 days):</p><div class="items done"></div>` : ""}`;
    const items = box.querySelector(".items.open");
    q.open.forEach((r) => {
      const el = document.createElement("div"); el.className = "lcard";
      el.innerHTML = `<p class="meta"><span class="m"></span></p><p class="who"></p><div class="w"></div><p class="rnote"></p>
        <div class="row two"><button class="keep">Keep it</button>${(r.moment || r.comment) && r.still ? `<button class="main remove">${r.comment ? "Remove the comment" : "Remove the moment"}</button>` : ""}</div>
        <button class="pause"></button><p class="note msg" aria-live="polite"></p>`;
      el.querySelector(".m").textContent = `${WHY[r.why] || r.why} · ${ago(r.at)} · reported by @${r.by}${r.held ? " · held back from feeds" : ""}`;
      el.querySelector(".who").textContent = `${r.comment ? "A comment by" : r.moment ? "A moment by" : r.snap && r.snap.invite ? "An invite note by" : "The account"} @${r.who}${r.about > 1 ? ` · ${r.about} reports about them so far` : ""}${r.moment && !r.still ? " · they've since removed it" : r.comment && !r.still ? " · it's since been removed" : ""}`;
      el.querySelector(".w").append(what(r));
      const n = el.querySelector(".rnote"); if (r.note) n.textContent = `Their words: "${r.note}"`; else n.remove();
      el.querySelector(".pause").textContent = r.paused ? "Let them share again" : "Pause their sharing";
      const act = async (a) => {
        el.querySelectorAll("button").forEach((b) => (b.disabled = true));
        const res = await fetch(`${SERVICE}/t/report`, { method: "POST", headers: { Authorization: "Bearer " + pw, "Content-Type": "application/json" }, body: JSON.stringify({ id: r.id, act: a }) }).catch(() => null);
        if (!res || !res.ok) { el.querySelector(".msg").textContent = "Couldn't save. Check you're online and try again."; el.querySelectorAll("button").forEach((b) => (b.disabled = false)); return; }
        reportsView();
      };
      el.querySelector(".keep").onclick = () => act("keep");
      const rm = el.querySelector(".remove"); if (rm) rm.onclick = () => act("remove");
      el.querySelector(".pause").onclick = () => act(r.paused ? "unpause" : "pause");
      items.append(el);
    });
    const dl = box.querySelector(".items.done");
    if (dl) q.done.forEach((r) => {
      const el = document.createElement("div"); el.className = "item";
      el.innerHTML = `<span class="t"></span><span class="meta"></span><span class="chip"></span>`;
      el.querySelector(".t").textContent = `@${r.who}: ${(r.snap && (r.snap.comment || r.snap.cap || r.snap.text || (r.snap.invite && r.snap.invite.note))) || (r.moment ? "a moment" : "their account")}`;
      el.querySelector(".meta").textContent = `${WHY[r.why] || r.why} · reported by @${r.by} · answered ${ago(r.done || r.at)}${r.paused ? " · still paused" : ""}`;
      const [label, look] = STATE[r.state] || [r.state, "ok"], chip = el.querySelector(".chip"); chip.textContent = label; chip.classList.add(look);
      dl.append(el);
    });
  };
  draw();
}
