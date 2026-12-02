// The morning sleep check-in and the evening mood + feelings check-in.
// Transition: the sun stays where it is and grows a little; home fades away; each step's words fade through.
import { h, dayKey, keyDate, clock12, hoursWords, MOODS, CHART_COL, LIFELINE, reduceMotion } from "./util.js";
import * as store from "./store.js";
import { SLEEP_TAGS, SLEEP_MORE, RESTED, band, firstSix, nearestOrder, rankRecent } from "./words.js";
import { openSheet, pillPicker, roundBtn } from "./ui.js";
import { sync as syncNotify } from "./notify.js";
import { log } from "./tester.js";
import { howStep, NOT_DONE } from "./draw.js";
import { makeCard, ownArea } from "./own.js";
import { lastNote, markUsed } from "./sleep.js";
import { now } from "./clock.js";
import * as when from "./when.js";
import * as later from "./later.js";
import * as deck from "./deck.js";
import * as levels from "./levels.js";
import * as crumbs from "./crumbs.js";
import * as feeling from "./feeling.js";
import * as acq from "./acq.js";
import * as photos from "./photos.js";
import * as guide from "./guide.js";
import * as ideas from "./photo-ideas.js";
import { openCamera } from "./camera.js";
import { bubble } from "./path.js";

// A photo, caught at the end of the day (alex 2026-12-02: "users forget to add a photo"). Once today's card is done and
// there's no photo yet, one quiet row on the first evening step, with the card's photo idea; it opens the phone's own
// picker so a photo taken earlier counts. Never on Food cards, rest days or a card not done. Nothing is added to the
// steps: it's skippable and Next works the same.
let cueSeen = "";
function photoCue(k) {
  const d0 = store.get().days[k] || {}, c0 = d0.card && d0.card.done && !d0.rest && d0.card.id ? deck.card(d0.card.id) : null;
  if (!c0 || c0.pillar === "Food" || (d0.ph && cueSeen !== k)) return null;
  const row = h("button.photo-cue.rise", { type: "button" });
  let fresh = !d0.ph;
  const draw = () => {
    const d = store.get().days[k] || {}, has = !!d.ph;
    row.classList.toggle("has", has);
    row.replaceChildren(
      has ? h("span.pc-thumb", null, photos.img(k, "thumb")) : h("span.pc-ic", null, photos.camIcon()),
      h("span.pc-tx", null, h("span.pc-a", null, has ? "Photo added" : "Add a photo from today?"), h("span.pc-b", null, has ? "It's in Your photos" : ideas.lineFor(c0.id))),
      has ? h("span.pc-go", null, "Change") : h("span.pc-chev", { "aria-hidden": "true" }, "›"));
    row.setAttribute("aria-label", has ? "Photo added. Change it" : "Add a photo from today");
  };
  row.addEventListener("click", () => {
    log("photo_row", "tap");
    openCamera(k, { pick: true, onSaved: () => {
      log("photo_row", "saved"); fresh = false; draw();
      if (!(store.get().ph || {}).noted) setTimeout(function wait(n = 0) {
        const busy = document.body.classList.contains("in-flow") || document.querySelector(".sheet-host, .cam, .ph-viewer");
        if (busy && n < 40) return setTimeout(() => wait(n + 1), 1500);
        if (!busy) photos.firstNote();
      }, 3400);
    } });
  });
  draw();
  if (fresh && cueSeen !== k) { cueSeen = k; log("photo_row", "seen"); }
  return row;
}

// Starts a flow from somewhere else (the card draw from home): the sun stays, home steps back.
export function begin(onDone) { finish = onDone; track = null; document.body.classList.add("in-flow"); }

const flow = () => document.getElementById("flow");
const dayNum = (k) => Math.floor(keyDate(k).getTime() / 864e5);
let current = null, finish = null, arcs = 0;
// Tester mode: which check-in is open, which step, when it started, how times were set.
let track = null;
const at = (step) => { if (track) track.step = step; };

export function show(step) {
  const old = current; current = step;
  step.querySelectorAll(".rise").forEach((el, i) => el.style.setProperty("--i", Math.min(i, 3)));
  if (old) { old.classList.remove("in"); old.classList.add("out"); setTimeout(() => old.remove(), 200); }
  flow().append(step);
  requestAnimationFrame(() => requestAnimationFrame(() => step.classList.add("in")));
  const f = step.querySelector("[data-focus]"); if (f) setTimeout(() => f.focus({ preventScroll: true }), 250);
}
let setT = 0;
export function close(saved) {
  // Leaving a check-in or the draw, the glow sinks back down below the screen as it fades (alex 2026-11-27), never drifts up.
  if (document.body.classList.contains("in-flow") && !reduceMotion()) { document.body.classList.add("sunset"); clearTimeout(setT); setT = setTimeout(() => document.body.classList.remove("sunset"), 1400); }
  document.body.classList.remove("in-flow");
  document.documentElement.style.removeProperty("--glow");
  if (current) { current.classList.remove("in"); current.classList.add("out"); const c = current; setTimeout(() => c.remove(), 300); current = null; }
  if (saved) syncNotify();
  if (track && saved) acq.checkedIn();   // first_checkin_completed, once, after a new setup (js/acq.js)
  if (track && saved) {   // anonymous daily counts for the Analytics tab (js/acq.js)
    if (track.kind === "am") acq.morningDone();
    if (track.kind === "pm") { acq.eveningDone(); const d = store.get().days[dayKey()]; if (d && d.card && d.card.done) acq.cardDone(); }
  }
  if (track) { log(track.kind + (saved ? "_done" : "_quit"), saved ? (track.kind === "am" ? { secs: Math.round((Date.now() - track.t0) / 1000), set: track.set || "none" } : { secs: Math.round((Date.now() - track.t0) / 1000) }) : track.step); track = null; }
  const f = finish; finish = null; f && f(saved);
}
export function step(head, body, foot) {
  return h("section.step", { "aria-live": "polite" }, h("div.step-head.rise", null, ...head), h("div.step-body", null, ...body), h("div.col.rise", { style: { gap: "4px" } }, ...foot));
}
export const where = (t) => h("span.where", null, t);
export const spacer = () => h("span", { style: { width: "44px" } });
export const mainBtn = (label, ok, onclick) => {
  const b = h("button.btn-main", { "aria-disabled": ok ? "false" : "true", onclick: () => { if (b.getAttribute("aria-disabled") !== "true") onclick(); } }, label);
  return b;
};

// ---------------- Morning: last night's sleep ----------------
export function morning(onDone) {
  finish = onDone;
  track = { kind: "am", t0: Date.now(), step: "arc" }; log("am_start");
  const howSet = (w) => { track && (track.set = !track.set || track.set === w ? w : "both"); };
  const s = store.get(), k = dayKey(), had = s.days[k] && s.days[k].sleep;
  const prev = Object.keys(s.days).sort().reverse().map((x) => s.days[x].sleep).find(Boolean);
  const st = { bed: had ? had.bed : prev ? prev.bed : 23 * 60, wake: had ? had.wake : prev ? prev.wake : 6 * 60 + 30, rested: had ? had.rested : null, tags: new Set(had ? had.tags : []) };
  // Tapped "Going to sleep" last night: start the moon at that time and the sun at now (when the app was opened).
  const note = had ? null : lastNote(), r5 = (t) => { const d = new Date(t); return Math.round((d.getHours() * 60 + d.getMinutes()) / 5) * 5 % 1440; };
  let fromBtn = null;
  if (note) { st.bed = r5(note.at); st.wake = r5(now()); fromBtn = { bed: st.bed, wake: st.wake }; }
  document.body.classList.add("in-flow");

  // The arc: 6pm on the left, 3am at the top, noon on the right. Drag the moon (bed) and sun (wake), 5 minutes a step.
  const off = (m) => ((m - 1080) + 1440) % 1440, fromOff = (o) => (1080 + o) % 1440;
  const pos = (m) => { const a = Math.PI * off(m) / 1080; return { x: 175 - 150 * Math.cos(a), y: 185 - 150 * Math.sin(a) }; };
  const fit = (which, m) => { let o = off(m); if (o > 1080) o = o > 1260 ? 0 : 1080;
    if (which === "bed") o = Math.min(o, off(st.wake) - 30); else o = Math.max(o, off(st.bed) + 30);
    return fromOff(Math.max(0, Math.min(1080, o))); };
  const NS = (t, a) => h(t, a);
  // The bar runs between the moon (bed) and the sun (wake), into both. New look (alex 2026-11-24): marigold bar, and
  // the moon and sun drawn like little tokens, a flat face with a darker edge underneath (like today's card), a thin
  // highlight on top and a small shadow. The moon's bite is cut out, so the bar shows through it. Held = lifted a little.
  let dragging = null;
  const uid = "arc" + (++arcs);
  const arc = NS("path", { fill: "none", stroke: "#ffa51f", "stroke-width": "10", "stroke-linecap": "round" });
  const hl = (r) => h("path", { d: `M ${(-r * .72).toFixed(1)} ${(-r * .45).toFixed(1)} A ${r - 1.2} ${r - 1.2} 0 0 1 ${(r * .72).toFixed(1)} ${(-r * .45).toFixed(1)}`, fill: "none", stroke: "#fff", "stroke-opacity": ".6", "stroke-width": "1.2", "stroke-linecap": "round" });
  const token = (r, face, edge, mask) => {
    const body = h("g", mask ? { mask: `url(#${uid}-bite)` } : null, h("circle", { cy: "2.5", r: String(r), fill: edge }), h("circle", { r: String(r), fill: face }), hl(r));
    return h("g", null, h("g", { filter: `url(#${uid}-lift)` }, body));
  };
  const defs = h("defs", null,
    h("filter", { id: `${uid}-lift`, x: "-60%", y: "-60%", width: "220%", height: "240%" }, h("feDropShadow", { dx: "0", dy: "2", stdDeviation: "1.8", "flood-color": "#000", "flood-opacity": ".6" })),
    h("mask", { id: `${uid}-bite`, maskUnits: "userSpaceOnUse", x: "-30", y: "-30", width: "60", height: "60" },
      h("rect", { x: "-30", y: "-30", width: "60", height: "60", fill: "#fff" }), h("circle", { cx: "5", cy: "-4", r: "11", fill: "#000" })));
  const moon = token(13, "#d9d6ee", "#8f8bb0", true), sun = token(12, "#ffa51f", "#a85f06", false);
  const svg = h("svg", { viewBox: "0 0 350 200", role: "img" }, defs,
    h("path", { d: "M 25 185 A 150 150 0 0 1 325 185", fill: "none", stroke: "rgba(239,237,233,0.12)", "stroke-width": "10", "stroke-linecap": "round" }),
    arc, moon, sun);
  const hrs = h("div.arc-hours");
  const tBed = h("b"), tWake = h("b");
  const toVal = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  const iBed = h("input", { type: "time", step: "300", "aria-label": "Went to sleep" }), iWake = h("input", { type: "time", step: "300", "aria-label": "Woke up" });
  const draw = () => {
    const b = pos(st.bed), w = pos(st.wake), large = off(st.wake) - off(st.bed) > 1080 ? 1 : 0;
    arc.setAttribute("d", `M ${b.x.toFixed(1)} ${b.y.toFixed(1)} A 150 150 0 ${large} 1 ${w.x.toFixed(1)} ${w.y.toFixed(1)}`);
    moon.setAttribute("transform", `translate(${b.x.toFixed(1)} ${b.y.toFixed(1)})${dragging === "bed" ? " scale(1.15)" : ""}`);
    sun.setAttribute("transform", `translate(${w.x.toFixed(1)} ${w.y.toFixed(1)})${dragging === "wake" ? " scale(1.15)" : ""}`);
    const mins = (st.wake - st.bed + 1440) % 1440;
    hrs.textContent = hoursWords(mins);
    tBed.textContent = clock12(st.bed); tWake.textContent = clock12(st.wake);
    iBed.value = toVal(st.bed); iWake.value = toVal(st.wake);
    svg.setAttribute("aria-label", `Slept from ${clock12(st.bed)} to ${clock12(st.wake)}, ${hoursWords(mins)}`);
  };
  const pt = (e) => { const r = svg.getBoundingClientRect(); return { x: (e.clientX - r.left) * 350 / r.width, y: (e.clientY - r.top) * 200 / r.height }; };
  const toMin = (p) => { let a = Math.atan2(185 - p.y, 175 - p.x); if (a < 0) a = p.x < 175 ? 0 : Math.PI; return fromOff(Math.round(a / Math.PI * 1080 / 5) * 5); };
  svg.addEventListener("pointerdown", (e) => {
    const p = pt(e), b = pos(st.bed), w = pos(st.wake), db = Math.hypot(p.x - b.x, p.y - b.y), dw = Math.hypot(p.x - w.x, p.y - w.y);
    if (Math.min(db, dw) > 48) return;
    dragging = db < dw ? "bed" : "wake"; try { svg.setPointerCapture(e.pointerId); } catch { /* older browsers */ }
    st[dragging] = fit(dragging, toMin(p)); draw(); e.preventDefault(); howSet("drag");
  });
  svg.addEventListener("pointermove", (e) => { if (!dragging) return; st[dragging] = fit(dragging, toMin(pt(e))); draw(); });
  const up = () => { if (!dragging) return; dragging = null; draw(); };
  svg.addEventListener("pointerup", up); svg.addEventListener("pointercancel", up);
  const fromInput = (which, inp) => { const [a, b] = inp.value.split(":").map(Number); if (isNaN(a)) return; st[which] = fit(which, a * 60 + Math.round(b / 5) * 5); draw(); };
  iBed.addEventListener("change", () => { howSet("wheel"); fromInput("bed", iBed); }); iWake.addEventListener("change", () => { howSet("wheel"); fromInput("wake", iWake); });
  if (fromBtn) { st.wake = fit("wake", st.wake); st.bed = fit("bed", st.bed); fromBtn = { bed: st.bed, wake: st.wake }; }
  draw();

  const done = mainBtn("Done", st.rested != null, () => {
    const s2 = store.get(), d = store.day(k), n = dayNum(k);
    // at: when the morning check-in was done, so the morning nudge can come at their usual time (js/morning.js).
    // Changing an old night later keeps its first time; a night first noted on a later day gets none.
    const at = d.sleep && d.sleep.at ? d.sleep.at : k === dayKey() ? now() : undefined;
    d.sleep = { bed: st.bed, wake: st.wake, rested: st.rested, tags: [...st.tags] };
    if (at) d.sleep.at = at;
    st.tags.forEach((t) => (s2.sleepTags.last[t] = n));
    if (!s2.started) s2.started = k;
    if (fromBtn) { markUsed(); log("sleep_prefill", { moved: st.bed !== fromBtn.bed || st.wake !== fromBtn.wake }); }
    store.save();
    // Back home; the card is its own step, drawn from home. While a week card runs there's no draw (alex 2026-12-01):
    // the week card comes up next instead, with a time for today, then is set down on home.
    const wk = k === dayKey() ? later.running(k) : null;
    if (wk && !wk.tickedToday) { import("./draw.js").then((m) => m.weekDay(wk, () => close(true))).catch(() => close(true)); return; }
    close(true);
  });
  const rested = h("div.pills", { style: { justifyContent: "center" }, role: "radiogroup", "aria-label": "How rested do you feel?" },
    RESTED.map((label, i) => h("button.pill", { role: "radio", "aria-checked": String(st.rested === i), "aria-pressed": String(st.rested === i), onclick: (e) => {
      st.rested = i; at("rested"); rested.querySelectorAll(".pill").forEach((p, j) => { p.setAttribute("aria-pressed", String(j === i)); p.setAttribute("aria-checked", String(j === i)); });
      done.setAttribute("aria-disabled", "false"); nightLine();
    } }, label)));
  // M1 (alex 2026-12-02): last night, in a feeling, from their own past mornings. Only when it's true.
  const amLine = feeling.canNightLine(k) ? h("p.am-line", { "aria-live": "polite" }) : null, amSaid = new Set();
  const nightLine = () => { if (!amLine) return; const n = feeling.nightLine(st.rested, k);
    amLine.replaceChildren(...(n ? [h("b", { style: { color: n.col } }, n.head), " ", n.line] : []));
    if (n && !amSaid.has(n.kind)) { amSaid.add(n.kind); log("am_feel_line", n.kind); } };
  const moreBtn = h("button.btn-quiet", { onclick: () => extras() });
  const moreLabel = () => (moreBtn.textContent = st.tags.size ? `About last night · ${st.tags.size} noted` : "Add more about last night");
  moreLabel();
  const extras = () => { at("extras"); log("am_extras"); return openSheet((panel, closeSheet) => {
    const s2 = store.get(), base = SLEEP_TAGS.concat(SLEEP_MORE, s2.sleepTags.own.filter((w) => !SLEEP_TAGS.includes(w) && !SLEEP_MORE.includes(w)));
    const { main, more } = rankRecent(base, s2.sleepTags.last);
    st.tags.forEach((t) => { if (!main.includes(t)) { main.push(t); more.splice(more.indexOf(t), 1); } });
    const pick = pillPicker({ main, more, picked: st.tags,
      onToggle: (w) => { st.tags.has(w) ? st.tags.delete(w) : st.tags.add(w); },
      onAdd: (w) => { if (!s2.sleepTags.own.includes(w) && !base.includes(w)) s2.sleepTags.own.push(w); if (!main.includes(w)) main.push(w); const i = more.indexOf(w); if (i >= 0) more.splice(i, 1); st.tags.add(w); store.save(); },
      noteOnce: () => (s2.notes.sleepOwn ? false : (s2.notes.sleepOwn = true, store.save(), true)) });
    panel.append(h("div.col", { style: { gap: "4px" } }, h("h2", null, "About last night"), h("span.sub", null, "Tap any that fit.")), pick.el,
      h("button.btn-main", { onclick: () => closeSheet("done") }, "Done"));
  }, { label: "About last night", onClose: moreLabel }); };

  show(step(
    [roundBtn("close", "Not now", () => close(false)), where("Start your day"), spacer()],
    [h("h1.q.rise", null, "Last night"), h("div.arc-wrap.rise", null, svg, hrs),
      h("div.times.rise", null, h("label.time", null, h("span", null, "Went to sleep"), tBed, iBed), h("label.time", null, h("span", null, "Woke up"), tWake, iWake)),
      fromBtn ? h("p.from-btn.rise", null, "From your sleep button. Move them if they're off.") : null,
      h("div.col.rise", { style: { gap: "8px" } }, h("span.q2", null, "How rested do you feel?"), rested)],
    [amLine, moreBtn, done, LIFELINE()].filter(Boolean)));
  nightLine();
}

// ---------------- Evening: mood, then feelings ----------------
const RGB = CHART_COL.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
const mix = (v) => { const f = v / 100 * 6, i = Math.min(5, Math.floor(f)), t = f - i; return RGB[i].map((c, j) => Math.round(c + (RGB[i + 1][j] - c) * t)); };
const toMood = (v) => Math.min(6, Math.floor(v / 100 * 7));

export function evening(onDone) {
  finish = onDone;
  track = { kind: "pm", t0: Date.now(), step: "mood" }; log("pm_start");
  const s = store.get(), k = dayKey(), had = s.days[k] || {};
  const st = { v: had.mood != null ? had.mood * 100 / 7 + 7 : 50, touched: had.mood != null, feel: new Set(had.feel || []), added: [], ans: had.card ? { how: had.card.how, felt: had.card.felt } : {} };
  // Step 3 (alex 2026-11-17): with a card still to answer, "How did doing it feel?"; otherwise "Anything else go well
  // today?". Both have "+ Make my own card" under them.
  const answered = !!(had.card && had.card.felt && had.card.felt.length && had.mood == null);   // said on home, after "I did it"
  const cid = had.card && had.card.id && !had.rest && !answered ? had.card.id : null;
  // Making your own card opens at level 6 (alex 2026-11-25). Before that, a day with no card to answer ends at step 2.
  const own = levels.isOpen("own"), N = cid || own ? 3 : 2;
  document.body.classList.add("in-flow");
  const tint = () => document.documentElement.style.setProperty("--glow", st.touched ? mix(st.v).join(" ") : "255 165 31");

  const one = () => {
    at("mood");
    const word = h("div.mood-word", { "aria-live": "polite" });
    const next = mainBtn(st.touched ? "Next" : "Slide to answer", st.touched, two);
    const range = h("input", { type: "range", min: "0", max: "100", value: String(Math.round(st.v)), "aria-label": "How was today?", "data-focus": "" });
    const upd = () => { const m = toMood(st.v); word.textContent = st.touched ? MOODS[m] : " "; word.style.color = `rgb(${mix(st.v).join(" ")})`; range.setAttribute("aria-valuetext", MOODS[m]); tint(); };
    range.addEventListener("input", () => { st.v = +range.value; st.touched = true; next.textContent = "Next"; next.setAttribute("aria-disabled", "false"); upd(); unnudge(); });
    upd();
    // Day one (alex 2026-12-02, thread "Finish tutorials for every feature"): someone new who hasn't touched the slider
    // after a moment sees the rest dim and its handle sway left and right ("slide me", not "tap me"). The real handle
    // hides while a drawn one sways in its place. Touching the slider ends it; once ever.
    const nub = h("span.slide-nub", { "aria-hidden": "true" });
    const unnudge = () => { guide.done("slide"); guide.clearIf("slide"); range.classList.remove("nudging"); nub.remove(); };
    const sway = () => {
      const w = range.offsetWidth, x = range.offsetLeft + 16 + (w - 32) * (+range.value / 100);
      Object.assign(nub.style, { left: `${x - 16}px`, top: `${range.offsetTop + range.offsetHeight / 2 - 16}px` });
      range.classList.add("nudging");
    };
    // Crumbs (alex 2026-11-23): today's crumbs first, so there's something to look back on before answering.
    // Part of this step, not a step of its own. The latest four show; the rest are in Your days.
    const cr = crumbs.ofDay(k);
    if (cr.length) log("crumbs_seen", Math.min(cr.length, 20));
    const replay = cr.length ? h("div.crumb-replay.rise", null, h("span.note", null, "Your crumbs today"), cr.slice(-4).map((c) => crumbs.row(c)),
      cr.length > 4 ? h("span.note", null, `and ${cr.length - 4} earlier, in Your days`) : null) : null;
    show(step(
      [roundBtn("close", "Not now", () => close(false)), where(`End your day · 1 of ${N}`), spacer()],
      [replay, h("h1.q.rise", null, "How was today?"), h("div.rise", null, word), h("div.col.rise", { style: { gap: "8px" } }, range, h("div.ends", null, h("span", null, "Awful"), h("span", null, "Great")))],
      [photoCue(k), next, LIFELINE()]));
    if (!st.touched && guide.active("slide")) {
      range.parentElement.style.position = "relative"; range.after(nub);
      guide.light(nub, "slide", { where: "flow", onShow: sway, next: unnudge });
    }
  };
  const two = () => {
    const m = toMood(st.v), b = band(m), s2 = store.get();
    at("feelings"); log("pm_feelings", m);
    const L = (s2.feel.last[b] = s2.feel.last[b] || {});
    const order = [...new Set(firstSix(b).concat(s2.feel.own, nearestOrder(b)))];
    const ranked = order.slice().sort((x, y) => ((L[y] || 0) - (L[x] || 0)) || order.indexOf(x) - order.indexOf(y));
    const main = ranked.slice(0, 6).sort((x, y) => order.indexOf(x) - order.indexOf(y));
    // Crumbs: a couple of words from each other band today's crumbs pointed to join the first ones (up to 3 extra).
    let extra = 0;
    crumbs.bands(k).filter((cb) => cb !== b).forEach((cb) => firstSix(cb).slice(0, 2).forEach((w) => { if (extra < 3 && !main.includes(w)) { main.push(w); extra++; } }));
    st.feel.forEach((w) => { if (w !== "Not sure" && !main.includes(w)) main.push(w); });
    const more = ranked.filter((x) => !main.includes(x));
    const done = N === 3 ? mainBtn("Next", st.feel.size > 0, three) : mainBtn("Done", st.feel.size > 0, () => save());
    const pick = pillPicker({ main, more, picked: st.feel, notSure: "Not sure",
      onToggle: (w) => { st.feel.has(w) ? st.feel.delete(w) : st.feel.add(w); done.setAttribute("aria-disabled", st.feel.size ? "false" : "true"); },
      onAdd: (w) => { w = w.toLowerCase(); if (!s2.feel.own.includes(w) && !order.includes(w)) s2.feel.own.push(w); if (!main.includes(w)) main.push(w); const i = more.indexOf(w); if (i >= 0) more.splice(i, 1); st.feel.add(w); done.setAttribute("aria-disabled", "false"); store.save(); },
      noteOnce: () => (s2.notes.feelOwn ? false : (s2.notes.feelOwn = true, store.save(), true)) });
    show(step(
      [roundBtn("back", "Back", one), where(`End your day · 2 of ${N}`), spacer()],
      [h("span.q2.rise", { style: { color: CHART_COL[m], fontWeight: "600" } }, MOODS[m]), h("h1.q.rise", null, "What were you feeling?"), h("div.rise", null, pick.el)],
      [done, LIFELINE()]));
  };
  const did = !!(cid && had.card.done);
  const make = () => { at("own"); makeCard({ k, back: three, kept: three }); };
  // The moment it was kept for has passed and it isn't done (alex 2026-11-28, js/when.js): "Still got a minute?",
  // I did it / Let it rest, the same size. Never "missed". Asked once per evening; Back goes to the feelings.
  let minuteAsked = false;
  const minute = () => {
    minuteAsked = true; at("minute");
    const yes = h("button.btn-main", { onclick: () => { log("still_minute", "did"); minuteDid = true; three(); } }, "I did it");
    const no = h("button.btn-main.soft", { onclick: () => { log("still_minute", "rest"); st.ans = { how: 0, felt: [] }; save(); } }, "Let it rest");
    show(step(
      [roundBtn("back", "Back", two), where(`End your day · 3 of ${N}`), spacer()],
      [h("h1.q.rise", null, "Still got a minute?"), h("p.sub.rise", { style: { textAlign: "center" } }, deck.card(cid).text)],
      [h("div.col", { style: { gap: "12px" } }, yes, no), LIFELINE()]));
  };
  let minuteDid = false;
  const three = () => {
    if (cid && !did && !minuteAsked && st.ans.how == null && when.passed(had.card)) return minute();
    if (cid) {
      at("card");
      show(howStep(cid, st.ans, minuteAsked ? minute : two, (a) => { st.ans = a; save(); }, `End your day · 3 of ${N}`, { did: did || minuteDid, extra: own ? ownArea(k, make) : null,
        onChange: (f) => { st.ans = f.includes(NOT_DONE) ? { how: 0, felt: [] } : { how: deck.howFromFelt(f), felt: f }; } }));
      return;
    }
    at("else");
    show(step(
      [roundBtn("back", "Back", two), where(`End your day · 3 of ${N}`), spacer()],
      [h("h1.q.rise", null, "Anything else go well today?"), h("div.rise", null, ownArea(k, make))],
      [mainBtn("Done", true, save), LIFELINE()]));
    // Making your own card (alex 2026-12-02, thread "Finish tutorials for every feature"): the first night it's here,
    // after a pause, "Make my own card" breathes with the rest dimmed. Done or any tap clears it; it's never a must.
    // It opens about day 9, so this light isn't held to the first week. Not on the card's own step, where they're answering.
    if (!(store.get().days[k] || {}).made) guide.light(() => document.querySelector(".own-btn"), "own", { where: "flow", late: true });
  };
  const save = () => {
    const s2 = store.get(), d = store.day(k), m = toMood(st.v), b = band(m), n = dayNum(k);
    d.mood = m; d.feel = [...st.feel];
    const a = st.ans;
    if (cid && a.how != null) {
      const first = d.card.how == null;
      d.card.how = a.how; d.card.felt = a.felt || [];
      d.card.done = a.how >= 1;
      if (first) { deck.howWent(cid, a.how); deck.feltWent(cid, d.card.felt); }
      const p = deck.card(cid).pillar;
      d.pil = (d.pil || []).filter((x) => x !== p);
      if (a.how >= 1) d.pil.unshift(p);
      deck.madePil(d).forEach((x) => { if (!d.pil.includes(x)) d.pil.push(x); });   // own cards always count
      log("card_how", { id: deck.tid(cid), how: a.how });
      if (d.card.felt.length) log("card_felt", { id: deck.tid(cid), f: d.card.felt.map((w) => deck.FELT.indexOf(w)) }); // positions only, never words
    }
    const L = (s2.feel.last[b] = s2.feel.last[b] || {});
    st.feel.forEach((w) => { if (w !== "Not sure") L[w] = n; });
    if (!s2.started) s2.started = k;
    store.save();
    const t = feeling.night(k);   // the feeling, given back (js/feeling.js): the done card's screen, else a no-card one
    if (t) tonightStep(t); else close(true);
  };
  tint(); one();
}

// ---------------- Tonight: the feeling, given back ----------------
// (alex 2026-12-02, mockups https://claude.ai/artifact/2eWf2bjrrjTH54UvUh9yeg) The last screen of End your day on days
// the card was done. A1: how they woke, how the card left them, how the day ended. A3: today beside the last two times
// this card lifted them. Feeling words only, never numbers. Goodnight goes home.
const feelWordsOf = (d) => (d && d.feel ? d.feel.filter((w) => w !== "Not sure").slice(0, 3) : []).concat(d && d.mood != null && !(d.feel || []).length ? [MOODS[d.mood]] : []);
function tonightStep(t) {
  at("tonight");
  const k = t.k, c = deck.card(t.id) || {};
  const pic = (day, cls) => photos.has(day)
    ? h(`div.${cls}`, null, photos.img(day, cls === "tn-card" ? "full" : "thumb"))
    : h(`div.${cls}.face`, null, h("span.ctag", null, h("i", { style: { background: deck.PILLAR_COL[c.pillar] || "#a9a59d" } }), c.pillar || ""), h("span.tn-task", null, c.text || ""));
  // A day's own picture: its photo, else its card's face, else the feelings it was named by.
  const dayPic = (day, id, cls, words) => { const cc = id ? deck.card(id) || {} : null;
    return photos.has(day) ? h(`div.${cls}`, null, photos.img(day, "thumb"))
      : cc ? h(`div.${cls}.face`, null, h("span.ctag", null, h("i", { style: { background: deck.PILLAR_COL[cc.pillar] || "#a9a59d" } }), cc.pillar || ""), h("span.tn-task", null, cc.text || ""))
      : h(`div.${cls}.face.words`, null, ...(words || []).map((w) => h("span", null, w.toLowerCase()))); };
  const col = (c, w) => h("b", { style: { color: c } }, w);
  let body, foot = [mainBtn("Goodnight", true, () => close(true)), LIFELINE()];
  if (t.v === "n2") {
    // Days like this before: an earlier low day, and the okay day after it. Only ever true; never about the card.
    const dn = (store.get().days || {})[t.nk] || {};
    body = [h("h1.tn-big.rise", null, "You've had days like this before."),
      h("p.sub.tn-sub.rise", null, "On ", later.shortDate(t.pk), ", you felt ", col(t.col, t.word), " too. The next day was ", col(t.nextCol, t.next), "."),
      h("div.tn-pair.rise", null,
        h("div.tn-mini", null, dayPic(t.pk, null, "tn-pic", t.feel.length ? t.feel : [t.mood]), h("b", { style: { color: t.col } }, t.mood), h("span", null, later.shortDate(t.pk))),
        h("span.tn-arrow", { "aria-hidden": "true" }, "›"),
        h("div.tn-mini", null, dayPic(t.nk, dn.card && dn.card.done ? dn.card.id : null, "tn-pic", feelWordsOf(dn)), h("b", { style: { color: t.nextCol } }, MOODS[dn.mood]), h("span", null, later.shortDate(t.nk)))),
      t.good ? h("div.tn-said.rise", null, h("span", null, "On a good day, you said what helped:"), h("b", null, t.good.words.join(" · ")), h("span.when", null, later.shortDate(t.good.k))) : null];
  } else if (t.v === "n3") {
    // What helped on a day like this: a card that still lifted them on an earlier low day.
    const cc = deck.card(t.id) || {};
    body = [h("h1.tn-big.rise", null, "On a day like this, this still helped."),
      h("div.tn-top.rise", { style: { marginTop: "24px" } }, photos.has(t.pk) ? h("div.tn-card", null, photos.img(t.pk, "full")) : h("div.tn-card.face", null, h("span.ctag", null, h("i", { style: { background: deck.PILLAR_COL[cc.pillar] || "#a9a59d" } }), cc.pillar || ""), h("span.tn-task", null, cc.text || ""), h("span.tn-felt", null, feeling.short(t.word))),
        photos.has(t.pk) ? h("div.tn-stamp", null, h("span.ctag", null, h("i", { style: { background: deck.PILLAR_COL[cc.pillar] || "#a9a59d" } }), cc.pillar || ""), h("b", null, cc.text || ""), h("span.tn-felt", null, feeling.short(t.word))) : null),
      h("p.sub.tn-sub.rise", null, "A ", col(t.col, t.mood), " day, ", later.shortDate(t.pk))];
  } else if (t.v === "n7") {
    // A good day: anything that helped? Optional; Goodnight works with nothing picked. Shown on a harder day (N2).
    const picked = new Set(t.picked || []);
    const pills = h("div.pills.tn-pills.rise", null, feeling.HELPED.map((w) => h("button.pill", { "aria-pressed": String(picked.has(w)), onclick: (e) => {
      picked.has(w) ? picked.delete(w) : picked.add(w); e.currentTarget.setAttribute("aria-pressed", String(picked.has(w)));
      feeling.helped(k, feeling.HELPED.filter((x) => picked.has(x)));
    } }, w)));
    body = [h("h1.tn-big.rise", null, h("span", { style: { color: CHART_COL[t.mood] } }, "A good day.")),
      h("p.sub.tn-sub.rise", null, "Anything that helped? Next time a day is harder, you'll see it."), pills];
    foot = [mainBtn("Goodnight", true, () => { log("helped", picked.size); close(true); }), LIFELINE()];
  } else if (t.v === "a3") {
    const head = t.same ? h("h1.tn-big", null, h("span", { style: { color: feeling.KIND_COL.lift } }, feeling.short(t.word)), " again.") : h("h1.tn-big", null, "It lifted you ", h("span", { style: { color: feeling.KIND_COL.lift } }, "again"), ".");
    const mini = (x, today) => h(`div.tn-mini${today ? ".today" : ""}`, null, pic(x.k, "tn-pic"), h("b", null, feeling.short(x.word)), h("span", null, today ? "Today" : later.shortDate(x.k)));
    body = [h("div.rise", null, head), h("p.sub.tn-sub.rise", null, "Like the last times you did it."),
      h("div.tn-trio.rise", null, ...t.past.map((x) => mini(x)), mini({ k, word: t.word }, true))];
  } else {
    body = [h("div.rise.tn-top", null, pic(k, "tn-card"), photos.has(k) ? h("div.tn-stamp", null, h("span.ctag", null, h("i", { style: { background: deck.PILLAR_COL[c.pillar] || "#a9a59d" } }), c.pillar || ""), h("b", null, c.text || "")) : null),
      h("div.tn-rows.rise", null, ...t.rows.map((r) => h("div.tn-row", null, h("span", null, r.label), h("b", { style: { color: r.col } }, r.word)))),
      t.gentle ? h("p.sub.tn-sub.rise", null, "You did it anyway.") : null];
  }
  feeling.seen(t);
  log("tonight_seen", t.v);
  show(step([spacer(), where("End your day"), spacer()], body.filter(Boolean), foot));
  // Day one (alex 2026-12-02, thread "Finish tutorials for every feature"): the first time a card lifted someone new,
  // a bubble grows out of the feeling word to say why it was asked. Only for a lift, because only then does it come
  // back (the hand's dot, the kept card's memory). About 4 seconds or a tap; once ever.
  const mem = t.v === "a1" && t.kind === "lift" && feeling.memOf(t.word);
  if (mem && guide.active("tonight")) {
    guide.done("tonight");
    setTimeout(() => {
      const w = [...document.querySelectorAll(".tn-row")].map((r) => r.querySelector("b")).find((b) => b && b.textContent === t.rows.find((r) => r.label === "After your card").word);
      if (!w || !w.isConnected || !document.body.classList.contains("in-flow")) return;
      bubble(w, "This comes back.", ` Next time you draw this card, you'll see ${mem}.`, null, null, { grow: true, ms: 4000 });
      log("guide", { s: "tonight", a: "seen" });
    }, reduceMotion() ? 400 : 1000);
  }
}
