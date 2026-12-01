// Choosing when (alex 2026-11-28, thread "Build choosing when to do cards"; plan https://claude.ai/artifact/RkJHJcZ4mZQSZygZzqcmAZ).
// People pick their times once (after their third End your day), starting from the three most common (Lunch, After
// work or class, After dinner) and adding their own, each with a rough time, with a separate weekday and weekend set.
// Keeping a card then says "I'll do it at [the next time ↕]" above Done (alex 2026-12-01); tapping it picks another
// time or Now. Cards tagged for one time (js/card-when.js) start on that time. One backup reminder a little after the
// time (none for Now), in place of the fixed card reminders. If the time passes, End your day asks "Still got a
// minute?" (I did it / Let it rest), never "missed". The plan is an event in their day; the time is only a backup.
import * as store from "./store.js";
import { h, dayKey, keyDate, clock12 } from "./util.js";
import { whenOf } from "./card-when.js";
import { openSheet } from "./ui.js";
import { log } from "./tester.js";
import { now } from "./clock.js";

export const MOMENTS = [
  { id: "breakfast", name: "Breakfast", t: "07:30" },
  { id: "way", name: "On the way", t: "08:30" },
  { id: "lunch", name: "Lunch", t: "12:30" },
  { id: "work", name: "After work or class", short: "After work", t: "17:30" },
  { id: "dinner", name: "After dinner", t: "19:30" },
];
const own = () => ((store.get().when || {}).own || []);
// A moment from the list, or one of their own ("Walking dogs", up to 12 letters, alex 2026-12-01).
const byId = (id) => MOMENTS.find((m) => m.id === id) || own().find((o) => o.id === id);
export const AFTER = 10;   // the backup reminder comes this many minutes after the moment
const mins = (hhmm) => { const [a, b] = String(hhmm).split(":").map(Number); return a * 60 + b; };
const nowMins = () => { const d = new Date(now()); return d.getHours() * 60 + d.getMinutes(); };

// s.when = { wd: { lunch: "12:30", … }, we: { … }, asked: 1 }. Weekend = Saturday and Sunday.
export const data = () => store.get().when || null;
// Everyone starts with the three common times on, weekdays and weekends (alex 2026-12-01: "from day one"); their own
// choices replace them as soon as they change anything (Settings, or Change your times).
const DEFAULT = () => ({ lunch: "12:30", work: "17:30", dinner: "19:30" });
export const isSet = () => true;
export const setOf = (k = dayKey()) => {
  const w = data() || {}, day = keyDate(k).getDay(), we = day === 0 || day === 6;
  const mine = we ? (w.we || w.wd) : w.wd;
  return mine || DEFAULT();
};
export const nameOf = (id, short = false) => (id === "now" ? "Now" : byId(id) ? (short && byId(id).short) || byId(id).name : "");
// The rough time of a moment today: their own, else the list's.
export const timeOf = (id, k = dayKey()) => setOf(k)[id] || (byId(id) ? byId(id).t : null) || "12:00";

// "Keep it for": their moments still ahead today (up to 15 minutes past counts), earliest first, at most 3, then Now.
export function choices(k = dayKey(), max = 3) {
  const set = setOf(k), at = nowMins();
  const ahead = Object.keys(set).filter((id) => byId(id) && mins(set[id]) >= at - 15).sort((a, b) => mins(set[a]) - mins(set[b])).slice(0, max);
  return ahead.concat("now");
}
// What a card's tag says: "ask" (any time), a moment it goes straight to, or null (all day, when it comes up, dated).
export function forCard(id) {
  const t = whenOf(id);
  if (t === "a") return "ask";
  if (t === "n") return "dinner";
  if (t.startsWith("t:")) return t.slice(2);
  return null;
}

// Keeps the choice on today's card: when = moment id or "now", wt = its time in minutes (null for Now).
export function keep(k, id, how) {
  const d = store.day(k);
  if (!d.card || !id) return;
  d.card.when = id; d.card.wt = id === "now" ? null : mins(timeOf(id, k));
  store.save();
  log("card_when", { w: id, f: how });   // f: keep / tag / change
}
// Today's card's moment has passed and it isn't done (End your day then asks "Still got a minute?").
export function passed(c) { return !!(c && c.when && c.when !== "now" && c.wt != null && !c.done && nowMins() >= c.wt); }
// The one backup reminder: a little after the moment, as a time on day k. None for Now.
export function reminderAt(k, c) {
  if (!c || !c.when || c.when === "now" || c.wt == null) return null;
  const x = keyDate(k); x.setHours(0, c.wt + AFTER, 0, 0);
  return x.getTime();
}
// Done time against the moment, for testers: minutes after it (negative = before), never the time itself.
export function doneLog(c) {
  if (!c || !c.when) return;
  log("card_when_done", { w: c.when, m: c.wt == null ? null : nowMins() - c.wt });
}

// "I'll do it at [Lunch · 12:30 pm ↕]" (alex 2026-12-01): one line, the time in a grey box with a small up-and-down
// arrow (the iPhone's sign for "tap to pick another"). Tapping it opens the list of times still ahead today, and Now.
// Used on the kept card, under today's card on home, and on a week card's day (each day its own time).
const ARROWS = '<svg viewBox="0 0 12 16" width="10" height="14" aria-hidden="true"><path d="M2.5 6 6 2.5 9.5 6M2.5 10 6 13.5 9.5 10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const words = (id, wt) => (id === "now" ? "Now" : `${nameOf(id)} · ${clock12(wt)}`);
export function line(k, cur, pick, { title = "When will you do it?", note = "You'll get one reminder a little after." } = {}) {
  if (!cur || !cur.when) return null;
  const box = h("button.when-box", { type: "button", "aria-label": `I'll do it: ${words(cur.when, cur.wt)}. Change` }, h("span", null, words(cur.when, cur.wt)));
  box.insertAdjacentHTML("beforeend", ARROWS);
  box.addEventListener("click", (e) => { e.stopPropagation(); pickSheet(k, cur.when, pick, { title, note, box }); });
  return h("div.when-line", null, h("span", null, cur.when === "now" ? "I'll do it" : "I'll do it at"), box);
}
function pickSheet(k, current, pick, { title, note, box }) {
  if (box) box.classList.add("open");
  openSheet((panel, close) => {
    const ids = choices(k, 99);
    const rows = ids.map((id) => h(`button.when-row${id === current ? ".on" : ""}`, { type: "button", onclick: () => { close("pick"); pick(id); } },
      h(`span.when-tb${id === "now" ? ".none" : ""}`, null, id === "now" ? "Now" : clock12(mins(timeOf(id, k)))),
      h("span.when-n", null, id === "now" ? "Straight after this" : nameOf(id)),
      id === current ? tick() : null));
    panel.append(h("div.col", { style: { gap: "8px" } }, h("h2", null, title), note ? h("p.note.when-note", null, note) : null),
      h("div.when-rows", null, rows),
      h("button.btn-quiet", { onclick: () => { close("edit"); setTimeout(() => setup(null, "change"), 300); } }, "Change your times"));
  }, { label: title, onClose: () => box && box.classList.remove("open") });
}
function tick() {
  const ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg");
  s.setAttribute("viewBox", "0 0 20 20"); s.setAttribute("width", "20"); s.setAttribute("height", "20"); s.setAttribute("aria-hidden", "true");
  s.innerHTML = '<path d="M4 10.5 8 14.5 16 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>';
  return s;
}
// The time filled in for a card: for a card that fits any time, the next time still ahead (none left: no line); for a
// card meant for one time of day, that time; nothing for all-day, when-it-comes-up and dated cards. week: a week card,
// which fits any day's time.
export function preset(id, k = dayKey(), week = false) {
  if (!isSet()) return null;
  const m = week ? "ask" : forCard(id);
  if (!m) return null;
  if (m === "ask") { const c = choices(k)[0]; return c && c !== "now" ? c : null; }
  return m;
}
export const asWhen = (id, k = dayKey()) => (id ? { when: id, wt: id === "now" ? null : mins(timeOf(id, k)) } : null);

// Today's card on home: the same line; changing it changes today only.
export function homeLine(k, c, redraw) {
  if (!c || !c.when) return null;
  return line(k, c, (id) => { keep(k, id, "change"); redraw && redraw(); }, { title: "When today?", note: "Just for today. Your times stay the same." });
}

// A week card's day (alex 2026-12-01): each day it runs has its own time, kept on that day (d.wk = { f, when, wt }),
// so Monday can be Lunch and Wednesday After dinner. One reminder a little after it, none once that day is ticked.
export function weekOf(k = dayKey()) { const d = store.get().days[k]; return d && d.wk && d.wk.when ? d.wk : null; }
export function keepWeek(k, f, id, how) {
  const d = store.day(k);
  if (!id) { delete d.wk; store.save(); return; }
  d.wk = { f, when: id, wt: id === "now" ? null : mins(timeOf(id, k)) };
  store.save();
  log("card_when", { w: id, f: how, week: 1 });
}
export function weekLine(k, f, redraw) {
  const cur = weekOf(k) || asWhen(preset(null, k, true), k);
  if (!cur) return null;
  return line(k, cur, (id) => { keepWeek(k, f, id, "change"); redraw && redraw(); }, { title: "When today?", note: "Just for today. Your card stays the same." });
}

// ---------------- Setting up the times ----------------
// Asked once, after the third End your day (alex 2026-12-01, so the first nights stay quiet; Crumbs is offered on the
// second), and from Settings (Your moments). The look (alex 2026-12-01): your day as a line, earliest at the top; each
// time in a grey box you tap to change (the iPhone's own time wheel), a dot on the line, the name and a switch. Only
// the three most common times show to start, switched on; "Add your own" adds one (a name up to 12 letters).
export const COMMON = ["lunch", "work", "dinner"];
export const OWN_MAX = 12;
export const offerOK = () => false;   // no separate question any more (alex 2026-12-01): the times are there from day one
export function setup(onDone, from = "offer") {
  const s = store.get(), w = s.when = s.when || {};
  w.asked = 1; store.save();
  // What they have now: their own times, else the three common ones (alex 2026-12-01).
  const draft = { wd: { ...(w.wd || DEFAULT()) }, we: { ...(w.we || w.wd || DEFAULT()) }, own: (w.own || []).map((o) => ({ ...o })) };
  let tab = "wd", adding = false;
  openSheet((panel, close) => {
    const body = h("div.when-day");
    const tabs = h("div.when-tabs", { role: "tablist" });
    const listed = () => {
      const ids = MOMENTS.filter((m) => COMMON.includes(m.id) || draft.wd[m.id] != null || draft.we[m.id] != null).map((m) => m.id).concat(draft.own.map((o) => o.id));
      const t = (id) => mins(draft[tab][id] || (byId(id) || {}).t || (draft.own.find((o) => o.id === id) || {}).t || "12:00");
      return ids.sort((a, b) => t(a) - t(b));
    };
    const nm = (id) => (byId(id) ? byId(id).name : (draft.own.find((o) => o.id === id) || {}).name || "");
    const timeBox = (value, label, onChange, off) => {
      // The phone's own time picker, laid invisibly over a plain "12:30 pm" box, so the box reads the same on every phone.
      const inp = h("input", { type: "time", step: "300", value, "aria-label": label });
      const shown = h("span", null, clock12(mins(value)));
      const tb = h(`label.when-time${off ? ".off" : ""}`, null, shown, inp);
      inp.addEventListener("change", () => { if (inp.value) { shown.textContent = clock12(mins(inp.value)); onChange(inp.value); } });
      tb.input = inp;
      return tb;
    };
    const draw = () => {
      tabs.replaceChildren(...[["wd", "Weekdays"], ["we", "Weekends"]].map(([id, l]) => h(`button.when-tab${tab === id ? ".on" : ""}`, { role: "tab", "aria-selected": String(tab === id), onclick: () => { tab = id; adding = false; draw(); } }, l)));
      const rows = listed().map((id) => {
        const on = draft[tab][id] != null, own = draft.own.find((o) => o.id === id);
        const def = (byId(id) || own || {}).t || "12:00";
        const sw = h("button.switch", { role: "switch", "aria-checked": String(on), "aria-label": nm(id) });
        sw.addEventListener("click", () => { if (draft[tab][id] != null) { if (own) own.t = draft[tab][id]; delete draft[tab][id]; } else draft[tab][id] = (own && own.t) || def; draw(); });
        const tb = timeBox(draft[tab][id] || (own && own.t) || def, `${nm(id)} time`, (v) => { draft[tab][id] = v; if (own) own.t = v; draw(); }, !on);
        return h(`div.when-step${on ? "" : ".off"}`, null, tb, h(`span.when-dot${on ? ".on" : ""}`), h("span.when-name", null, nm(id)), sw);
      });
      if (adding) {
        const name = h("input.when-own", { type: "text", maxlength: String(OWN_MAX), placeholder: "Like gym, or the bus home", "aria-label": "Name it", enterkeyhint: "done" });
        const count = h("span.when-count", null, `0/${OWN_MAX}`);
        let t = "18:00";
        const tb = timeBox(t, "Its time", (v) => (t = v));
        const add = () => {
          const n = name.value.replace(/\s+/g, " ").trim().slice(0, OWN_MAX);
          if (!n) { adding = false; return draw(); }
          const id = "o" + Math.round(now()).toString(36);
          draft.own.push({ id, name: n, t }); draft[tab][id] = t; adding = false; draw();
        };
        name.addEventListener("input", () => { count.textContent = `${name.value.length}/${OWN_MAX}`; });
        name.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); add(); } });
        name.addEventListener("blur", () => setTimeout(() => { if (adding && document.activeElement !== tb.input) add(); }, 150));
        rows.push(h("div.when-step.adding", null, tb, h("span.when-dot.on"), h("div.when-ownwrap", null, name, count),
          h("button.round.when-x", { type: "button", "aria-label": "Don't add it", onmousedown: (e) => e.preventDefault(), onclick: () => { adding = false; draw(); } }, "×")));
        setTimeout(() => name.focus(), 60);
      } else {
        rows.push(h("button.when-step.add", { type: "button", onclick: () => { adding = true; draw(); } }, h("span"), h("span.when-plus", null, "+"), h("span.when-name", null, "Add your own"), h("span")));
      }
      body.replaceChildren(...rows);
    };
    draw();
    panel.append(h("div.col", { style: { gap: "8px" } }, h("h2", null, "When could you fit in your card?"),
      h("p.when-sub", null, "Picking a time makes it more likely to happen. You'll get one reminder a little after it.")),
      tabs, h("p.when-hint", null, "Tap a time to change it."), body,
      h("div.col", { style: { gap: "4px" } },
        h("button.btn-main", { onclick: () => {
          // A weekend set left empty takes the weekday one (most people only set it up once).
          if (!Object.keys(draft.we).length && !(w.we && Object.keys(w.we).length)) draft.we = { ...draft.wd };
          w.wd = draft.wd; w.we = draft.we; w.own = draft.own.filter((o) => draft.wd[o.id] != null || draft.we[o.id] != null || o.t); store.save();
          const pos = (set) => Object.keys(set).map((x) => (byId(x) ? MOMENTS.findIndex((m) => m.id === x) : 9));
          log("when_setup", { f: from, wd: pos(draft.wd), we: pos(draft.we), own: draft.own.length });
          close("done");
        } }, "Done"),
        h("button.btn-quiet", { onclick: () => { if (first) { w.wd = {}; w.we = {}; store.save(); } log("when_setup", { f: from, later: 1 }); close("later"); } }, "Not now")));
  }, { label: "Your moments", onClose: () => onDone && onDone() });
}
