// Usage tab on the tester page (alex 2026-11-26): the technical side of how testers use Daydeck. How long each
// person has been on it, how often they open it, how long each visit lasts, what they do each time, whether
// they come back, and whether it runs without errors. Built only from what tester mode already sends:
// "open" (every open or return to the app), "close" (seconds the app was open, from app d134), and the
// ordinary logs of what was tapped. Nothing here is new data about a person; it's the same records, grouped by visit.

// Not things a person does: the app's own bookkeeping. Lifeline taps stay out on purpose, so they're never
// tied to anything else a tester did (they're counted only in Safety).
const SYS = new Set(["open", "close", "nudge_sent", "nudge_tap", "sync", "sync_in", "sync_error", "error", "join",
  "consent_again", "update_note", "badge", "tab", "lifeline_tap", "am_line", "am_line_tap", "am_open"]);
// A return within a minute of leaving (checking a text, the code in Mail) is the same visit.
export const SAME_VISIT = 60e3;

// Which part of the app a log comes from, in words alex uses.
export function area(n) {
  if (/^am_/.test(n)) return "Morning check-in";
  if (/^pm_/.test(n)) return "Evening check-in";
  if (n === "own_word" || n === "show_more") return "A check-in";
  if (/^sleep_(button|sound|len|pause|cancel|prefill)$/.test(n)) return "Going to sleep";
  if (/^(sleep_|days_|day_tap|acts_|lifts_|helps_|help_hide|arrange|doctor_)/.test(n)) return "Your days";
  if (/^(card_|nfm_|rest_ask|plan_|week_|stack_|pal_offer|pal_keep|pal_done|pal_line|invite_card)/.test(n)) return "Today's card";
  if (/^(pick_|repick)/.test(n)) return "Pillars";
  if (/^(box_|look_)/.test(n)) return "Boxes and looks";
  if (/^(lib_|own_|extra_use)/.test(n)) return "Cards and own cards";
  if (/^photo_(adjust|replace)/.test(n)) return "Friends";   // framing or swapping a photo while sharing or editing a moment
  if (/^photos?_/.test(n)) return "Photos";
  if (/^crumb/.test(n)) return "Crumbs";
  if (/^wrap_/.test(n)) return "Weekly recap";
  if (/^(level|unlock|locked_tap)/.test(n)) return "Levels";
  if (/^(friend|share|see$|see_double|unshare|edit_open|moment_edit|hide$|unhide|report|grid_open|common_open|pymk_|feed_seen|pal_sheet|pal_row|fbox_|notes_open|profile|avatar|comment|uncomment|seen_by|csee$)/.test(n)) return "Friends";
  if (/^(setup|signup_|signin|first_window|deck_skip)/.test(n)) return "Setup and sign-up";
  if (n === "guide") return "Day-one lights";
  if (/^(settings_open|rename|name$|signout|account_delete|restore|save_copy|nudge_allow|notif_)/.test(n)) return "Settings";
  return "Other";
}
const ORDER = ["Morning check-in", "Today's card", "Photos", "Evening check-in", "A check-in", "Going to sleep", "Your days", "Friends",
  "Crumbs", "Weekly recap", "Boxes and looks", "Cards and own cards", "Pillars", "Levels", "Setup and sign-up", "Settings", "Other"];

// Groups every tester's records into visits: from an open to leaving the app.
export function visits(ev) {
  const byCode = {};
  ev.forEach((e) => (byCode[e.code] = byCode[e.code] || []).push(e));
  const out = [];
  for (const [code, list] of Object.entries(byCode)) {
    list.sort((a, b) => a.t - b.t);
    let cur = null;
    const finish = () => { if (cur) out.push(cur); cur = null; };
    for (const e of list) {
      const start = (from) => { finish(); cur = { code, t: e.t, end: e.t, secs: 0, closes: 0, opens: from ? 1 : 0, left: false, nudge: e.val === "nudge", areas: new Set(), taps: 0, tabs: new Set(), errors: 0 }; };
      if (e.name === "open" || (e.name === "join" && !cur)) {
        // Back within a minute of leaving is the same visit. So is a second "open" while the visit is still going (alex
        // 2026-11-30, the numbers didn't line up): the phone can say "open" twice, for example when a notification opens
        // the app, and each used to count as a visit of its own.
        if (cur && e.t - cur.end <= SAME_VISIT) { cur.left = false; if (e.val === "nudge") cur.nudge = true; continue; }
        start(true);
        continue;
      }
      const user = !SYS.has(e.name) && e.name !== "close";
      if (e.name === "close") { if (!cur || cur.left) continue; if (Number.isInteger(e.val) && e.val >= 0) { cur.secs += e.val; cur.closes++; } cur.end = e.t; cur.left = true; continue; }
      // Something done with no "open" before it (the iPhone doesn't always say when a Home Screen app comes back) still
      // means they were in the app: it starts a visit, so the day counts as opened and lines up with what they did.
      if (user && (!cur || (cur.left && e.t - cur.end > SAME_VISIT))) start(false);
      else if (cur && cur.left && user) cur.left = false;
      if (!cur || cur.left) continue;   // logged while away (nudges noted later): not part of the visit
      if (e.t > cur.end) cur.end = e.t;
      if (e.name === "error") cur.errors++;
      else if (e.name === "tab" && typeof e.val === "string") cur.tabs.add(e.val);
      else if (!SYS.has(e.name)) { cur.areas.add(area(e.name)); cur.taps++; }
    }
    finish();
  }
  // A visit's length is known only once the app has said how long it was open (app d134 on).
  out.forEach((v) => { v.known = v.closes > 0; });
  return out.sort((a, b) => a.t - b.t);
}

// The grid: one row per tester, one square per day for the last 4 weeks, coloured by the kind of day. Above it, things
// to watch out for, each a filter that shows only the testers it's true for. Wired up by wireGrid() once on the page.
export const KIND_STYLE = [["The full day", "full"], ["Check-ins and the card", "part"], ["Check-ins, no card", "nocard"], ["The card, no check-in", "cardonly"],
  ["Just friends", "friends"], ["Something else", "other"], ["Opened and left", "left"]];
const GRID_DAYS = 28;
// The six lights in each day's stack, top to bottom: id, name, and whether it's on (2 = ringed: card drawn, not done).
export const LIGHTS = [
  ["am", "Morning check-in", (a) => a.am],
  ["card", "Card done (ringed: drawn, not done)", (a) => a.did || a.rest ? 1 : a.kept ? 2 : 0],
  ["photo", "Photo", (a) => a.photos],
  ["pm", "Evening check-in", (a) => a.pm],
  ["fr", "Friends", (a) => a.friends],
  ["share", "Shared a moment", (a) => a.shared],
];
// Each tester's days hour by hour (alex 2026-11-30): a line from 4am to 4am for each of the last 14 days, with the
// time Daydeck was open as a faint bar and a dot at the moment each thing happened. Shown when their code is tapped.
const TL_DOT = { am_done: ["am", "Morning check-in"], card_keep: ["kept", "Drew a card"], card_did: ["card", "Card done"], card_rest: ["card", "Rest day"],
  photo_add: ["photo", "Photo"], photo_change: ["photo", "Photo"], pm_done: ["pm", "Evening check-in"], share: ["share", "Shared a moment"], days_open: ["other", "Your days"],
  crumb_add: ["other", "Crumb"], wrap_open: ["other", "Weekly recap"], am_quit: ["quit", "Left the morning check-in"], pm_quit: ["quit", "Left the evening check-in"] };
function dotFor(e) {
  if (TL_DOT[e.name]) return TL_DOT[e.name];
  if (e.name === "feed_seen" && e.val && e.val.n) return ["fr", `Read ${e.val.n} moment${e.val.n === 1 ? "" : "s"}`];
  if (e.name === "see" && e.val === 1 || e.name === "see_double") return ["fr", "Said I see you"];
  if (e.name === "comment") return ["fr", "Commented"];
  if (e.name === "tab" && e.val === "friends") return ["fr", "Opened Friends"];
  return null;
}
// Just today, every tester at once (alex 2026-11-30): one line each from 4am, in the grid's order, following the filter.
function todayAll(order, flags, perDay, ev, V, today, h) {
  const { esc } = h;
  const rows = order.map((t) => { const one = timeline(t, perDay, ev, V, today, h, true); return `<div data-flags="${flags[t.code].join(" ")}">${one}</div>`; }).join("");
  const ticks = [["4am", 0], ["8am", 16.7], ["12pm", 33.3], ["4pm", 50], ["8pm", 66.7], ["12am", 83.3]].map(([l, p]) => `<b style="left:${p}%">${l}</b>`).join("");
  return `<div class="tl tl-all" hidden><h3>Today, hour by hour <button type="button" class="tl-x" aria-label="Close">×</button></h3>
    <div class="tl-row tl-ticks"><span></span><div class="tl-line">${ticks}</div></div>${rows}<p class="note tl-say" aria-live="polite">Tap a dot to see what happened and when. Faint bars are when Daydeck was open.</p></div>`;
}
function timeline(t, perDay, ev, V, today, h, justRow) {
  const { esc, keyOf, dayDiff, startOf } = h;
  const mine = ev.filter((e) => e.code === t.code), vs = V.filter((v) => v.code === t.code);
  const n = justRow ? 1 : Math.min(14, Math.max(1, dayDiff(startOf(t), today) + 1)), [y, m, d] = today.split("-").map(Number);
  const pos = (ms, k) => { const [yy, mm, dd] = k.split("-").map(Number); const from = new Date(yy, mm - 1, dd, 4).getTime(); return Math.max(0, Math.min(100, (ms - from) / 864e5 * 100)); };
  const time = (ms) => new Date(ms).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" });
  let rowsH = "";
  for (let i = 0; i < n; i++) {
    const x = new Date(y, m - 1, d - i), k = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
    const label = x.toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short" });
    const bars = vs.filter((v) => keyOf(v.t) === k).map((v) => { const a = pos(v.t, k), b = pos(v.known ? v.t + v.secs * 1000 : v.end, k); return `<s style="left:${a}%;width:${Math.max(0.4, b - a)}%"></s>`; }).join("");
    const seen = new Set(), dots = mine.filter((e) => keyOf(e.t) === k).map((e) => [e, dotFor(e)]).filter(([e, dt]) => {
      if (!dt) return false; const key = dt[0] + Math.round(e.t / 6e5); if (seen.has(key)) return false; seen.add(key); return true;   // one dot per kind per 10 minutes
    }).map(([e, [c, what]]) => `<i class="${c}" style="left:${pos(e.t, k)}%" data-say="${esc(`${t.code} · ${label} · ${time(e.t)} · ${what}`)}"></i>`).join("");
    rowsH += `<div class="tl-row${i ? " tl-past" : ""}"><span>${esc(justRow ? t.code : i ? label : "Today")}</span><div class="tl-line">${bars}${dots}${(perDay[t.code] || {})[k] ? "" : `<em>Didn't open</em>`}</div></div>`;
  }
  if (justRow) return rowsH;
  const ticks = [["4am", 0], ["8am", 16.7], ["12pm", 33.3], ["4pm", 50], ["8pm", 66.7], ["12am", 83.3]].map(([l, p]) => `<b style="left:${p}%">${l}</b>`).join("");
  return `<div class="tl" data-code="${esc(t.code)}" hidden><h3>${esc(t.code)}, hour by hour <button type="button" class="tl-x" aria-label="Close">×</button></h3>
    <div class="watch tl-span" role="group" aria-label="How far back"><button type="button" data-span="today" aria-pressed="false">Just today</button><button type="button" data-span="all" aria-pressed="true">Last 2 weeks</button></div>
    <div class="tl-row tl-ticks"><span></span><div class="tl-line">${ticks}</div></div>${rowsH}<p class="note tl-say" aria-live="polite">Tap a dot to see what happened and when. Faint bars are when Daydeck was open.</p></div>`;
}
// What to watch out for, worked out per tester over the last 7 days (alex 2026-11-30). Each: id, name, why it matters.
export const WATCH = [
  ["quiet", "Gone quiet", "Hasn't opened Daydeck for 3 days or more."],
  ["fading", "Opening less", "Opened on fewer days this week than half of last week."],
  ["nocard", "Skipping the card", "Checks in, but the card was done on fewer than half of those days this week."],
  ["friends", "Only here for friends", "Most days this week were spent only on Friends."],
  ["left", "Opening and leaving", "Most days this week they opened Daydeck and tapped nothing."],
  ["quits", "Leaving check-ins halfway", "Left a check-in before the end twice or more this week."],
  ["errors", "Hit errors", "The app ran into an error on their phone this week."],
];
export function watchFor(t, perDay, dayAct, ev, today, { keyOf, dayDiff, startOf }) {
  const d = perDay[t.code] || {}, a = dayAct[t.code] || {}, ks = Object.keys(d);
  const age = dayDiff(startOf(t), today), inLast = (k, lo, hi) => { const x = dayDiff(k, today); return x >= lo && x <= hi; };
  const week = ks.filter((k) => inLast(k, 0, 6)), before = ks.filter((k) => inLast(k, 7, 13));
  const kinds = week.map((k) => dayKind(a[k] || {})), mine = ev.filter((e) => e.code === t.code && dayDiff(keyOf(e.t), today) <= 6);
  const ci = week.filter((k) => (a[k] || {}).am || (a[k] || {}).pm), cardDays = ci.filter((k) => (a[k] || {}).did || (a[k] || {}).rest);
  const last = ks.sort().pop(), out = [];
  if (age >= 3 && (!last || dayDiff(last, today) >= 3)) out.push("quiet");
  if (before.length >= 4 && week.length < before.length / 2) out.push("fading");
  if (ci.length >= 3 && cardDays.length < ci.length / 2) out.push("nocard");
  if (week.length >= 3 && kinds.filter((k) => k === "Just friends").length > week.length / 2) out.push("friends");
  if (week.length >= 3 && kinds.filter((k) => k === "Opened and left").length > week.length / 2) out.push("left");
  if (mine.filter((e) => e.name === "am_quit" || e.name === "pm_quit").length >= 2) out.push("quits");
  if (mine.some((e) => e.name === "error")) out.push("errors");
  return out;
}
function gridSection(testers, order, perDay, dayAct, ev, V, today, h) {
  const { sec, esc, dayDiff, startOf, keyOf } = h;
  const days = [];
  { const [y, m, d] = today.split("-").map(Number); for (let i = GRID_DAYS - 1; i >= 0; i--) { const x = new Date(y, m - 1, d - i); days.push(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`); } }
  const flags = {}; order.forEach((t) => (flags[t.code] = watchFor(t, perDay, dayAct, ev, today, h)));
  const count = (id) => order.filter((t) => flags[t.code].includes(id)).length;
  const chips = `<div class="watch" role="group" aria-label="Watch out for"><button type="button" data-watch="" aria-pressed="true">Everyone <span>${order.length}</span></button>${WATCH.map(([id, name, why]) =>
    `<button type="button" data-watch="${id}" aria-pressed="false" title="${esc(why)}"${count(id) ? "" : " disabled"}>${esc(name)} <span>${count(id)}</span></button>`).join("")}</div>
    <p class="note watch-why" aria-live="polite">Tap one to see only the testers it's true for.</p>`;
  const head = `<div class="gr-row gr-head"><span class="gr-days">${days.map((k, i) => { const x = new Date(k + "T12:00"); return `<i>${i % 7 === 6 || i === GRID_DAYS - 1 ? x.getDate() : ""}</i>`; }).join("")}</span></div>`;
  const names = order.map((t) => { const tags = flags[t.code].map((id) => WATCH.find((x) => x[0] === id)[1]);
    return `<div class="gr-row" data-flags="${flags[t.code].join(" ")}"><span class="gr-who" role="button" tabindex="0" data-tl="${esc(t.code)}"><b>${esc(t.code)} ›</b>${tags.length ? `<em title="${esc(tags.join(" · "))}">${esc(tags.length > 1 ? `${tags[0]} +${tags.length - 1}` : tags[0])}</em>` : ""}</span></div>`; }).join("");
  const rowsHtml = order.map((t) => {
    const s = startOf(t), d = perDay[t.code] || {}, a = dayAct[t.code] || {};
    const cells = days.map((k) => {
      if (dayDiff(s, k) < 0) return `<b class="day pre"></b>`;
      const label = new Date(k + "T12:00").toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short" });
      if (!d[k]) return `<b class="day none" data-say="${esc(`${t.code} · ${label} · Didn't open Daydeck`)}">${LIGHTS.map(() => "<i></i>").join("")}</b>`;
      const x = a[k] || {}, kind = dayKind(x), w = didWords(x);
      return `<b class="day" data-say="${esc(`${t.code} · ${label} · ${kind}${w.length ? ": " + w.join(", ") : ""}`)}">${LIGHTS.map(([id, , on]) => `<i class="${id}${on(x) === 2 ? " half" : on(x) ? " on" : ""}"></i>`).join("")}</b>`;
    }).join("");
    return `<div class="gr-row" data-flags="${flags[t.code].join(" ")}"><span class="gr-days">${cells}</span></div>`;
  }).join("");
  const key = `<div class="gr-key"><ol>${LIGHTS.map(([id, name], i) => `<li><b class="day">${LIGHTS.map((_, j) => `<i class="${LIGHTS[j][0]}${i === j ? " on" : ""}"></i>`).join("")}</b>${esc(name)}</li>`).join("")}</ol>
    <p>Each day is a stack of six lights, top to bottom. A light is on when they did it. A ringed card light means they drew a card but didn't do it. Grey lights mean they opened Daydeck but didn't do that part. A small dash with no lights means they didn't open it that day. Days before their first day testing are left blank.</p></div>`;
  const lines = todayAll(order, flags, perDay, ev, V, today, h) + order.map((t) => timeline(t, perDay, ev, V, today, h)).join("");
  return sec("Every tester's days", "One row per tester, one column per day for the last 4 weeks, today on the right. Tap a day to see what they did, a tester's code to see their days hour by hour, or Just today for everyone's today.",
    chips + `<button type="button" class="tl-today">Just today, hour by hour ›</button><div class="grid-days"><div class="gr-names"><div class="gr-row gr-head"></div>${names}</div><div class="gr-scroll">${head}${rowsHtml}</div></div><p class="note gr-say" aria-live="polite">&nbsp;</p>` + key + lines,
    "read across a row to see one person's habit: a gap in the same light day after day is the part they skip. Read down a column to see a day that went wrong for everyone (an update or a bug). The filters pick out who needs a look: someone gone quiet may need a nudge; someone skipping the card may be getting cards that don't fit.");
}
// Makes the grid's filter and squares respond to taps. Called after the page is drawn.
export function wireGrid(root) {
  const box = root.querySelector(".grid-days"); if (!box) return;
  const why = root.querySelector(".watch-why"), say = root.querySelector(".gr-say");
  root.querySelectorAll(".watch button").forEach((b) => (b.onclick = () => {
    const id = b.dataset.watch;
    root.querySelectorAll(".watch button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    root.querySelectorAll(".gr-row[data-flags], .tl-all [data-flags]").forEach((r) => (r.hidden = !!id && !r.dataset.flags.split(" ").includes(id)));
    const w = WATCH.find((x) => x[0] === id);
    why.textContent = w ? w[2] : "Tap one to see only the testers it's true for.";
  }));
  const openTl = (code) => {
    root.querySelectorAll(".tl").forEach((x) => (x.hidden = code === "*" ? !x.classList.contains("tl-all") : x.dataset.code !== code));
    const tl = [...root.querySelectorAll(".tl")].find((x) => code === "*" ? x.classList.contains("tl-all") : x.dataset.code === code);
    if (tl) tl.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };
  box.querySelectorAll("[data-tl]").forEach((n) => { n.onclick = () => openTl(n.dataset.tl); n.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openTl(n.dataset.tl); } }; });
  const todayBtn = root.querySelector(".tl-today"); if (todayBtn) todayBtn.onclick = () => openTl("*");
  root.querySelectorAll(".tl").forEach((tl) => {
    tl.querySelector(".tl-x").onclick = () => (tl.hidden = true);
    tl.querySelectorAll("[data-span]").forEach((b) => (b.onclick = () => {
      tl.querySelectorAll("[data-span]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      tl.querySelectorAll(".tl-past").forEach((r) => (r.hidden = b.dataset.span === "today"));
    }));
    tl.addEventListener("click", (e) => { const d = e.target.closest("i[data-say]"); if (!d) return; tl.querySelectorAll("i.sel").forEach((x) => x.classList.remove("sel")); d.classList.add("sel"); tl.querySelector(".tl-say").textContent = d.dataset.say; });
  });
  box.addEventListener("click", (e) => { const c = e.target.closest("b[data-say]"); if (!c) return; box.querySelectorAll(".sel").forEach((x) => x.classList.remove("sel")); c.classList.add("sel"); say.textContent = c.dataset.say; });
  const sc = box.querySelector(".gr-scroll"); sc.scrollLeft = sc.scrollWidth;
}

// What a tester did on each day (by Daydeck's day, which starts at 4am): code -> day -> what happened.
export function dayActivity(ev, keyOf) {
  const out = {};
  for (const e of ev) {
    const a = ((out[e.code] = out[e.code] || {})[keyOf(e.t)] = out[e.code][keyOf(e.t)] || { read: 0, shared: 0, see: 0, comments: 0, photos: 0, crumbs: 0 });
    const n = e.name, v = e.val;
    if (n === "am_done") a.am = 1;
    else if (n === "pm_done") a.pm = 1;
    else if (n === "card_keep") a.kept = 1;
    else if (n === "card_did") a.did = 1;
    else if (n === "card_undo") a.did = 0;
    else if (n === "card_rest") a.rest = 1;
    else if (n === "photo_add" || n === "photo_change") a.photos++;
    else if (n === "days_open") a.days = 1;
    else if (n === "crumb_add") a.crumbs++;
    else if (n === "wrap_open") a.recap = 1;
    if (n === "feed_seen" && v && Number.isInteger(v.n)) a.read += v.n;
    if (n === "share") a.shared++;
    if ((n === "see" && v === 1) || n === "see_double") a.see++;
    if (n === "comment") a.comments++;
    if ((n === "tab" && v === "friends") || (n !== "feed_seen" && area(n) === "Friends") || n === "feed_seen") a.friends = 1;
    if (!SYS.has(n) && n !== "error" && n !== "tab") a.taps = 1;
  }
  return out;
}
// One kind for a day, from what was done on it.
export function dayKind(a) {
  const ci = a.am || a.pm, card = a.did || a.rest;
  if (a.am && a.pm && card) return "The full day";
  if (ci && card) return "Check-ins and the card";
  if (ci) return "Check-ins, no card";
  if (card) return "The card, no check-in";
  if (a.friends) return "Just friends";
  return a.taps ? "Something else" : "Opened and left";
}
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export function didWords(a) {
  const w = [];
  if (a.am) w.push("Morning check-in");
  if (a.rest) w.push("Rest day");
  else if (a.did) w.push("Card done");
  else if (a.kept) w.push("Drew a card, not done");
  if (a.photos) w.push(plural(a.photos, "photo", "photos"));
  if (a.pm) w.push("Evening check-in");
  if (a.read) w.push(`Read ${plural(a.read, "moment", "moments")}`);
  else if (a.friends) w.push("Friends");
  if (a.shared) w.push(`Shared ${a.shared}`);
  if (a.see) w.push(`Said I see you ${a.see === 1 ? "once" : a.see + " times"}`);
  if (a.comments) w.push(plural(a.comments, "comment", "comments"));
  if (a.crumbs) w.push(plural(a.crumbs, "crumb", "crumbs"));
  if (a.days) w.push("Your days");
  if (a.recap) w.push("Weekly recap");
  return w;
}
// A tester's last 14 days (from the day they started), newest first.
function lastDays(t, today, startOf, dayDiff) {
  const n = Math.min(14, Math.max(1, dayDiff(startOf(t), today) + 1)), out = [];
  const [y, m, d] = today.split("-").map(Number);
  for (let i = 0; i < n; i++) { const x = new Date(y, m - 1, d - i); out.push(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`); }
  return out;
}
const dayName = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short" }); };

const clock = (m) => m == null ? "–" : `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, "0")} ${m < 720 ? "am" : "pm"}`;
export const dur = (s) => s == null ? "–" : s < 60 ? `${s} sec` : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} hr ${Math.round((s % 3600) / 60)} min`;
const gapWords = (ms) => ms == null ? "–" : ms < 3600e3 ? `${Math.max(1, Math.round(ms / 6e4))} min` : ms < 48 * 3600e3 ? `${Math.round(ms / 3600e3)} hr` : `${Math.round(ms / 864e5)} days`;

// The whole Usage tab, as page sections. h holds the tester page's own helpers.
export function usageHtml(testers, ev, today, h) {
  const { bars, sec, esc, median, keyOf, dayDiff, pct } = h;
  const V = visits(ev), vOf = (c) => V.filter((v) => v.code === c);
  // Counted from the first day there's anything from this tester (alex 2026-11-30): tester data only goes back to when they
  // joined testing (or the 25 Nov wipe), so counting from the day they started Daydeck showed days that can't be known
  // as "didn't open". Never before the day they started Daydeck.
  const first = {}; ev.forEach((e) => { const k = keyOf(e.t); if (!first[e.code] || k < first[e.code]) first[e.code] = k; });
  const startOf = (t) => { const k = first[t.code] || keyOf(t.joined); return t.started && t.started > k ? t.started : k; };
  const perDay = {};   // code -> day -> visits
  V.forEach((v) => { const k = keyOf(v.t); ((perDay[v.code] = perDay[v.code] || {})[k] = perDay[v.code][k] || []).push(v); });
  const dayRows = Object.values(perDay).flatMap((d) => Object.values(d));
  const known = V.filter((v) => v.known), dayTotals = dayRows.filter((r) => r.every((v) => v.known)).map((r) => r.reduce((s, v) => s + v.secs, 0));
  let html = "";

  // Tiles
  const usualVisits = median(dayRows.map((r) => r.length)), usualLen = median(known.map((v) => v.secs)), usualDay = median(dayTotals);
  html += `<div class="tiles" data-g="usage"><div class="tile"><b>${usualVisits == null ? "–" : usualVisits}</b><span>visits on a usual day</span></div>
    <div class="tile"><b>${dur(usualLen)}</b><span>a usual visit</span></div>
    <div class="tile"><b>${dur(usualDay)}</b><span>time in the app on a usual day</span></div></div>`;
  const afterTiles = html.length;
  if (!V.length) return html + sec("How long has each tester been on Daydeck?", "Fills in as testers open the app.", `<p class="sub">No visits yet.</p>`, "");

  // 1. Each tester
  const rows = testers.map((t) => {
    const vs = vOf(t.code), s = startOf(t), len = Math.max(1, dayDiff(s, today) + 1), d = perDay[t.code] || {}, dk = Object.keys(d);
    // Time a day adds up the visits whose length is known (the app says how long when it's left). It used to need every
    // visit that day known, so one visit the iPhone cut off blanked the whole day.
    const kn = vs.filter((v) => v.known), tot = Object.values(d).filter((r) => r.some((v) => v.known)).map((r) => r.reduce((a, v) => a + (v.known ? v.secs : 0), 0));
    // Usual card time (alex 2026-11-30): the middle of the times they tapped "I did it", counted on Daydeck's day (4am to
    // 4am), so a card done at 1am counts as late that night, not early morning.
    const mine = ev.filter((e) => e.code === t.code), did = mine.filter((e) => e.name === "card_did").map((e) => { const x = new Date(e.t); return (x.getHours() * 60 + x.getMinutes() + 1200) % 1440; });
    const usual = median(did), tk = (e) => keyOf(e.t) === today, todayE = mine.filter(tk);
    const doneT = todayE.filter((e) => e.name === "card_did" && !todayE.some((u) => u.name === "card_undo" && u.t > e.t)).pop();
    const cardToday = doneT ? clock((new Date(doneT.t).getHours() * 60 + new Date(doneT.t).getMinutes())) : todayE.some((e) => e.name === "card_rest") ? "Rest day" : todayE.some((e) => e.name === "card_keep") ? "Drawn, not done" : todayE.length ? "Not drawn" : "Not opened";
    return { t, len, card: usual == null ? null : Math.round(usual + 240) % 1440, cardToday, opened: dk.length, perDay: median(Object.values(d).map((r) => r.length)), visit: median(kn.map((v) => v.secs)), day: median(tot), last: vs.length ? vs[vs.length - 1].t : null, n: vs.length };
  }).sort((a, b) => (b.last || 0) - (a.last || 0));
  const when = (t) => { if (!t) return "–"; const d = dayDiff(keyOf(t), today); return d <= 0 ? "Today" : d === 1 ? "Yesterday" : `${d} days ago`; };
  html += sec("How long has each tester been on Daydeck?", "One row per tester: how many days we have their data for (from their first day testing), how many of those days they opened it, and how they use it on a day they do.",
    `<div class="tbl"><table><thead><tr><th>Tester</th><th>Testing for</th><th>Days opened</th><th>Visits a day</th><th>A visit</th><th>Time a day</th><th>Card today</th><th>Usual card time</th><th>Last open</th></tr></thead><tbody>${rows.map((r) =>
      `<tr><td>${esc(r.t.code)}</td><td>${r.len} day${r.len === 1 ? "" : "s"}</td><td>${r.opened} of ${r.len} (${pct(r.opened, r.len)}%)</td><td>${r.perDay ?? "–"}</td><td>${dur(r.visit)}</td><td>${dur(r.day)}</td><td>${esc(r.cardToday)}</td><td>${clock(r.card)}</td><td>${when(r.last)}</td></tr>`).join("")}</tbody></table></div>
     <p class="note">"Testing for" starts on their first day of tester data, so it matches the grid above. "Days opened" is what other apps call stickiness: the share of those days they came back. Visits a day, A visit and Time a day are each the usual (middle) value, so they won't multiply out exactly: a usual day can have lots of short visits. A visit counts from opening Daydeck to leaving it; back within a minute is the same visit. Time a day adds up the visits whose length is known. Card today is when they tapped "I did it" today (Daydeck's day, from 4am). Usual card time is the middle of all the times they've done it, also from 4am, so a card done at 1am counts as late that night.</p>`,
    "Daydeck is built for two short visits a day, so a good row looks like most days opened, about 2 visits a day, and a few minutes in total. Lots of days but long times can mean a screen is slow or confusing.");

  // 1b. What each tester does each day (alex 2026-11-29: "they could check in and out but not do the card, or scroll the
  // feed but not do their card"). Each day a tester opened Daydeck becomes one kind of day, and each tester's last two
  // weeks are listed day by day with what they did. Built from records tester mode already sends, plus feed_seen.
  const dayAct = dayActivity(ev, keyOf);
  const kinds = {}, byTester = {};
  for (const t of testers) for (const k of Object.keys(perDay[t.code] || {})) {
    const a = (dayAct[t.code] || {})[k] || {}, kind = dayKind(a);
    kinds[kind] = (kinds[kind] || 0) + 1;
    const b = byTester[t.code] = byTester[t.code] || {}; b[kind] = (b[kind] || 0) + 1;
  }
  const opened = Object.values(kinds).reduce((x, y) => x + y, 0);
  const share = (code, f) => { const d = perDay[code] || {}, ks = Object.keys(d); return ks.length ? `${pct(ks.filter((k) => f((dayAct[code] || {})[k] || {})).length, ks.length)}%` : "–"; };
  const mostly = (code) => { const b = byTester[code]; if (!b) return "–"; const [k] = Object.entries(b).sort((x, y) => y[1] - x[1])[0]; return k; };
  const DAY_KINDS = ["The full day", "Check-ins and the card", "Check-ins, no card", "The card, no check-in", "Just friends", "Something else", "Opened and left"];
  html += sec("What does each tester do each day?", "Every day a tester opened Daydeck, sorted into one kind of day by what they did. The table shows how often each tester did each part on the days they opened it, and the kind of day they have most.",
    (opened ? bars(DAY_KINDS.filter((k) => kinds[k]).map((k) => [k, kinds[k]]), opened) : `<p class="sub">No days yet.</p>`) +
    `<div style="height:16px"></div><div class="tbl"><table><thead><tr><th>Tester</th><th>Morning</th><th>Card done</th><th>Evening</th><th>Friends</th><th>Shared</th><th>Mostly</th></tr></thead><tbody>${rows.filter((r) => r.opened).map((r) =>
      `<tr><td>${esc(r.t.code)}</td><td>${share(r.t.code, (a) => a.am)}</td><td>${share(r.t.code, (a) => a.did || a.rest)}</td><td>${share(r.t.code, (a) => a.pm)}</td><td>${share(r.t.code, (a) => a.friends)}</td><td>${share(r.t.code, (a) => a.shared)}</td><td>${esc(mostly(r.t.code))}</td></tr>`).join("")}</tbody></table></div>
     <p class="note">The full day is the morning check-in, the card (or a rest day) and the evening check-in. "Just friends" is a day spent only on Friends: the feed, profiles, sharing or comments. A rest day counts as the card. Each tester's own days are listed below.</p>` +
    `<div class="visits">${rows.filter((r) => r.n).map((r) => `<details><summary><b>${esc(r.t.code)}</b> · mostly ${esc(mostly(r.t.code).toLowerCase())}</summary><ul>${lastDays(r.t, today, startOf, dayDiff).map((k) => {
      const v = (perDay[r.t.code] || {})[k], a = (dayAct[r.t.code] || {})[k] || {};
      if (!v) return `<li><span>${esc(dayName(k))}</span><span class="meta">Didn't open Daydeck</span></li>`;
      const secs = v.every((x) => x.known) ? v.reduce((s, x) => s + x.secs, 0) : null;
      return `<li><span>${esc(dayName(k))} · ${esc(dayKind(a))}</span><span class="meta">${esc(didWords(a).join(" · ") || "Nothing tapped")} · ${v.length} visit${v.length === 1 ? "" : "s"}${secs == null ? "" : `, ${dur(secs)}`}</span></li>`;
    }).join("")}</ul></details>`).join("")}</div>`,
    "this shows what each person is really on Daydeck for. Lots of \"Check-ins, no card\" means the card isn't landing for them; lots of \"Just friends\" means they come for friends, so the card could be nudged from there. Moments read only count from app d186 on.");

  // 0. Every tester's days at a glance, with a filter for what to watch out for (alex 2026-11-30: "is there a better/
  // easier way to show the usage data, so i can make better decisions?" then "yes do grid, but can you also do a filter
  // for things that i should be looking out for?"). Goes first on the tab.
  html = html.slice(0, afterTiles) + gridSection(testers, rows.map((r) => r.t), perDay, dayAct, ev, V, today, { sec, esc, keyOf, dayDiff, startOf }) + html.slice(afterTiles);

  // 2. Coming back after day one
  const ret = [1, 2, 7, 14, 30].map((n) => {
    const ok = testers.filter((t) => dayDiff(startOf(t), today) >= n);
    const back = ok.filter((t) => Object.keys(perDay[t.code] || {}).some((k) => dayDiff(startOf(t), k) === n)).length;
    return [n, back, ok.length];
  });
  const anyBack = testers.filter((t) => dayDiff(startOf(t), today) >= 1), anyBackN = anyBack.filter((t) => Object.keys(perDay[t.code] || {}).some((k) => dayDiff(startOf(t), k) >= 1)).length;
  html += sec("Do people come back after day one?", "Of testers who started long enough ago, how many opened Daydeck again exactly that many days after they started.",
    bars(ret.filter(([, , n]) => n).map(([n, b, all]) => [`${n} day${n === 1 ? "" : "s"} after starting (${b} of ${all})`, pct(b, all)]), 100, "%") +
    `<p class="note">Opened it again on any later day: ${anyBackN} of ${anyBack.length}. ${ret.filter(([, , n]) => !n).length ? "Rows appear once someone has been on Daydeck that long." : ""}</p>`,
    "this is the number most apps watch first (day 1, day 7, day 30). In studies of mental health apps only about 4 in 100 people are still using one after a month, so any tester still here at day 30 is a good sign. A big drop between two rows points at what happened in between.");

  // 3. How often
  const buckets = [1, 2, 3, 4].map((n) => [`${n} visit${n === 1 ? "" : "s"}`, dayRows.filter((r) => r.length === n).length]).concat([["5 or more", dayRows.filter((r) => r.length >= 5).length]]);
  const hours = Array(24).fill(0); V.forEach((v) => hours[new Date(v.t).getHours()]++);
  const gaps = []; testers.forEach((t) => { const vs = vOf(t.code); for (let i = 1; i < vs.length; i++) gaps.push(vs[i].t - vs[i - 1].end); });
  const fromNudge = V.filter((v) => v.nudge).length;
  html += sec("How often do people open it?", "Visits on each day someone opened Daydeck, what time of day visits start, and how long people go between visits. Leaving and coming back within a minute counts as one visit.",
    bars(buckets, dayRows.length) + `<div style="height:16px"></div><p class="note">When visits start</p>` + bars(hours.map((n, hr) => [`${hr % 12 || 12} ${hr < 12 ? "am" : "pm"}`, n]).filter((r) => r[1])) +
    `<p class="note">${V.length} visits in all. Usual time between visits: ${gapWords(median(gaps))}. Started from a notification: ${fromNudge} (${pct(fromNudge, V.length)}%).</p>`,
    "most apps say how often matters more than how long. For Daydeck two clusters, morning and evening, mean the routine has stuck. Lots of 1-visit days means people do one half of the day and skip the other.");

  // 4. How long
  const LEN = [["Under 10 sec", 0, 10], ["10 to 30 sec", 10, 30], ["30 sec to 1 min", 30, 60], ["1 to 2 min", 60, 120], ["2 to 5 min", 120, 300], ["5 to 15 min", 300, 900], ["Over 15 min", 900, Infinity]];
  const did = (v, a) => v.areas.has(a), ci = known.filter((v) => did(v, "Morning check-in") || did(v, "Evening check-in")), glance = known.filter((v) => !v.taps);
  html += sec("How long do people stay?", "How long Daydeck stays open each visit, from opening it to leaving it.",
    known.length ? bars(LEN.map(([l, lo, hi]) => [l, known.filter((v) => v.secs >= lo && v.secs < hi).length]), known.length) +
      `<p class="note">A usual visit with a check-in: ${dur(median(ci.map((v) => v.secs)))}. A usual visit where nothing was tapped: ${dur(median(glance.map((v) => v.secs)))}. Known for ${known.length} of ${V.length} visits.</p>`
      : `<p class="sub">Starts filling in once testers have app d134, the version that says how long the app was open.</p>`,
    "longer isn't better here. Daydeck should be quick: a check-in in about a minute, a card in a few. Lots of visits under 10 seconds with nothing tapped means people open it to look and leave, which is fine if home tells them what they need.");

  // 5. What people do
  const withAreas = V.filter((v) => v.taps), counts = {}; withAreas.forEach((v) => v.areas.forEach((a) => (counts[a] = (counts[a] || 0) + 1)));
  const combos = {}; withAreas.forEach((v) => { const k = ORDER.filter((a) => v.areas.has(a)).join(" + "); combos[k] = (combos[k] || 0) + 1; });
  const tabs = {}; V.forEach((v) => v.tabs.forEach((t) => (tabs[t] = (tabs[t] || 0) + 1)));
  const NAMES = { today: "Today", friends: "Friends", you: "You" };
  html += sec("What do people do each visit?", "For every visit, which parts of Daydeck were used. A visit can use several.",
    bars([["Just looked (nothing tapped)", V.length - withAreas.length]].concat(ORDER.filter((a) => counts[a]).map((a) => [a, counts[a]])), V.length) +
    `<div style="height:16px"></div><p class="note">Most common visits</p>` + bars(Object.entries(combos).sort((a, b) => b[1] - a[1]).slice(0, 6), withAreas.length) +
    (Object.keys(tabs).length ? `<p class="note">Visits that moved to another tab: ${Object.entries(tabs).map(([k, n]) => `${esc(NAMES[k] || k)} ${n}`).join(", ")}.</p>` : ""),
    "the most common visits are Daydeck's real loop. If \"Just looked\" is high, people are checking in on the app without anything to do; if a part is rarely used, it may be hard to find.");

  // 5b. When the card gets done (alex 2026-11-26): the time "I did it" was tapped, how long after keeping the card,
  // and whether it was done in the same visit it was drawn.
  const doneE = ev.filter((e) => e.name === "card_did"), keepE = ev.filter((e) => e.name === "card_keep");
  const after = doneE.map((d) => { const k = keepE.filter((e) => e.code === d.code && e.t <= d.t && keyOf(e.t) === keyOf(d.t)).pop(); return k ? d.t - k.t : null; }).filter((x) => x != null);
  const sameVisit = doneE.filter((d) => V.some((v) => v.code === d.code && v.t <= d.t && d.t <= v.end && keepE.some((e) => e.code === d.code && e.t >= v.t && e.t <= d.t))).length;
  const PART = [["Morning (before 12)", 4, 12], ["Afternoon (12 to 5 pm)", 12, 17], ["Evening (5 to 9 pm)", 17, 21], ["Night (after 9 pm)", 21, 28]];
  const hr = (t) => { const x = new Date(t).getHours(); return x < 4 ? x + 24 : x; };
  const AFTER = [["Under 30 min", 0, 30], ["30 min to 2 hr", 30, 120], ["2 to 6 hr", 120, 360], ["Over 6 hr", 360, Infinity]];
  const doneHours = Array(24).fill(0); doneE.forEach((e) => doneHours[new Date(e.t).getHours()]++);
  html += sec("When do people do their card?", "The time testers tapped \"I did it\", and how long that came after keeping the card that morning.",
    doneE.length ? bars(PART.map(([l, lo, hi]) => [l, doneE.filter((e) => hr(e.t) >= lo && hr(e.t) < hi).length]), doneE.length) +
      `<div style="height:16px"></div><p class="note">How long after keeping the card</p>` + bars(AFTER.map(([l, lo, hi]) => [l, after.filter((ms) => ms / 6e4 >= lo && ms / 6e4 < hi).length]), after.length) +
      `<div style="height:16px"></div><p class="note">Hour by hour</p>` + bars(doneHours.map((n, h) => [`${h % 12 || 12} ${h < 12 ? "am" : "pm"}`, n]).filter((r) => r[1])) +
      `<p class="note">${doneE.length} card${doneE.length === 1 ? "" : "s"} done. Usual time after keeping it: ${gapWords(median(after))}. Done in the same visit it was drawn: ${sameVisit} (${pct(sameVisit, doneE.length)}%). Each tester's usual time is in the table above.</p>`
      : `<p class="sub">No cards done yet.</p>`,
    "lots done in the same visit means people pick cards they can do on the spot; most done in the evening means the card waits for after work or uni, which is when card reminders should land. Cards done many hours later show the card is carried through the day.");

  // 6. Recent visits
  const fmt = (t) => new Date(t).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  html += sec("Recent visits", "Each tester's last 15 visits, newest first: when, how long, and what they did. Tap a tester to open their list.",
    `<div class="visits">${rows.filter((r) => r.n).map((r) => `<details><summary><b>${esc(r.t.code)}</b> · ${r.n} visit${r.n === 1 ? "" : "s"}</summary><ul>${vOf(r.t.code).slice(-15).reverse().map((v) =>
      `<li><span>${esc(fmt(v.t))}${v.nudge ? " · from a notification" : ""}</span><span class="meta">${v.known ? dur(v.secs) : "length unknown"} · ${v.taps ? esc(ORDER.filter((a) => v.areas.has(a)).join(", ")) : "just looked"}${v.errors ? ` · ${v.errors} error${v.errors === 1 ? "" : "s"}` : ""}</span></li>`).join("")}</ul></details>`).join("")}</div>`,
    "");

  // 7. Running smoothly
  const errV = V.filter((v) => v.errors).length, sync = ev.filter((e) => e.name === "sync_error").length;
  const vers = {}; testers.forEach((t) => (vers[t.version || "?"] = (vers[t.version || "?"] || 0) + 1));
  html += sec("Does it run smoothly?", "Visits where the app hit an error, backup errors, and which app version each tester is on.",
    bars([["Visits with no errors", V.length - errV], ["Visits with an error", errV]], V.length) +
    `<p class="note">Error-free visits: ${pct(V.length - errV, V.length)}%. Backup errors: ${sync}. App versions: ${Object.entries(vers).map(([k, n]) => `${esc(k)} (${n})`).join(", ")}.</p>`,
    "other apps aim for 99% or more error-free. The errors themselves (what went wrong) are listed on the Overview tab. Testers on an old version won't have the newest fixes or the visit length.");
  return html;
}
