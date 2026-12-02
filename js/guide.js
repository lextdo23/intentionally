// Day one, shown by doing (alex 2026-11-28/29, thread "Guide people through their first days", mockups
// https://claude.ai/artifact/HajtDDPDr2UWhkqQxw8zTK, tab 8 and "After they keep the card"). No words: when someone
// stops at a step for a moment, the next thing to tap breathes (grows a little and back, 2.4s) with a soft ripple, and
// the rest of the screen dims. Each light shows once ever, only for new people (setup sets `guide`), only in their
// first week, and only after a pause, so quick people never see one. A tap anywhere clears it; tapping the thing itself
// counts as done too. Nothing moves with reduce motion: the dim and a still ring stay.
import * as store from "./store.js";
import { now } from "./clock.js";
import { dayKey, keyDate, reduceMotion } from "./util.js";
import { log } from "./tester.js";

export const DAYS = 7;
const g = () => store.get().guide;
// Setup has just finished for someone new.
export function begin() { const s = store.get(); s.guide = { at: dayKey() }; store.save(); }
// late: a light for something that opens after the first week (making your own card, about day 9).
export function active(id, late = false) {
  const x = g();
  if (!x || x[id]) return false;
  if (late) return true;
  return (keyDate(dayKey()) - keyDate(x.at)) / 864e5 < DAYS;
}
export function done(id) { const x = g(); if (!x || x[id]) return; x[id] = 1; store.save(); }

// A visit is a fresh open or a return to the app. "I did it" lights only on a later visit than the one the card was
// kept in (the card is for later in the day).
let visitAt = now();
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") visitAt = now(); });
export function kept() { const x = g(); if (!x) return; x.keptAt = now(); store.save(); }
export const keptBefore = () => { const x = g(); return !!(x && x.keptAt && x.keptAt < visitAt); };

// Home lights wait while anything is over home.
const HOME_BUSY = ["booting", "in-ask", "in-flow", "in-wrap", "in-photos", "in-cards", "in-settings", "in-levels", "in-acct", "in-fpage", "in-levelup"];
const busy = (where) => (where === "home" && HOME_BUSY.some((c) => document.body.classList.contains(c)))
  || !!document.querySelector(".sheet-host, .cam, .ph-viewer, .tip-layer, .lu, .ny-layer") || document.visibilityState !== "visible";

let cur = null;   // { id, el, ... } waiting or lit
export const showing = () => (cur && cur.lit ? cur.id : null);

// el: the element (or a function that finds it). Options:
//   dim     dim the rest of the screen
//   wait    ms of stillness first; any tap restarts it
//   breaths stop by itself after this many breaths (0: until a tap)
//   mark    false: don't count it as done when shown (the hand's cards light one after another)
//   keep    an element whose taps don't clear the light (the hand, while Keep this one is lit)
//   lift    raise the element above its neighbours while lit (a card under another card)
//   where   "home" waits while anything is over home; "flow" only for sheets
//   next    called once this light is over (a tap, or away), so a second light can follow the first
//   onShow  called with the element as it lights (the slider shows its swaying handle then)
//   late    not only in the first week (for things that open later)
export function light(el, id, { dim = true, wait = 1500, breaths = 0, mark = true, keep = null, lift = false, where = "home", next = null, onShow = null, late = false } = {}) {
  if (!active(id, late)) return;
  const find = typeof el === "function" ? el : () => el;
  if (cur && cur.id === id && cur.lit && cur.find() === find()) return;   // already lit: a fresh call leaves it be
  clear();
  const c = (cur = { id, find, dim, breaths, mark, keep, lift, where, next, onShow, lit: false, t: 0 });
  const arm = () => { clearTimeout(c.t); c.t = setTimeout(fire, wait); };
  const fire = () => {
    if (cur !== c) return;
    const e = c.find();
    if (!e || !e.isConnected || !active(id, late)) return clear();
    if (busy(where) || !e.getClientRects().length) return arm();
    show(c, e);
  };
  c.down = (ev) => {
    if (cur !== c) return;
    const e = c.find(), inEl = e && e.contains(ev.target);
    if (!c.lit) { if (inEl) { done(id); clear(); c.next && c.next(); } else arm(); return; }
    if (c.keep && c.keep.contains(ev.target) && !inEl) return;
    end(inEl ? "tap" : "away", !inEl || c.mark);
  };
  document.addEventListener("pointerdown", c.down, true);
  arm();
}

function show(c, e) {
  c.lit = true; c.el = e;
  if (c.mark) done(c.id);
  if (c.onShow) c.onShow(e);
  const rm = reduceMotion();
  const box = document.createElement("div");
  box.className = "guide" + (c.dim ? " dim" : "") + (rm ? " still" : "");
  box.setAttribute("aria-hidden", "true");
  // The dim is its own layer, drawn once: the light only slides and turns it, so the phone never redraws the
  // darkened screen while the light breathes or follows a swaying card (alex 2026-12-02, "Find why Daydeck feels laggy again").
  if (c.dim) box.append(Object.assign(document.createElement("div"), { className: "guide-dim" }));
  document.body.append(box);
  c.box = box;
  if (c.lift) { c.z = e.style.zIndex; e.style.zIndex = "999"; }
  // How much the element's own breath has grown it just now (the light breathes with it on its own), so following
  // it never resizes the light every frame.
  const breath = () => {
    const p = c.anim && c.anim.effect && c.anim.effect.getComputedTiming().progress;
    return p == null ? 1 : 1 + 0.12 * (p < 0.5 ? p : 1 - p);
  };
  // The light follows the element (cards are still dealing, the pill may glide), rotated with it. It's placed by
  // sliding and turning only, and only written when something really moved.
  let last = "", size = "";
  const follow = () => {
    if (cur !== c) return;
    if (!e.isConnected) return clear();
    const r = e.getBoundingClientRect(), cs = getComputedStyle(e), m = new DOMMatrixReadOnly(cs.transform === "none" ? undefined : cs.transform);
    const a = Math.atan2(m.b, m.a), co = Math.abs(Math.cos(a)), si = Math.abs(Math.sin(a));
    const ow = e.offsetWidth || r.width, oh = e.offsetHeight || r.height;
    const s = (ow * co + oh * si ? r.width / (ow * co + oh * si) : 1) / breath();
    const w = Math.round(ow * s * 2) / 2, hh = Math.round(oh * s * 2) / 2;
    const sz = `${w} ${hh} ${Math.round((parseFloat(cs.borderTopLeftRadius) || 0) * s)}`;
    if (sz !== size) { size = sz; box.style.width = `${w}px`; box.style.height = `${hh}px`; box.style.borderRadius = `${Math.round((parseFloat(cs.borderTopLeftRadius) || 0) * s)}px`; }
    const t = `translate(${(r.left + r.width / 2 - w / 2).toFixed(1)}px, ${(r.top + r.height / 2 - hh / 2).toFixed(1)}px) rotate(${a.toFixed(4)}rad)`;
    if (t !== last) { last = t; box.style.transform = t; }
    c.raf = requestAnimationFrame(follow);
  };
  follow();
  // The element itself breathes, on top of whatever it's already doing (composite add keeps its own transform).
  if (!rm) {
    const frames = [{ transform: "scale(1)" }, { transform: "scale(1.06)" }, { transform: "scale(1)" }];
    const opts = { duration: 2400, easing: "ease-in-out", iterations: c.breaths || Infinity };
    try { c.anim = e.animate(frames, { ...opts, composite: "add" }); } catch { c.anim = null; }
    c.ring = box.animate([{ transform: "scale(1)" }, { transform: "scale(1.06)" }, { transform: "scale(1)" }], { ...opts, composite: "add" });
    if (c.breaths) c.anim ? (c.anim.onfinish = () => cur === c && end("end", true)) : (c.t = setTimeout(() => cur === c && end("end", true), 2400 * c.breaths));
  } else if (c.breaths) c.t = setTimeout(() => cur === c && end("end", true), 2400 * c.breaths);
}

function end(how, markIt) {
  const c = cur; if (!c) return;
  if (markIt) done(c.id);
  log("guide", { s: c.id, a: how });
  clear();
  c.next && c.next();
}
export function clear() {
  const c = cur; if (!c) return;
  cur = null;
  clearTimeout(c.t); cancelAnimationFrame(c.raf);
  document.removeEventListener("pointerdown", c.down, true);
  if (c.anim) c.anim.cancel();
  if (c.lift && c.el && c.el.style.zIndex === "999") c.el.style.zIndex = c.z || "";
  if (c.box) { const b = c.box; b.classList.add("out"); setTimeout(() => b.remove(), 250); }
}
export function clearIf(id) { if (cur && cur.id === id) clear(); }
