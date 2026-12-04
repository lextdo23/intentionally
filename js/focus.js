// The week's focus (alex 2026-12-02 and 2026-12-03, thread "Brainstorm ways to strengthen the core loop"; mockups
// https://claude.ai/artifact/2eWf2bjrrjTH54UvUh9yeg, animation https://claude.ai/artifact/Du4EeaCYdTYQXvmpTkf9Xk).
// Each week has a focus: one of their mindsets ("Better sleep"), with an optional second one. Home shows the week as
// a fan of seven small cards under Your days, Monday to Sunday, "Better sleep · week 2" above it and "3 of 4 this week"
// under it. A day fills in when its card is done, coloured by how it felt (its pillar's colour fading into the
// feeling's). The first four have a silver edge, the last three gold: a week counts at four.
// People already using Daydeck are asked their focus once; new people in setup; everyone can change it on Sunday.
// Everything here stays on the phone, and travels with the backup like the rest of the days.
import * as store from "./store.js";
import { h, dayKey, keyDate, addDays, DAY_LETTER, MONTH, CHART_COL, dayTitle, reduceMotion } from "./util.js";
import * as deck from "./deck.js";
import { MINDSETS } from "./pillars.js";
import { KIND_COL, kindOf, mainWord, times, short, FACE_WORDS, FACE_COL } from "./feeling.js";
import * as photos from "./photos.js";
import * as ideas from "./photo-ideas.js";
import * as later from "./later.js";
import { openSheet } from "./ui.js";
import { log } from "./tester.js";
import { firstRecap } from "./levels.js";
import { windowAt } from "./firstday.js";

// What each mindset is called as a focus, short enough to sit over the fan ("Better sleep · week 2").
export const TITLE = {
  "I feel lonely": "Feeling closer", "Deeper friendships": "Deeper friendships", "See them more": "Seeing friends more", "Meet new people (incl. starting from scratch)": "Meeting new people",
  "Be closer": "Closer to family", "It's complicated": "Family, gently", "Just moved out": "My own place",
  "In a relationship": "My relationship", "I'd like to meet someone": "Meeting someone", "Just had a break-up": "After the break-up",
  "Part of something": "Part of something", "Just moved": "Somewhere new", "Find my people": "Finding my people",
  "Sit too much": "Sitting less", "Start moving": "Starting to move", "Starting and stopping": "Keeping it going", "Already train": "Training", "Find something I enjoy": "Movement I enjoy",
  "I'm exhausted": "Recharging", "Can't switch off": "Switching off", "Better sleep": "Better sleep", "On my phone too late": "Phone down earlier",
  "Too much on my plate": "A lighter load", "Putting things off": "Getting started", "Move forward": "Moving forward", "Right path": "Finding my path", "Looking for work": "Finding work",
  "Old hobby": "An old hobby", "New hobby": "A new hobby", "Make something": "Making something", "Laughs and play": "More laughs", "Scroll less": "Scrolling less",
  "Work out my values": "My values", "Days on repeat": "Out of the routine", "Breath away": "Breathtaking moments", "Connect with my heritage": "My heritage",
  "Kinder to myself": "Kinder to myself", "More confident": "Confidence", "Okay in my body": "Okay in my body", "Compare myself to others": "Comparing less", "Working out who I am": "Who I am", "Understand my feelings": "My feelings",
};
export const title = (f) => (f ? (f.m && TITLE[f.m]) || f.m || f.p : "");

// A week runs Monday to Sunday (the weekly recap closes it on Sunday night).
export const monday = (k = dayKey()) => addDays(k, -((keyDate(k).getDay() + 6) % 7));
export const get = () => store.get().focus || null;
export const on = () => { const f = get(); return !!(f && f.p); };
// Which week of this focus it is: the week it was picked is week 1. Changing the focus starts again at week 1.
export function weekNo(k = dayKey()) {
  const f = get(); if (!f || !f.from) return 1;
  return Math.max(1, Math.round((keyDate(monday(k)) - keyDate(f.from)) / (7 * 864e5)) + 1);
}
// Every choice the person has: each pillar's mindsets, or the pillar itself when it has none (an older pillar).
export function choices() {
  return (store.get().pillars || []).filter((p) => !p.own && MINDSETS[p.name]).flatMap((p) => {
    const ms = (p.mindsets || []).filter((m) => MINDSETS[p.name].some(([, key]) => key === m));
    return ms.length ? ms.map((m) => ({ p: p.name, m, line: MINDSETS[p.name].find(([, key]) => key === m)[0] })) : [{ p: p.name, m: null, line: p.name }];
  });
}
const same = (a, b) => !!a && !!b && a.p === b.p && (a.m || null) === (b.m || null);
// Saved as focus: { p, m, p2, m2, from, at }. from is the Monday it counts from, at the day it was picked; keeping the
// same focus keeps both.
// alex 2026-12-05 ("it should always end on the upcoming sunday"): whatever day it's picked, the focus's first week is
// this week, ending on the coming Sunday with its weekly recap (js/wrapped.js; a Friday to Sunday start gets a short
// one). Only a change at the Sunday recap waits for the next Monday.
export function startFor(from, k = dayKey()) {
  if (from === "recap") return monday(addDays(k, 1));
  return monday(k);
}
// A focus changed at the Sunday recap, on that Sunday night: "from Monday".
export const early = (k = dayKey()) => { const f = get(); return !!(f && f.from && k < f.from); };
// A first week picked Friday to Sunday can't reach four, so it says "2 this week" with no "of 4" and no shine.
export const shortWeek = (k = dayKey()) => {
  const f = get();
  if (early(k)) return true;
  return !!(f && typeof f.at === "string" && monday(f.at) === monday(k) && f.from === monday(k) && 7 - ((keyDate(f.at).getDay() + 6) % 7) < GOAL);
};
export function set(main, second, from = "ask") {
  const s = store.get(), was = s.focus;
  const keep = was && same(was, main);
  // Setup after 8pm: day one is tomorrow (js/firstday.js), so a late Sunday sign-up starts with next week.
  const k = from === "setup" && windowAt() === "late" ? addDays(dayKey(), 1) : dayKey();
  s.focus = { p: main.p, m: main.m || null, from: keep ? was.from : startFor(from, k), at: keep && was.at ? was.at : k };
  if (second && !same(second, main)) { s.focus.p2 = second.p; s.focus.m2 = second.m || null; }
  s.seen = s.seen || {}; s.seen.focus = 1;
  store.save();
  log("focus_pick", { f: from, p: main.p, two: second ? 1 : 0, keep: keep ? 1 : 0 });
}

// The week as seven days, Monday first: whether the card was done and how it felt.
const DONE = (d) => d && !d.rest && d.card && d.card.id && (d.card.done || d.card.how >= 1);
export const NEUTRAL = "#bdb6aa";   // a card done without saying how it felt
export function week(k = dayKey()) {
  const m = monday(k), days = store.get().days || {};
  // A week card (js/later.js) ticked on a later day counts that day too: it was that day's card.
  const ticked = {};
  for (let b = -6; b <= 6; b++) { const dk = addDays(m, b), d = days[dk]; if (d && d.card && Array.isArray(d.card.ticks)) d.card.ticks.forEach((t) => { if (t !== dk) ticked[t] = d.card; }); }
  return [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const dk = addDays(m, i), d = days[dk], c = DONE(d) ? d.card : !(d && d.rest) && ticked[dk] || null, cd = c ? deck.card(c.id) : null;
    return { k: dk, done: !!c, p: cd ? deck.PILLAR_COL[cd.pillar] || NEUTRAL : null, kc: c ? KIND_COL[kindOf(mainWord(c.felt))] || NEUTRAL : null };
  });
}
export const count = (k = dayKey()) => week(k).filter((d) => d.done).length;
export const GOAL = 4;
export const countWords = (n, k = dayKey()) => (shortWeek(k) ? `${n} this week` : n >= GOAL ? h("b", null, `${n} this week`) : `${n} of ${GOAL} this week`);

// ---------- Picking the focus ----------
// One sheet: their mindsets as rows. The first tap is the focus, a second row adds "a little of" another; tapping a
// picked row lets it go. "Start my week" once there's a focus. first: someone already using Daydeck, asked once.
// The picker (C3, alex 2026-12-03): the week's fan above, a quiet list of small cards (dashed until picked), one
// button. Built once and used in a sheet (home, the Sunday recap) and as a setup screen. done() runs once one's set.
// Setup's last line (alex 2026-12-04/05: "the cards dealt will focus on ____", then at the end of the week a look back
// to realign). The week always ends on the coming Sunday, with its recap.
function setupNote(name, k = dayKey()) {
  const when = firstRecap({ started: windowAt() === "late" ? addDays(k, 1) : k });
  return [name ? "Your cards will focus on " : "Pick one and your cards will focus on it. ", name ? h("strong", null, name) : null, name ? ". " : "",
    `${!when ? "On Sunday" : /^Sunday/.test(when) && keyDate(k).getDay() === 0 && windowAt() !== "late" ? "Tonight" : `On ${when}`}, look back at your week and choose what matters next.`];
}
export function panel({ why = "ask", done } = {}) {
  const all = choices();
  const was = get();
  let main = was ? all.find((c) => same(c, was)) || null : null;
  let second = was && was.p2 ? all.find((c) => same(c, { p: was.p2, m: was.m2 })) || null : null;
  log("focus_seen", why);
  const rows = h("div.fo-list");
  const pt = h("div.fo-pt"), pf = h("div.fo-pf", { "aria-hidden": "true" }, [0, 1, 2, 3, 4, 5, 6].map((i) => h(`i${i >= GOAL ? ".au" : ""}`)));
  const go = h("button.btn-main", { type: "button", onclick: () => { if (!main) return; set(main, second, why); done && done(); } });
  const draw = () => {
    rows.replaceChildren(...all.map((c) => {
      const isMain = same(c, main), isTwo = same(c, second);
      return h(`button.fo-row${isMain ? ".on" : isTwo ? ".on2" : ""}`, { type: "button", "aria-pressed": String(isMain || isTwo), onclick: () => {
        if (isMain) { main = second; second = null; }
        else if (isTwo) second = null;
        else if (!main) main = c;
        else second = c;
        draw();
      } },
        h("b.fo-mc", { "aria-hidden": "true", style: isMain || isTwo ? { background: deck.PILLAR_COL[c.p] || NEUTRAL } : null }),
        h("span.fo-words", null, h("span.fo-line", null, c.m ? TITLE[c.m] || c.m : c.p), h("small", null, c.m ? c.line : "The whole pillar")),
        isMain ? h("span.fo-tag", null, "Focus") : isTwo ? h("span.fo-tag", null, "A little") : null);
    }));
    const t = main ? title(main) : "This week";
    const keepIt = !!main && !!was && same(main, was);
    pt.replaceChildren(t, h("span", null, keepIt ? ` · week ${weekNo(why === "recap" ? addDays(dayKey(), 1) : dayKey())}` : startFor(why) > dayKey() ? " · from Monday" : " · week 1"));
    go.textContent = !main ? "Pick a focus" : why === "recap" && was && same(main, was) && same(second, was.p2 ? { p: was.p2, m: was.m2 } : null) === !!was.p2 ? `Keep ${t}` : `Focus on ${t}`;
    go.setAttribute("aria-disabled", String(!main));
    // A second, smaller focus is there if they want it (alex 2026-12-03); said once the first is picked. The line keeps
    // its room from the start so nothing below it moves.
    hint.textContent = !main ? "Tap one to make it your focus." : second ? `Your cards will lean a little to ${title(second)} too.` : all.length > 1 ? "Tap another for a little of it too." : "";
    if (why === "setup") note.replaceChildren(...setupNote(main && t));
  };
  const hint = h("p.note.fo-hint");
  const note = h("p.fo-sub.fo-end");
  draw();
  const setup = why === "setup";
  const body = h(`div.col.fo${setup ? ".fo-setup" : ""}`, { style: { gap: setup ? "0" : "16px" } },
    h("h2", null, why === "recap" ? "Your focus next week" : setup ? "What's your focus this week?" : "Your focus this week"),
    h("div.fo-prev", null, pt, pf, h("small.fo-fill", null, "Each card you do fills one in.")),
    setup ? null : h("p.fo-sub", null, "Two of your three cards each morning will be for it."),
    h("div.col", { style: { gap: "8px" } }, rows, hint),
    setup ? note : h("p.note.fo-note", null, why === "recap" ? "Keep it or change it. You can change it again next Sunday." : "You can change it every Sunday, after your weekly recap."));
  return { body, go, ok: all.length > 0 };
}
export function pick({ why = "ask", onDone } = {}) {
  if (!choices().length) return;
  let picked = false;
  openSheet((sheet, close) => {
    const p = panel({ why, done: () => { picked = true; close("done"); } });
    sheet.append(h("div.col", { style: { gap: "16px" } }, p.body, p.go));
  }, { label: why === "recap" ? "Your focus next week" : "Your focus this week", onClose: () => { if (!picked) log("focus_later", why); onDone && onDone(picked); } });
}
// Someone already using Daydeck who hasn't picked a focus yet: asked once a day until they do.
const safeGet = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
export function askDue(k = dayKey()) {
  // Not on a test server (the older tests expect a quiet home), unless a test asks for it (like daydeck-acq-test).
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !safeGet("daydeck-focus-test")) return false;
  const s = store.get();
  if (on() || !(s.seen && s.seen.setup) && !s.started) return false;
  if (!choices().length) return false;
  return (s.focusAsked || "") !== k;
}
export function asked(k = dayKey()) { store.get().focusAsked = k; store.save(); }

// ---------- The fan on home ----------
// Seven small cards, held like a hand, Monday's card first. Each done card fills the next spot (the letter is the
// day it was done), so the first four fill silver-edged and the last three gold. Spots still to fill are dashed.
// The whole fan floats gently (alex picked float), each card a beat after the one before.
const ANG = 1.51, FW = 38, FH = 53, PIV = 1200;   // degrees between cards, a card's size (5 by 7), how far below the pivot is (alex 2026-12-05: "more of a straight line", the same overlap; css/app.css .wc transform-origin matches)
const ang = (i) => (i - 3) * ANG;
function spot(i, d, onOpen) {
  const gold = i >= GOAL, st = { transform: `rotate(calc(${ang(i)}deg + var(--sp, 0deg)))`, "--a": `${ang(i)}deg`, "--i": i };
  if (!d) return h(`i.wc.aim${gold ? ".au" : ""}`, { "data-i": i, style: st, "aria-hidden": "true" });
  st["--p"] = d.p; st["--k"] = d.kc;
  const letter = DAY_LETTER[keyDate(d.k).getDay()];
  const has = photos.has(d.k);
  const el = h(`${has ? "button" : "i"}.wc.done${gold ? ".au" : ""}`, { "data-i": i, "data-k": d.k, style: st, ...(has ? { type: "button", "aria-label": `${dayTitle(d.k)}. See the photo.` } : { "aria-hidden": "true" }) }, h("b", null, letter));
  if (has) el.addEventListener("click", () => { log("fan_photo"); onOpen ? onOpen(d.k) : photos.openViewer(d.k); });
  return el;
}
// hold: today's card is still to fly in, so its spot stays dashed until it lands.
export function fanEl(k = dayKey(), { hold = false, onOpen } = {}) {
  const f = get(), done = week(k).filter((d) => d.done && !(hold && d.k === k));
  const fan = h("div.fan", { "aria-hidden": "false" }, [0, 1, 2, 3, 4, 5, 6].map((i) => spot(i, done[i], onOpen)));
  fan.setAttribute("aria-label", `${done.length} ${done.length === 1 ? "card" : "cards"} done this week`);
  return h("div.fa", null,
    // With no focus picked it's just "This week" (alex 2026-12-04).
    f && f.p ? h("div.fa-t", null, title(f), h("span", null, early(k) ? "· from Monday" : `· week ${weekNo(k)}`)) : h("div.fa-t", null, "This week"),
    fan,
    h("div.fa-l", null, countWords(done.length)));
}

// ---------- The box in the card's place, once today's card is done ----------
// 1B (alex 2026-12-03): what they did at the top, the camera breathing in the middle with what to take a photo of,
// and how the day moved along the bottom ("This morning, low" · "Calmer"). A card that took a lot: "You did it
// anyway." D, line through time: when this card brought the same feeling before, a line draws across under it and
// each earlier time appears as the line reaches it, then "Three times now · Calmer again." The two take turns: D
// never two days running. The box washes from this morning's colour into how the card felt.
const MORNING_WORDS = ["tired", "a bit tired", "okay", "rested", "well rested"];
function morningOf(d) {
  if (d.card && d.card.now != null && FACE_WORDS[d.card.now]) return { w: FACE_WORDS[d.card.now], col: FACE_COL[d.card.now] };
  if (d.sleep && d.sleep.rested != null && MORNING_WORDS[d.sleep.rested]) return { w: MORNING_WORDS[d.sleep.rested], col: CHART_COL[d.sleep.rested + 1] };
  return null;
}
const shortDay = (k) => { const d = keyDate(k); return `${d.getDate()} ${MONTH[d.getMonth()]}`; };
const COUNT = ["", "Once", "Twice", "Three times", "Four times", "Five times", "Six times", "Seven times"];
// Which box today, worked out once a day and kept, so a redraw never swaps it.
export function boxFor(k = dayKey()) {
  const s = store.get(), d = (s.days || {})[k];
  if (!DONE(d)) return null;
  const word = mainWord(d.card.felt), kind = kindOf(word);
  const past = word && kind !== "hard" ? times(d.card.id, k).filter((t) => t.felt.includes(word)) : [];
  const prev = s.fanBox || {};
  let v = "1b";
  if (past.length) v = prev.k === k ? prev.v : prev.v === "d" && prev.k === addDays(k, -1) ? "1b" : "d";
  if (prev.k !== k || prev.v !== v) { s.fanBox = { k, v }; store.save(); }
  return { v, k, id: d.card.id, word, kind, past: past.slice(0, 2).reverse(), n: past.length + 1, morning: morningOf(d) };
}
// A rest day (alex 2026-12-04, "build the whole thing"): the box still takes the card's place, quiet and dark, so home
// keeps its shape. Rest doesn't fill a spot in the fan and is never counted against it.
export function restBox(k = dayKey()) {
  const moon = h("i.fb-moon", { "aria-hidden": "true" });
  return h("div.fbox.rest", { role: "group", "aria-label": "Rest day" },
    h("div.fb-top", null, h("div.fb-tag", null, "Rest day"), h("p.fb-act", null, "No card today")),
    h("div.fb-mid", null, moon, h("span", null, "Resting is part of the week too.")),
    h("div.fb-bot", null, h("p", null, on() ? title(get()) : "This week"), h("b", null, "Back tomorrow")));
}
export function boxEl(k = dayKey(), { fresh = false, develop = false, onCam } = {}) {
  const b = boxFor(k); if (!b) return null;
  const c = deck.card(b.id) || { pillar: "", text: "" }, d = store.get().days[k];
  const K = KIND_COL[b.kind] || NEUTRAL, P = deck.PILLAR_COL[c.pillar] || NEUTRAL;
  const name = (later.kindOf(b.id) || {}).l || c.text;
  const has = photos.has(k);
  const idea = ideas.lineFor(deck.tid(b.id));
  const cam = h("button.fb-cam", { type: "button", "aria-label": `Take a photo of ${idea.toLowerCase()}`, onclick: (e) => { e.stopPropagation(); log("fan_box_cam", b.v); onCam && onCam(); } });
  const top = h("div.fb-top", null, h("div.fb-tag", null, h("i", { style: { background: P } }), c.pillar), h("p.fb-act", null, name));
  let line = null, bot;
  const said = b.word ? short(b.word) : "Done";
  if (b.v === "d") {
    const pts = b.past.map((t) => ({ k: t.k, t: shortDay(t.k) })).concat([{ k, t: "Today" }]);
    const at = (j) => (pts.length === 1 ? 50 : 6 + (88 * j) / (pts.length - 1));
    const dates = b.word === "Glad it's done";   // too long to sit at every point (alex 2026-12-03): dates only, the word once below
    line = h("div.fb-line", { style: { "--k": K } }, h("i.ln"), pts.map((p, j) => [h("i.d", { style: { left: `${at(j)}%` } }),
      h(`span.l${dates ? ".dt" : ""}`, { style: { left: `${at(j)}%` } }, dates ? null : h("b", null, said), p.t)]));
    bot = dates ? h("div.fb-bot", null, h("b.once", null, `${said}, `, h("span", null, `${COUNT[b.n] ? COUNT[b.n].toLowerCase() : `${b.n} times`} now.`)))
      : h("div.fb-bot", null, h("p", null, `${COUNT[b.n] || `${b.n} times`} now`), h("b", null, `${said} `, h("span", null, "again.")));
  } else bot = h("div.fb-bot", null, b.kind === "hard" ? h("p", null, "You did it anyway.") : b.morning ? h("p", null, "This morning, ", h("span", null, b.morning.w)) : h("p"), h("b", null, said));
  const mid = h("div.fb-mid", null, cam, h("span", null, `Take a photo of ${idea.charAt(0).toLowerCase()}${idea.slice(1)}`));
  const wash = h("div.fb-wash", { style: { "--m": b.morning ? b.morning.col : P, "--k": K } }, h("span.ca", null, h("i.a")), h("span.cb", null, h("i.b")));
  const box = h(`div.fbox.v-${b.v}${has ? ".has-ph" : ""}${fresh ? ".fresh" : ""}`, { role: "group", "aria-label": `${name}. Done${b.word ? `, ${b.word}` : ""}.` }, wash, top, line, has ? null : mid, bot);
  if (has) {
    const pic = h(`div.fb-photo${develop && !reduceMotion() ? ".dev" : ""}`, null, photos.img(k, "full"));
    top.before(pic);
    box.addEventListener("click", () => { log("fan_box_photo"); photos.openViewer(k); });
    box.setAttribute("role", "button"); box.tabIndex = 0;
  }
  if (fresh && b.v === "d" && !reduceMotion()) requestAnimationFrame(() => drawLine(line));
  else if (line) line.classList.add("drawn");
  if (fresh) log("fan_box", b.v);
  return box;
}
// The line draws at a steady pace; each point (its dot, and how it felt and when) comes in as the line reaches it.
function drawLine(line) {
  const LINE = 2000, START = 700, n = line.querySelectorAll(".d").length;
  const AT = (j) => (n === 1 ? 0.5 : 0.04 + (0.92 * j) / (n - 1));
  line.querySelector(".ln").animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: LINE, delay: START, easing: "linear", fill: "both" });
  line.querySelectorAll(".d").forEach((d, j) => d.animate([{ transform: "scale(0)" }, { transform: "scale(1.25)", offset: 0.6 }, { transform: "scale(1)" }], { duration: 500, delay: START + AT(j) * LINE - 120, easing: "ease-out", fill: "both" }));
  line.querySelectorAll(".l").forEach((d, j) => d.animate([{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], { duration: 600, delay: START + AT(j) * LINE, easing: "cubic-bezier(.2,.7,.2,1)", fill: "both" }));
}

// ---------- Today's card flies into the fan (alex 2026-12-03, every step checked frame by frame) ----------
// One flight. Today's card lifts while a waiting card's top behind it sinks, the two moving towards each other at the
// same pace. Where they meet, the waiting card is covered and goes (it never fades where it can be seen). Today's card
// keeps the speed it has, and the pull towards its spot in the fan (and the shrinking) eases in from nothing, so it's
// one smooth motion, never two speeds. Its thick edge flattens as it lifts, it takes on the feeling's colour on the way,
// and the cards in the fan lean apart to make room, each on its own spring, nearest first. As it lands, the spot's edge
// draws itself round the card. Reduce motion: it's just there.
const SPREAD = 4.5 * 293 / 1200, FALL = [0, 1, 0.62, 0.38, 0.24, 0.14, 0.08];   // SPREAD: the same push aside in points as the old curved fan (pivot 293 below)
export function flyIn({ lifter, fa, k = dayKey(), tops, onLanded, onDone }) {
  const fan = fa && fa.querySelector(".fan"), n = fan ? fan.querySelectorAll(".wc.done").length : 0, slotEl = fan && fan.children[n];
  const card = lifter && lifter.querySelector(".home-card");
  if (!slotEl || !card || reduceMotion()) { onLanded && onLanded(); onDone && onDone(); return; }
  const day = week(k).find((d) => d.k === k) || {}, K = day.kc || NEUTRAL, P = day.p || NEUTRAL, gold = n >= GOAL;
  const EDGE = gold ? "#ffa51f" : "#d4d6db", DASH = gold ? "255,165,31" : "212,214,219";
  // Hold the card still where its float and sway have it, then let those ease away while it flies.
  const floater = lifter.querySelector(".floater");
  lifter.getAnimations().forEach((a) => a.cancel());
  const freeze = [floater, card].filter(Boolean).map((e) => { const t = getComputedStyle(e).transform; e.style.animation = "none"; e.style.transform = t === "none" ? "" : t; return e; });
  // Where the card sits with nothing moving it (measured in the same frame, so nothing is drawn between).
  const held = freeze.map((e) => e.style.transform); freeze.forEach((e) => (e.style.transform = "none"));
  const lr = lifter.getBoundingClientRect(), cr = card.getBoundingClientRect();
  freeze.forEach((e, i) => (e.style.transform = held[i]));
  freeze.forEach((e) => e.animate([{ transform: e.style.transform || "none" }, { transform: "none" }], { duration: 450, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" }));
  const CW = cr.width, CH = cr.height, R0 = (CW / 150) * 16, ox = cr.left - lr.left, oy = cr.top - lr.top;
  const base = { x: cr.left + CW / 2, y: cr.top + CH / 2 };
  lifter.style.transformOrigin = `${ox + CW / 2}px ${oy + CH / 2}px`;
  lifter.style.willChange = "transform"; lifter.style.position = "relative"; lifter.style.zIndex = "6";
  // Its colour on the way in, its edge, and its day letter: drawn over the card, the same size.
  const skin = h("div.fly-skin", { "aria-hidden": "true", style: { left: `${ox}px`, top: `${oy}px`, width: `${CW}px`, height: `${CH}px`, "--p": P, "--k": K } }, h("i.tint"));
  const ring = h("i.fly-ring", { "aria-hidden": "true" }), lt = h("b.fly-lt", { "aria-hidden": "true" }, DAY_LETTER[keyDate(k).getDay()]);
  lifter.append(skin, ring, lt);
  card.classList.add("flying");
  const live = () => {
    const r = slotEl.getBoundingClientRect(), m = new DOMMatrix(getComputedStyle(slotEl).transform);
    return { x: r.left + r.width / 2 - base.x, y: r.top + r.height / 2 - base.y, r: (Math.atan2(m.b, m.a) * 180) / Math.PI, sx: Math.log(FW / CW), sy: Math.log(FH / CH) };
  };
  // The fan makes room: each card has its own spring; the nearest moves first and furthest.
  const SP = {}; let open = 0;
  const room = (dt) => {
    [...fan.children].forEach((el, j) => {
      if (j === n) return;
      const dd = Math.abs(j - n), tg = n === 6 ? 0 : Math.sign(j - n) * SPREAD * 1.25 * open * FALL[dd];
      const s = SP[j] || (SP[j] = { x: 0, v: 0 }), w = 11 / (1 + 0.5 * (dd - 1));
      s.v += (w * w * (tg - s.x) - 2 * 0.52 * w * s.v) * dt; s.x += s.v * dt;
      el.style.setProperty("--sp", `${s.x.toFixed(3)}deg`);
    });
  };
  const clamp = (x) => Math.max(0, Math.min(1, x)), out3 = (q) => 1 - Math.pow(1 - q, 3);
  const st = { x: 0, y: 0, r: 0, sx: 0, sy: 0 }, v = { x: 0, y: -150, r: 0, sx: 0, sy: 0 }, W = { x: 5.2, y: 5.2, r: 6.5, sx: 4.6, sy: 4.6 };
  const ACC = 300, LOCK = 0.4, edges = card.querySelectorAll(".edge");
  let last = performance.now(), born = last, hid = tops ? 0 : born, lock = null;
  const tr = tops && tops.getBoundingClientRect();
  if (tops) tops.style.transition = "none";
  const others = [...fa.parentElement.querySelectorAll(":scope > .fa-l, :scope ~ .home-hold .undo-slot")];
  fa.querySelector(".fa-l").animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: "forwards" });
  function paint(pose, p) {
    const sx = Math.exp(pose.sx), sy = Math.exp(pose.sy);
    lifter.style.transform = `translate(${pose.x}px,${pose.y}px) rotate(${pose.r}deg) scale(${sx},${sy})`;
    const R = Math.max(6, R0 * Math.sqrt(sx * sy));   // the corners stay round as it shrinks: 6 points at the fan's size
    skin.style.borderRadius = `${R / sx}px / ${R / sy}px`;
    const e = 1.5;
    Object.assign(ring.style, { left: `${ox - e / sx}px`, top: `${oy - e / sy}px`, width: `${CW + (2 * e) / sx}px`, height: `${CH + (2 * e) / sy}px`, borderWidth: `${e / sy}px ${e / sx}px`, borderRadius: `${(R + e) / sx}px / ${(R + e) / sy}px`, borderColor: EDGE });
    Object.assign(lt.style, { left: `${ox}px`, width: `${CW}px`, top: `${oy + CH - (4 + 11) / sy}px`, fontSize: `${11 / sy}px`, lineHeight: `${11 / sy}px`, opacity: clamp((p - 0.5) / 0.5), transform: `scaleX(${sy / sx})` });
    slotEl.style.borderColor = `rgba(${DASH},${0.7 * (1 - p)})`;
  }
  function frame(now) {
    if (!lifter.isConnected) return;
    const dt = Math.min(0.034, (now - last) / 1000); last = now;
    const tg = live(), gone = (now - born) / 1000;
    const tint = clamp((gone - 0.35) / 0.8);
    skin.firstChild.style.opacity = tint;
    card.style.visibility = tint >= 1 ? "hidden" : "";   // once the colour covers it, only the colour flies on
    open = Math.max(open, clamp(gone / 0.7)); room(dt);
    if (!lock) {
      if (!hid) {
        // Before they meet: both gather speed from rest, today's card up and the waiting card down.
        const d = (ACC * gone * gone) / 2;
        st.y = -d; v.y = -ACC * gone; tops.style.transform = `translateY(${d}px)`;
        edges.forEach((e) => (e.style.opacity = String(1 - clamp(d / 22))));   // the card's thick edge flattens as it lifts
        if (cr.top - d <= tr.top + d + 7) { hid = now; tops.style.opacity = "0"; }
      } else {
        const r0 = clamp((now - hid) / 1000 / 0.5), ease = r0 * r0 * (3 - 2 * r0);   // the pull fades in from nothing
        for (const key in st) { const w = W[key]; v[key] += ease * (w * w * (tg[key] - st[key]) - 2 * w * v[key]) * dt; st[key] += v[key] * dt; }
      }
      const err = Math.hypot(tg.x - st.x, tg.y - st.y), aerr = Math.abs(tg.r - st.r);
      if ((err < 10 && aerr < 3) || gone > 3.4) lock = { t: 0, from: { ...st } };
      paint(st, clamp(1 - err / 70));
    }
    if (lock) {
      // The last bit eases exactly onto the spot as it floats.
      lock.t = Math.min(1, lock.t + dt / LOCK); const e = out3(lock.t), pose = {};
      for (const key in st) pose[key] = lock.from[key] + (tg[key] - lock.from[key]) * e;
      const p0 = clamp(1 - Math.hypot(tg.x - lock.from.x, tg.y - lock.from.y) / 70);
      paint(pose, Math.max(p0, 1 - (1 - p0) * (1 - e)));
      if (lock.t >= 1) return land();
    }
    requestAnimationFrame(frame);
  }
  function land() {
    lifter.style.visibility = "hidden";
    const done = h(`i.wc.done.drawing${gold ? ".au" : ""}`, { "data-i": n, style: { transform: slotEl.style.transform, "--a": slotEl.style.getPropertyValue("--a"), "--i": n, "--p": P, "--k": K, "--sp": slotEl.style.getPropertyValue("--sp") } },
      h("b", null, DAY_LETTER[keyDate(k).getDay()]));
    done.style.animationDelay = getComputedStyle(slotEl).animationDelay;
    // The edge draws itself on: it starts at one point and flows round the card until it meets itself.
    done.insertAdjacentHTML("beforeend", `<svg class="wc-edge" viewBox="0 0 ${FW} ${FH}" aria-hidden="true"><rect x="-.75" y="-.75" width="${FW + 1.5}" height="${FH + 1.5}" rx="6.75" pathLength="100" fill="none" stroke="${EDGE}" stroke-width="1.5" stroke-dasharray="100 100" stroke-dashoffset="100"/></svg>`);
    // The float carries on from where it was, so nothing jumps.
    const at = slotEl.getAnimations()[0]; slotEl.replaceWith(done);
    const a2 = done.getAnimations()[0]; if (at && a2 && at.currentTime != null) a2.currentTime = at.currentTime;
    done.querySelector("rect").animate([{ strokeDashoffset: 100 }, { strokeDashoffset: 0 }], { duration: 900, delay: 60, easing: "cubic-bezier(.45,0,.25,1)", fill: "forwards" });
    // The fan closes back up.
    const t0 = performance.now(), from = open;
    const shut = (now) => { const q = Math.min(1, (now - t0) / 700), e = q < 0.5 ? 2 * q * q : 1 - Math.pow(-2 * q + 2, 2) / 2; open = from * (1 - e); room(1 / 60); if (q < 1 && fan.isConnected) requestAnimationFrame(shut); else [...fan.children].forEach((el) => el.style.removeProperty("--sp")); };
    requestAnimationFrame(shut);
    const cnt = n + 1, lab = fa.querySelector(".fa-l");
    setTimeout(() => { lab.replaceChildren(countWords(cnt)); lab.getAnimations().forEach((a) => a.cancel()); lab.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400 }); }, 140);
    // The fourth card: one shine runs across the four silver cards.
    if (cnt === GOAL && !shortWeek(k)) setTimeout(() => [...fan.children].slice(0, GOAL).forEach((c, j) => { const sw = h("i.shw", null, h("i.sh")); c.append(sw);
      sw.firstChild.animate([{ transform: "translateX(-80%)" }, { transform: "translateX(80%)" }], { duration: 700, delay: j * 90, easing: "ease-in-out", fill: "forwards" }).finished.then(() => sw.remove()); }), 320);
    log("fan_land", { n: cnt });
    onLanded && onLanded();
    setTimeout(() => onDone && onDone(), 420);
  }
  void others;
  requestAnimationFrame(frame);
}
