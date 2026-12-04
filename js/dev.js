// Dev tools (alex 2026-11-28: "make @test a dev account, so it can simulate days, simulate features"). Only for accounts
// the service marks dev (DEV_NAMES in push/accounts.js); nobody else ever sees the button or the sheet. Everything here
// works on this phone's own data, the way a real day would be written, so levels, boxes, Your days and the weekly recap
// react to it as they would for anyone. Days it makes carry dev: 1 so "Remove simulated days" can take them away again.
// The clock and the "Real levels" switch live under st.test, which never leaves the phone (js/sync.js SKIP).
// Dev accounts are always test accounts too, so tester mode never records or sends anything from them.
import { h, dayKey, addDays, keyDate, DAY_NAME, MONTH } from "./util.js";
import { now, setOffsetDays, DAY } from "./clock.js";
import * as store from "./store.js";
import * as account from "./account.js";
import * as levels from "./levels.js";
import * as deck from "./deck.js";
import { FEELINGS, band } from "./words.js";
import { makeSample } from "./sample.js";
import { openSheet } from "./ui.js";
import * as levelup from "./levelup.js";
import * as tips from "./tips.js";
import * as wrapped from "./wrapped.js";
import { openBox, waiting as boxesWaiting } from "./boxes.js";
import * as crumbs from "./crumbs.js";
import * as notifCard from "./notif-card.js";
import * as later from "./later.js";
import * as sandbox from "./sandbox.js";
import { SLEEP_TAGS } from "./words.js";
import { morning, evening } from "./checkin.js";
import { openDraw } from "./draw.js";
import * as guide from "./guide.js";
import { previewNew } from "./friends.js";
import * as focus from "./focus.js";

// A dev account, or a new-user rehearsal it started (js/sandbox.js: the pretend new person has no dev account of its own).
export const isDev = () => { const u = account.user(); return !!((u && u.dev) || sandbox.on()); };

const T = () => { const s = store.get(); return (s.test = s.test || { offset: 0 }); };
// The clock: test mode already moves now() by st.test.offset days; dev tools use parts of a day too.
function shift(days) { const t = T(); t.offset = (t.offset || 0) + days; setOffsetDays(t.offset); store.save(); }
function toHour(hr) {   // the simulated day (it starts at 4am, like dayKey), at this hour
  const d = keyDate(dayKey()); d.setHours(hr, 0, 0, 0); if (hr < 4) d.setDate(d.getDate() + 1);
  shift((d.getTime() - now()) / DAY);
}
export function realTime() { T().offset = 0; setOffsetDays(0); store.save(); }

// ---------- Simulated check-ins, written like the real ones ----------
const pick = (a) => a[Math.floor(Math.random() * a.length)];
function day(k) { const d = store.day(k); d.dev = 1; const s = store.get(); if (!s.started || s.started > k) s.started = k; return d; }
export function morningFor(k, rested = 2 + Math.floor(Math.random() * 2)) {
  const d = day(k), bed = 22 * 60 + 30 + Math.floor(Math.random() * 13) * 5, wake = (bed + 7 * 60 + 30 + Math.floor(Math.random() * 13) * 5) % 1440;
  d.sleep = { bed: bed % 1440, wake, rested, tags: [] };
}
export function drawFor(k) {
  const d = day(k); if (d.rest || (d.card && d.card.id)) return;
  const ids = deck.draw3([], k); if (ids.length < 1) return;
  d.card = { id: ids[0], hands: [ids] };
  const p = deck.card(ids[0]).pillar; d.pil = [p].concat((d.pil || []).filter((x) => x !== p));
}
export function cardDoneFor(k) {
  const d = day(k); if (d.rest) return;
  if (!d.card || !d.card.id) drawFor(k);
  if (!d.card || !d.card.id) return;
  const felt = [pick(deck.feltMain(deck.card(d.card.id).pillar))];
  Object.assign(d.card, { done: true, felt, how: deck.howFromFelt(felt) });
}
export function eveningFor(k, mood = 3 + Math.floor(Math.random() * 3)) {
  const d = day(k), pool = FEELINGS.filter((w) => w[1] === band(mood));
  d.mood = mood; d.feel = [...new Set([pick(pool)[0], pick(pool)[0]])];
}
export function fullDay(k) { morningFor(k); cardDoneFor(k); eveningFor(k); }
export function restFor(k) { const d = day(k); delete d.card; d.rest = true; }
export function clearDay(k) { delete store.get().days[k]; }
// Today empty again, with the clock at 8 am on the simulated day, so home starts at Start your day.
export function startToday() { toHour(8); clearDay(dayKey()); }
// ---------- Types of day (alex 2026-11-29: "simulate types of days") ----------
// Each type writes the day the way a person having that day would: how they slept, the card, how it felt, the evening.
// mood 0-6 (Awful … Great), rested 0-4, hours asleep, card: "done" / "drawn" / "rest" / null, felt words.
export const DAY_TYPES = {
  great: { name: "Great day", mood: 6, rested: 4, hrs: 8.25, card: "done", felt: ["Enjoyed it", "More energy"] },
  good: { name: "Good day", mood: 5, rested: 3, hrs: 7.75, card: "done", felt: ["Enjoyed it"] },
  okay: { name: "Okay day", mood: 3, rested: 2, hrs: 7, card: "done", felt: ["Glad it's done"] },
  low: { name: "Low day", mood: 2, rested: 1, hrs: 6, card: "done", felt: ["Hard"], tags: 1 },
  rough: { name: "Rough day", mood: 1, rested: 1, hrs: 5.5, card: "drawn", tags: 2 },
  awful: { name: "Awful day", mood: 0, rested: 0, hrs: 4.5, card: null, tags: 2 },
  rest: { name: "Rest day", mood: 3, rested: 2, hrs: 8.5, card: "rest" },
  badnight: { name: "Bad night, okay day", mood: 3, rested: 0, hrs: 4.75, card: "done", felt: ["Proud of myself"], tags: 2 },
  morning: { name: "Morning only", rested: 2, hrs: 7, card: null, noEvening: 1 },
  cardonly: { name: "Card, no evening", rested: 3, hrs: 7.5, card: "done", felt: ["Calmer"], noEvening: 1 },
  missed: { name: "Missed day" },
};
export function typedDay(k, type) {
  const T0 = DAY_TYPES[type]; if (!T0) return;
  clearDay(k);
  if (type === "missed") return;
  const d = day(k), bed = 23 * 60 - Math.round(((T0.hrs - 7) * 60) / 2 / 5) * 5, wake = (bed + Math.round((T0.hrs * 60) / 5) * 5) % 1440;
  d.sleep = { bed: (bed + 1440) % 1440, wake, rested: T0.rested, tags: SLEEP_TAGS.slice(0, T0.tags || 0) };
  if (T0.card === "rest") d.rest = true;
  else if (T0.card) {
    drawFor(k);
    if (T0.card === "done" && d.card && d.card.id) Object.assign(d.card, { done: true, felt: T0.felt.slice(), how: deck.howFromFelt(T0.felt) });
  }
  if (!T0.noEvening && T0.mood != null) eveningFor(k, T0.mood);
  if (crumbsOnDays()) crumbsFor(k);
}
// ---------- Crumbs (alex 2026-12-04: "simulate crumbs too") ----------
// A few crumbs through a day, near how the day went (or anywhere when there's no evening yet); today's stay before now.
// Uses the day as it is, so a real today is never marked made up.
const CRUMB_HOURS = [9, 11, 13, 15, 17, 19, 21];
const CRUMB_NOTES = ["Coffee with a friend", "Long meeting", "Walked home", "Tired after lunch", "Good chat", ""];
export function crumbsFor(k, n = 2 + Math.floor(Math.random() * 3)) {
  const d = store.get().days[k] || day(k), mood = d.mood, at = keyDate(k), list = (d.crumbs = d.crumbs || []);
  const hours = CRUMB_HOURS.filter((hr) => { const t = new Date(at); t.setHours(hr, Math.floor(Math.random() * 50), 0, 0); return t.getTime() < now(); });
  for (const hr of hours.sort(() => Math.random() - 0.5).slice(0, n).sort((a, b) => a - b)) {
    const t = new Date(at); t.setHours(hr, Math.floor(Math.random() * 50), 0, 0);
    if (list.some((c) => c.t === t.getTime())) continue;
    const near = mood != null ? band(mood) : 1 + Math.floor(Math.random() * 3);
    const f = Math.random() < 0.1 ? -1 : Math.max(0, Math.min(4, near + Math.floor(Math.random() * 3) - 1));
    const note = Math.random() < 0.3 ? CRUMB_NOTES[Math.floor(Math.random() * CRUMB_NOTES.length)] : "";
    list.push(note ? { t: t.getTime(), f, n: note } : { t: t.getTime(), f });
  }
  list.sort((a, b) => a.t - b.t);
  if (!list.length) delete d.crumbs;
}
export function clearCrumbs(k) { const d = store.get().days[k]; if (d) delete d.crumbs; }
// Made-up days (types of day, week and month) get crumbs too while this is on. Kept on this phone only.
export const crumbsOnDays = () => !!T().crumbs;
export function setCrumbsOnDays(on) { T().crumbs = !!on; store.save(); }

// A week of days, oldest first, ending yesterday.
export const WEEKS = {
  good: { name: "Good week", days: ["good", "great", "okay", "good", "rest", "good", "great"] },
  rough: { name: "Rough week", days: ["low", "rough", "okay", "awful", "low", "missed", "rough"] },
  mixed: { name: "Up and down", days: ["great", "low", "okay", "rough", "good", "badnight", "okay"] },
  patchy: { name: "Patchy week", days: ["good", "missed", "morning", "missed", "cardonly", "okay", "missed"] },
};
export function typedWeek(k, w) { WEEKS[w].days.forEach((t, i) => typedDay(addDays(k, i - 7), t)); }

// ---------- Types of month (alex 2026-12-04: "make types of months simulated (low and then high)… make it more
// editable") ----------
// A month is four weeks ending yesterday, each with its own feel, so it can be shaped week by week; a preset only fills
// the four weeks in. Each week's feel is a mix of days (shuffled, so no two months look the same); how often they
// check in then leaves some days out.
export const MONTH_WEEKS = {
  good: { name: "Good", days: ["good", "great", "good", "okay", "good", "rest", "great"] },
  okay: { name: "Okay", days: ["okay", "good", "okay", "low", "okay", "rest", "okay"] },
  low: { name: "Low", days: ["low", "okay", "low", "rough", "low", "badnight", "low"] },
  rough: { name: "Rough", days: ["rough", "low", "awful", "rough", "low", "rough", "okay"] },
  mixed: { name: "Up and down", days: WEEKS.mixed.days },
  patchy: { name: "Patchy", days: WEEKS.patchy.days },
};
export const MONTHS = {
  lowhigh: { name: "Low, then high", weeks: ["rough", "low", "okay", "good"] },
  highlow: { name: "High, then low", weeks: ["good", "okay", "low", "rough"] },
  dip: { name: "A dip in the middle", weeks: ["good", "low", "rough", "okay"] },
  steady: { name: "Steady", weeks: ["okay", "okay", "okay", "okay"] },
  updown: { name: "Up and down", weeks: ["good", "low", "good", "low"] },
  good: { name: "Good month", weeks: ["good", "good", "okay", "good"] },
  rough: { name: "Rough month", weeks: ["rough", "low", "rough", "low"] },
};
// How often they check in: how many days a week are left out (missed).
export const OFTEN = { every: { name: "Every day", miss: 0 }, most: { name: "Most days", miss: 1 }, some: { name: "Some days", miss: 3 } };
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// The days a month would be, oldest first (28 day types), without writing them.
export function monthDays(weeks, often = "every") {
  const miss = (OFTEN[often] || OFTEN.every).miss;
  return weeks.flatMap((w) => {
    const days = shuffle((MONTH_WEEKS[w] || MONTH_WEEKS.okay).days);
    shuffle([0, 1, 2, 3, 4, 5, 6]).slice(0, miss).forEach((i) => { days[i] = "missed"; });
    return days;
  });
}
export function typedMonth(k, weeks, often) { monthDays(weeks, often).forEach((t, i) => typedDay(addDays(k, i - 28), t)); }
// What the month editor holds, kept on this phone only.
export function monthPlan() { const t = T(); return (t.month = t.month && Array.isArray(t.month.weeks) && t.month.weeks.length === 4 ? t.month : { weeks: MONTHS.lowhigh.weeks.slice(), often: "every" }); }

// ---------- New-user rehearsal (js/sandbox.js) ----------
// Sets this phone's real data aside and starts again as a brand-new person, at a chosen hour (null: now), so setup and
// the first days can be gone through for real. The first start keeps the real data; starting over from inside a
// rehearsal keeps that same real copy. Ending puts the real data back exactly as it was.
const appKeys = () => Object.keys(localStorage).filter((x) => x.startsWith("daydeck") && !x.startsWith("daydeck-tester-"));
export function startNewUser(hr = null) {
  if (!sandbox.on()) { const real = {}; appKeys().forEach((x) => (real[x] = localStorage.getItem(x))); localStorage.setItem(sandbox.REAL, JSON.stringify(real)); }
  appKeys().forEach((x) => localStorage.removeItem(x));
  localStorage.setItem(sandbox.FLAG, "1");
  if (hr != null) {   // the pretend clock, so day one can start in the morning, the afternoon or late at night
    const n = new Date(Date.now() - 4 * 3600e3), at = new Date(n.getFullYear(), n.getMonth(), n.getDate(), hr, 0, 0, 0); if (hr < 4) at.setDate(at.getDate() + 1);
    localStorage.setItem("daydeck", JSON.stringify({ test: { offset: (at.getTime() - Date.now()) / DAY } }));
  }
  try { indexedDB.deleteDatabase("daydeck-photos-sandbox"); } catch { /* none yet */ }
  store.freeze();
}
export function endNewUser() {
  let real = null; try { real = JSON.parse(localStorage.getItem(sandbox.REAL)); } catch { /* none */ }
  if (real) { appKeys().forEach((x) => localStorage.removeItem(x)); Object.entries(real).forEach(([x, v]) => localStorage.setItem(x, v)); }
  localStorage.removeItem(sandbox.FLAG); localStorage.removeItem(sandbox.REAL);
  try { indexedDB.deleteDatabase("daydeck-photos-sandbox"); } catch { /* none */ }
  store.freeze();
}
const reload = () => location.reload();
// A thin line at the very top while rehearsing, over everything (setup too), so it's never mistaken for the real account.
export function banner() {
  document.querySelector(".dev-banner")?.remove();
  if (sandbox.on()) document.body.append(h("div.dev-banner", { "aria-hidden": "true" }, `New-user rehearsal · any email · code ${sandbox.CODE}`));
}

// Removes every day dev tools or test mode made up (dev: 1 or sample: 1). Real days are never touched.
export function removeSimulated() {
  const s = store.get(); let n = 0;
  for (const [k, d] of Object.entries(s.days)) if (d && (d.dev || d.sample)) { delete s.days[k]; n++; }
  const left = Object.keys(s.days).sort(); s.started = left.length ? (s.started && s.started <= left[0] ? s.started : left[0]) : s.started;
  return n;
}

// ---------- Cards waiting behind today's card (js/later.js) ----------
// The stack is worked out from earlier days' cards, so a waiting card is made by putting a date or week card on an
// earlier day: one that's free (no card, or only made-up data), and recent enough for that kind to still wait.
function freeDay(k, maxBack) {
  const days = store.get().days;
  for (let i = 1; i <= maxBack; i++) { const f = addDays(k, -i), d = days[f]; if (!d || !(d.card && d.card.id) || (d.dev && !later.kindOf(d.card.id))) return f; }
  return null;
}
const laterIds = (kind) => Object.keys(later.LATER).map(Number).filter((n) => later.LATER[n].k === kind && deck.card(n));
// whenIn: days from k to the date (0 = today), or null for "Not set yet".
export function addDateCard(k, whenIn) {
  const f = freeDay(k, whenIn == null ? later.UNSET_DAYS : 6); if (!f) return false;
  const used = later.stack(k).map((x) => x.id), id = pick(laterIds("date").filter((n) => !used.includes(n)));
  const d = day(f); delete d.rest;
  d.card = { id, hands: [[id]], done: true, felt: ["Enjoyed it"], how: deck.howFromFelt(["Enjoyed it"]) };
  if (whenIn == null) d.card.nodate = 1; else d.card.when = addDays(k, whenIn);
  return true;
}
export function addWeekCard(k) {
  const f = freeDay(k, later.WEEK - 1); if (!f) return false;
  const used = later.stack(k).map((x) => x.id), id = pick(laterIds("week").filter((n) => !used.includes(n) && (later.LATER[n].n || 1) > 1));
  const d = day(f); delete d.rest;
  d.card = { id, hands: [[id]], done: true, ticks: [f], felt: ["Enjoyed it"], how: deck.howFromFelt(["Enjoyed it"]) };
  return true;
}
// Takes away every card waiting behind today's card, so the stack can be built again (alex 2026-12-04: it only took
// made-up ones, so a card really drawn on the dev account stayed). Only on a dev account, whose days are made up
// for testing. Friends' invites stay: they live on the service ("Not this time" answers those).
export function clearStack(k) {
  if (!isDev()) return 0;
  const days = store.get().days; let n = 0;
  for (const x of later.stack(k)) { const d = days[x.f]; if (d && d.card && d.card.id === x.id) { delete d.card; n++; } }
  return n;
}

// ---------- Levels ----------
// Points needed to stand at the start of level lv.
const startOf = (lv) => { let p = 0; for (let i = 1; i < lv; i++) p += levels.need(i); return p; };
// Jumps to a level by moving the starting line (levels.base); nothing else changes. quiet: no level-up moment.
export function setLevel(lv, { quiet = true } = {}) {
  const s = store.get(), m = (s.levels = s.levels || {});
  lv = Math.max(1, Math.min(30, lv));
  m.base = levels.earned(s) + (m.l1 || 0) - startOf(lv);
  if (quiet || lv <= (m.seen || 1)) m.seen = lv;
  m.opened = Math.min(m.opened || 0, lv - 1);
  store.save();
}
// "Real levels": every feature opens only at its level, ignoring test-account opening, tips already seen and keepAll,
// so locks and unlocks can be seen as a new person would (levels.isOpen reads it).
export const strict = () => !!T().strict;
export function setStrict(on) { T().strict = !!on; store.save(); }
// Takes away boxes waiting to be opened (alex 2026-12-04: "make boxes to open removable"): level boxes are skipped as
// if opened (nothing inside is given), friend boxes are dropped. One at a time (level boxes first), or all.
export function removeBox(all = false) {
  const m = store.get().levels = store.get().levels || {}, b = store.get().boxes = store.get().boxes || {};
  let n = 0;
  while ((all || n < 1) && levels.packsWaiting() > 0) { m.opened = (m.opened || 0) + 1; n++; }
  while ((all || n < 1) && b.friend && b.friend.length) { b.friend.shift(); n++; }
  if (b.friend && !b.friend.length) delete b.friend;
  store.save();
  return n;
}
export function giveBox() { const m = store.get().levels = store.get().levels || {}; m.opened = (m.opened || 0) - 1; store.save(); }
export function resetTips() { const m = store.get().levels = store.get().levels || {}; m.tips = {}; m.keepAll = false; store.save(); }

// ---------- The button and the sheet ----------
// Hidden unless switched on in Dev tools (alex 2026-12-04: "make the dev button hidden"), so a dev phone looks like
// anyone's. Press and hold the daydeck wordmark on Today to open Dev tools. Kept on this phone only (st.test.showBtn).
// A rehearsal always shows it, so there's a clear way back to the real account.
export const showBtn = () => !!T().showBtn;
export function setShowBtn(on) { T().showBtn = !!on; store.save(); }
export function button(rerender) {
  if (!isDev()) return null;
  banner();
  if (!sandbox.on() && !showBtn()) return null;
  return h("button.devbtn" + (sandbox.on() ? ".rehearse" : ""), { "aria-label": "Dev tools", onclick: () => open(rerender) }, sandbox.on() ? "DEV · NEW" : "DEV");
}

export function open(rerender) {
  const redo = () => rerender && rerender();
  openSheet((panel, close) => {
    const act = (fn, { shut = false } = {}) => () => { fn(); store.save(); redo(); shut ? close("done") : draw(); };
    const b = (label, fn, opts) => h("button.dev-chip", { onclick: act(fn, opts) }, label);
    const afterClose = (fn) => () => { close("done"); setTimeout(fn, 350); };
    const chip = (label, fn) => h("button.dev-chip", { onclick: afterClose(fn) }, label);
    const sec = (title, ...rows) => h("div.dev-sec", null, h("h3", null, title), ...rows);
    const row = (...kids) => h("div.dev-row", null, ...kids);
    const draw = () => {
      const st = store.get(), k = dayKey(), d = st.days[k] || {}, t = new Date(now()), lv = levels.level(), off = T().offset || 0;
      const when = `${DAY_NAME[t.getDay()]} ${t.getDate()} ${MONTH[t.getMonth()]}, ${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`;
      const today = [d.sleep ? "morning ✓" : "morning –", d.rest ? "rest day" : d.card && d.card.id ? (d.card.done ? "card done ✓" : "card drawn") : "no card", d.mood != null ? "evening ✓" : "evening –"].join(" · ");
      const sims = Object.values(st.days).filter((x) => x && (x.dev || x.sample)).length;
      panel.replaceChildren(
        h("span.grabber", { "aria-hidden": "true" }),
        h("h2", null, "Dev tools"),
        h("p.dev-note", null, sandbox.on() ? "Rehearsing as a new user. Nothing leaves the phone, and your real account comes back as it was." : "Only this account sees these. Made-up days back up like real ones; remove them below."),
        sec("New user", sandbox.on()
          ? h("p.dev-now", null, "Sign up with any email and the code ", h("b", null, sandbox.CODE), ". An email with +back in it acts as \"I already have an account\". The username \"taken\" shows a taken name.")
          : h("p.dev-now", null, "Start again as a brand-new person: setup, sign-up with a dummy email and code, and the first days. Your real account is set aside on this phone and nothing is sent."),
          row(b(sandbox.on() ? "Start over now" : "Start as new user now", () => { startNewUser(); reload(); }),
            b("… at 8 am", () => { startNewUser(8); reload(); }), b("… at 1 pm", () => { startNewUser(13); reload(); }), b("… at 9 pm", () => { startNewUser(21); reload(); })),
          sandbox.on() ? row(b("Back to my real account", () => { endNewUser(); reload(); })) : null),
        sec("Time", h("p.dev-now", null, when, off ? h("span", null, ` · ${off > 0 ? "+" : ""}${(Math.round(off * 10) / 10)} days`) : h("span", null, " · real time")),
          row(b("− 1 day", () => shift(-1)), b("+ 1 day", () => shift(1)), b("+ 1 week", () => shift(7)), b("+ 3 hours", () => shift(0.125))),
          row(b("8 am", () => toHour(8)), b("1 pm", () => toHour(13)), b("8 pm", () => toHour(20)), b("11 pm", () => toHour(23)), b("Real time", realTime))),
        sec("Today", h("p.dev-now", null, today),
          row(b("Morning check-in", () => morningFor(k)), b("Draw card", () => drawFor(k)), b("Card done", () => cardDoneFor(k)), b("Evening check-in", () => eveningFor(k))),
          row(b("Full day", () => fullDay(k)), b("Rest day", () => restFor(k)), b("Full day, then next day", () => { fullDay(k); shift(1); }), b("Clear today", () => clearDay(k))),
          // alex 2026-12-04: "start from the start… capture what it's like to check in": an empty today at 8 am, so home
          // shows Start your day and the real morning runs from the card.
          row(b("Start today from the beginning", () => startToday(), { shut: true }))),
        sec("Type of day", h("p.dev-now", null, "Today becomes:"),
          row(...Object.entries(DAY_TYPES).map(([id, x]) => b(x.name, () => typedDay(k, id)))),
          h("p.dev-now", null, "The last 7 days become:"),
          row(...Object.entries(WEEKS).map(([id, x]) => b(x.name, () => typedWeek(k, id))))),
        sec("Type of month", h("p.dev-now", null, "The last 4 weeks, week by week. Pick a shape, change any week, then make it."),
          row(...Object.entries(MONTHS).map(([id, x]) => h("button.dev-chip" + (monthPlan().weeks.join() === x.weeks.join() ? ".on" : ""), { onclick: () => { monthPlan().weeks = x.weeks.slice(); store.save(); draw(); } }, x.name))),
          ...monthPlan().weeks.map((w, i) => h("label.dev-pick", null, h("span", null, ["4 weeks ago", "3 weeks ago", "2 weeks ago", "Last week"][i]),
            h("select.dev-sel", { onchange: (e) => { monthPlan().weeks[i] = e.target.value; store.save(); draw(); } },
              ...Object.entries(MONTH_WEEKS).map(([id, x]) => h("option", { value: id, selected: id === w }, x.name))))),
          h("label.dev-pick", null, h("span", null, "Checks in"),
            h("select.dev-sel", { onchange: (e) => { monthPlan().often = e.target.value; store.save(); draw(); } },
              ...Object.entries(OFTEN).map(([id, x]) => h("option", { value: id, selected: id === monthPlan().often }, x.name)))),
          row(b("Make the last 4 weeks", () => { const m = monthPlan(); typedMonth(k, m.weeks, m.often); }))),
        sec("Cards on home", h("p.dev-now", null, (() => { const w = later.stack(k); return w.length ? `${w.length} of ${later.MAX_WAIT} waiting: ${w.map((x) => `${x.label} (${x.status})`).join(", ")}` : `None waiting (up to ${later.MAX_WAIT} behind today's card)`; })()),
          row(b("Date card today", () => addDateCard(k, 0)), b("Date in 3 days", () => addDateCard(k, 3)), b("Date not set yet", () => addDateCard(k, null)), b("Week card", () => addWeekCard(k))),
          row(b("Clear waiting cards", () => clearStack(k)))),
        // The week's focus (alex 2026-12-04: "let them change the focus by will", for screenshots): the picker any day,
        // starting this week; which week of it; or none.
        sec("Week's focus", h("p.dev-now", null, focus.on() ? `${focus.title(focus.get())} · week ${focus.weekNo(k)}${focus.get().p2 ? ` · a little ${focus.title({ p: focus.get().p2, m: focus.get().m2 })}` : ""}` : "No focus"),
          row(chip("Change the focus", () => focus.pick({ why: "dev", onDone: (y) => { if (y) redo(); } })),
            ...(focus.on() ? [1, 2, 3, 6].map((n) => b(`Week ${n}`, () => { st.focus.from = addDays(focus.monday(k), -7 * (n - 1)); })) : []),
            focus.on() ? b("No focus", () => { delete st.focus; }) : null)),
        sec("Past days", h("p.dev-now", null, `${Object.keys(st.days).length} days kept · ${sims} made up`),
          row(b("Last 7 days", () => { for (let i = 7; i >= 1; i--) fullDay(addDays(k, -i)); }), b("Last 28 days", () => { for (let i = 28; i >= 1; i--) fullDay(addDays(k, -i)); }),
            b("2 months (no points)", () => { Object.assign(st.days, makeSample(60)); if (!st.started) st.started = Object.keys(st.days).sort()[0]; })),
          row(b("Remove simulated days", () => removeSimulated()))),
        sec("Levels", h("p.dev-now", null, `Level ${lv.level} · ${lv.into} of ${lv.need} points · ${boxesWaiting()} ${boxesWaiting() === 1 ? "box" : "boxes"} waiting`),
          row(b("− 1 level", () => setLevel(lv.level - 1)), b("+ 1 level (with its moment)", () => setLevel(lv.level + 1, { quiet: false }), { shut: true })),
          row(...[1, 2, 3, 4, 5, 6, 8].map((n) => b(`Level ${n}`, () => setLevel(n)))),
          row(b("Give a box", giveBox), chip("Open a box", () => { if (boxesWaiting() < 1) giveBox(); openBox(redo); })),
          row(b("Remove a box", () => removeBox()), b("Remove all boxes", () => removeBox(true)))),
        sec("Crumbs", h("p.dev-now", null, `${crumbs.isOn() ? "On" : "Off"} · ${crumbs.ofDay(k).length} today`),
          row(crumbs.isOn() ? b("Turn Crumbs off", () => crumbs.setOn(false, "dev")) : b("Turn Crumbs on", () => crumbs.setOn(true, "dev")),
            b("Add a few to today", () => crumbsFor(k)), b("Last 7 days", () => { for (let i = 7; i >= 1; i--) crumbsFor(addDays(k, -i)); }), b("Clear today's crumbs", () => clearCrumbs(k))),
          h("label.dev-switch", null, h("input", { type: "checkbox", checked: crumbsOnDays(), onchange: (e) => { setCrumbsOnDays(e.target.checked); draw(); } }),
            h("span", null, h("b", null, "Crumbs on made-up days"), h("br"), "Types of day, week and month drop a few crumbs too."))),
        sec("Features",
          h("label.dev-switch", null, h("input", { type: "checkbox", checked: strict(), onchange: (e) => { setStrict(e.target.checked); redo(); draw(); } }),
            h("span", null, h("b", null, "Real levels"), h("br"), "Off: everything open. On: each feature opens only at its level, like a new person.")),
          h("p.dev-now", null, levels.UNLOCKS.map((u) => `${u.name} (${u.level}) ${levels.isOpen(u.id) ? "open" : "locked"}`).join(" · ")),
          h("label.dev-switch", null, h("input", { type: "checkbox", checked: showBtn(), onchange: (e) => { setShowBtn(e.target.checked); redo(); draw(); } }),
            h("span", null, h("b", null, "Show the DEV button"), h("br"), "Off: hidden. Press and hold the daydeck wordmark on Today to open Dev tools.")),
          row(b("Forget seen unlocks", resetTips), b("Replay day-one lights", guide.begin))),   // js/guide.js
        sec("Go through a flow", h("p.dev-now", null, "Opens the real screen, on today."),
          row(chip("Morning check-in", () => morning(redo)), chip("Draw your card", () => { const d = store.day(k); if (d.card && d.card.id && !d.card.done) delete d.card; openDraw(redo); }), chip("Evening check-in", () => evening(redo)))),
        sec("Preview",
          row(...levels.UNLOCKS.map((u) => chip(`Level-up: ${u.name}`, () => levelup.show(u.level, u, { text: tips.tipText(u.id), onDone: redo }))),
            chip("Level-up: nothing new", () => levelup.show(7, null, { onDone: redo }))),
          row(chip("Weekly recap", () => { if (!wrapped.testOpen(redo)) { for (let i = 14; i >= 1; i--) fullDay(addDays(k, -i)); store.save(); wrapped.testOpen(redo); } }),
            chip("Crumbs offer", () => crumbs.offer(redo)), chip("Notifications card", () => notifCard.open(redo)))),
        sec("Friends", h("p.dev-now", null, "Checks the real service: who a brand-new person (nobody invited them) would be suggested."),
          row(chip("People you may know, as someone new", previewNew))),
        h("button.btn-main", { onclick: () => close("done") }, "Done"));
    };
    draw();
  }, { label: "Dev tools" });
}
