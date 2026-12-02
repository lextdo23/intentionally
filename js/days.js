// Your days: one scrolling page. Your moods, Mood and sleep, Mood and what you did, What seems to help you.
// Slides in from the right like iPhone Settings; "‹ Today" or a swipe in from the left edge goes back.
import { h, mostPicked, MOODS, CHART_COL as MOOD_COL, moodWord, dayKey, addDays, dayTitle, clock12, hoursWords, sleepMins, smoothPath, reduceMotion, LIFELINE, keyDate, MONTH } from "./util.js";
import { weeksSection } from "./wrapped.js";
import { doctorButton } from "./doctor.js";
import * as store from "./store.js";
import { MONTH_NAME, moodSeries, mostlyWord, oldestBack, sleepPattern, sleepHours, inSleepBand, helps, goodCount, moodActivities, lifts, whenWords, KIND_WORD, FELT_KIND } from "./stats.js";
import { RESTED } from "./words.js";
import { openSheet, roundBtn, spring } from "./ui.js";
import { log } from "./tester.js";
import * as levels from "./levels.js";
import * as tips from "./tips.js";
import * as crumbs from "./crumbs.js";
import * as guide from "./guide.js";
import { bubble, closeNotYet } from "./path.js";

import { img, openViewer } from "./photos.js";
import * as later from "./later.js";
import { whenSheet, inviteSheet } from "./stack.js";
import { canShare } from "./friends.js";
import { PILLAR_COL, card as cardOf, HOW, ownCard } from "./deck.js";
export { PILLAR_COL };
const NAME = { A: "Your moods", B: "Mood and sleep", E: "What lifts you", C: "Mood and activities", D: "What seems to help you" };
// Cards added later join an older saved order next to their neighbour (What lifts you goes before Mood and activities).
const fullOrder = (o) => { const out = o.slice(); Object.keys(NAME).forEach((k) => { if (!out.includes(k)) { const i = out.indexOf("C"); out.splice(i < 0 ? out.length : i, 0, k); } }); return out; };
let view = "week", back = 0, origin = null, onClosed = null, helpsSeen = false;
const root = () => document.getElementById("days");
const coloured = (m, text) => h("span", { style: { color: MOOD_COL[m], fontWeight: "600" } }, text || moodWord(m));

// ---------- open / close: slides in from the right like iPhone Settings; swipe in from the left edge to go back ----------
// One number, p: 0 = closed, 1 = open. A spring or your finger moves it.
let p = 0, stop = () => {};
const homeEls = () => [document.getElementById("home"), document.getElementById("sun")];
function draw(v) {
  p = v; const W = innerWidth, el = root(), dim = document.getElementById("dim"), k = Math.max(0, Math.min(1, v));
  el.style.transform = `translateX(${(1 - v) * W}px)`;
  homeEls().forEach((e) => { e.style.transition = "none"; e.style.transform = `translateX(${-0.3 * W * k}px)`; });
  dim.style.transition = "none"; dim.style.opacity = String(k * 0.6);
}
function clearDraw() {
  const el = root(), dim = document.getElementById("dim");
  el.style.transform = ""; dim.style.opacity = ""; dim.style.transition = "";
  homeEls().forEach((e) => { e.style.transform = ""; e.style.transition = ""; });
}
function to(target, vel, done) {
  stop();
  if (reduceMotion()) { draw(target); const a = root().animate([{ opacity: target ? 0 : 1 }, { opacity: target ? 1 : 0 }], { duration: 150 }); a.finished.then(() => done && done()); return; }
  stop = spring(p, target, (vel || 0) / innerWidth, draw, done);
}
// focus (from the morning notification, js/morning.js): { sec: "B" | "C" | "D" | "E", id (a help line), tab ("harder") }.
export function openDays(fromEl, closed, focus) {
  guide.done("days");
  intro = focus ? null : introDay();
  onClosed = closed; origin = fromEl; back = 0; log("days_open"); helpsSeen = false; actsSeen = false; liftsSeen = false; sleepSeen = false; sleepSlid = false; sleepSel = null;
  if (focus && focus.sec === "E") liftsView = focus.tab === "harder" ? "harder" : "any";
  const el = root(); clearTimeout(spotT); el.classList.remove("spot", "spotting"); render();
  const sc = el.querySelector(".scroll");
  sc.scrollTop = 0;
  const target = focus ? spotTarget(focus) : null;
  if (target) sc.scrollTop = Math.max(0, target.getBoundingClientRect().top - sc.getBoundingClientRect().top - 140);
  draw(0); el.classList.add("open");
  document.body.classList.add("in-days");
  to(1, 0, target ? () => spotlight(target) : intro ? playIntro : null);
}
// Day one in Your days (alex 2026-12-02, thread "Finish tutorials for every feature", mockup
// https://claude.ai/artifact/E6zyWwRsuJEso631rp9UYY): the very first time someone new opens it with one day noted,
// that day's dot drops onto the week and rings twice, then a bubble grows out of it: "Day one. Give it a few weeks and
// patterns start to show." No button; it goes after about 4 seconds or on any tap, and never shows again.
// Reduce motion: the dot is just there and the bubble just appears.
let intro = null, introT = 0;
function introDay() {
  const s = store.get();
  if (!s.guide || (s.notes || {}).daysIntro) return null;
  const noted = Object.keys(s.days).filter((k) => s.days[k].mood != null);
  return noted.length === 1 ? noted[0] : null;
}
function playIntro() {
  const k = intro; intro = null;
  const s = store.get(); s.notes = s.notes || {}; s.notes.daysIntro = 1; store.save();
  const dot = root().querySelector(`circle[data-k="${k}"]`);
  if (!dot || !document.body.classList.contains("in-days")) return;
  const rm = reduceMotion();
  dot.style.opacity = "";
  if (!rm) {
    dot.style.transformBox = "fill-box"; dot.style.transformOrigin = "center";
    dot.animate([{ transform: "scale(0)" }, { transform: "scale(1.25)", offset: 0.6 }, { transform: "scale(1)" }], { duration: 600, delay: 100, easing: "ease-out", fill: "backwards" });
    const ring = h("circle", { cx: dot.getAttribute("cx"), cy: dot.getAttribute("cy"), r: dot.getAttribute("r"), fill: "none", stroke: dot.getAttribute("fill"), "stroke-width": "2", "vector-effect": "non-scaling-stroke", "pointer-events": "none", style: { transformBox: "fill-box", transformOrigin: "center", opacity: "0" } });
    dot.after(ring);
    const a = ring.animate([{ transform: "scale(1)", opacity: 0.8 }, { transform: "scale(3.5)", opacity: 0 }], { duration: 700, delay: 700, iterations: 2, easing: "ease-out" });
    a.finished.then(() => ring.remove(), () => ring.remove());
  }
  clearTimeout(introT);
  introT = setTimeout(() => {
    if (!document.body.classList.contains("in-days") || !dot.isConnected) return;
    bubble(dot, "Day one.", " Give it a few weeks and patterns start to show.", null, null, { grow: true, ms: 4000 });
    log("guide", { s: "days_why", a: "seen" });
  }, rm ? 600 : 1600);
}
// The spotlight (alex 2026-11-28, picked over an outline or a glow): for about 2 seconds everything except the
// answer dims, then the page comes back. No new colour and no glow. A touch ends it early.
const SPOT = { B: ".card.slp p.lead", C: ".card.acts p.lead", E: ".card.lifts p.lead" };
function spotTarget(f) {
  const el = root();
  if (f.sec === "D") { const all = [...el.querySelectorAll(".helps-card .help")]; return all.find((x) => x.dataset.id === f.id) || null; }
  return SPOT[f.sec] ? el.querySelector(SPOT[f.sec]) : null;
}
let spotT = 0;
function spotlight(target) {
  const el = root(), card = target.closest(".card");
  if (!card || !el.classList.contains("open")) return;
  let part = target; while (part.parentElement && part.parentElement !== card) part = part.parentElement;
  el.querySelectorAll(".spot-card, .spot-on").forEach((x) => x.classList.remove("spot-card", "spot-on"));
  card.classList.add("spot-card"); part.classList.add("spot-on");
  el.classList.add("spotting"); void el.offsetWidth; el.classList.add("spot");
  const end = () => { clearTimeout(spotT); el.classList.remove("spot"); el.removeEventListener("pointerdown", end, true); spotT = setTimeout(() => el.classList.remove("spotting"), 500); };
  clearTimeout(spotT); spotT = setTimeout(end, 2000);
  el.addEventListener("pointerdown", end, true);
}
function closeDays(vel) {
  if (!document.body.classList.contains("in-days")) return;
  document.body.classList.remove("in-days");
  clearTimeout(introT); closeNotYet();
  to(0, vel, () => { clearDraw(); root().classList.remove("open"); onClosed && onClosed(); });
}
// The left-edge swipe: the page follows your finger; let go past a third (or flick) and it goes back to Today.
function edgeSwipe(edge) {
  let x0 = null, pts = [];
  edge.addEventListener("pointerdown", (e) => { x0 = e.clientX; pts = [[performance.now(), e.clientX]]; stop(); try { edge.setPointerCapture(e.pointerId); } catch { /* ok */ } });
  edge.addEventListener("pointermove", (e) => {
    if (x0 == null) return; const t = performance.now(); pts.push([t, e.clientX]); pts = pts.filter((q) => t - q[0] < 100);
    draw(1 - Math.max(0, e.clientX - x0) / innerWidth);
  });
  const end = () => {
    if (x0 == null) return; x0 = null;
    const a = pts[0], b = pts[pts.length - 1], v = pts.length > 1 ? (b[1] - a[1]) / Math.max(1, b[0] - a[0]) * 1000 : 0;
    if ((1 - p) + v * 0.2 / innerWidth > 0.33 || v > 800) closeDays(-v); else to(1, -v);
  };
  edge.addEventListener("pointerup", end); edge.addEventListener("pointercancel", end);
}

// ---------- page ----------
function render() {
  const s = store.get(), el = root();
  el.replaceChildren(h("div.bg"), h("div.scroll", null, h("div.page", null,
    h("div.page-head", null, roundBtn("back", "Back to today", () => closeDays()), h("button.btn-pill", { onclick: arrange }, "Edit")),
    h("h1.big-title", null, "Your days"),
    h("div.sections", null, fullOrder(s.order).map((k) => ({ A: secMoods, B: secSleep, C: secActs, D: secHelps, E: secLifts }[k])(s)), weeksSection(), doctorButton()),
    LIFELINE())));
  const edge = h("div.edge", { "aria-hidden": "true" }); el.append(edge); edgeSwipe(edge);
}
const redraw = () => { const sc = root().querySelector(".scroll"), y = sc ? sc.scrollTop : 0; render(); root().querySelector(".scroll").scrollTop = y; };

// A: the mood line, Week / Month / Year
function secMoods(s) {
  // Week, Month and Year are always there (alex 2026-11-23; they used to open at a level).
  const seg = h("div.seg", { role: "tablist" }, [["week", "Week"], ["month", "Month"], ["year", "Year"]].map(([v, l]) =>
    h("button", { role: "tab", "aria-selected": String(view === v), onclick: () => { view = v; back = 0; glideAt = null; redraw(); log("days_view", v); } }, l)));
  // Month glides freely over the days (alex 2026-12-02), once there's a mood to show.
  if (view === "month" && Object.values(s.days).some((d) => d.mood != null)) return glideCard(s, seg);
  const ser = moodSeries(s.days, view, back), have = ser.pts.filter((p) => p.m != null);
  // The real dates: "9 – 15 Nov", "November", "2026". Arrows step back to earlier ones and forward again.
  // An arrow with nowhere to go is hidden by CSS (.period .round:disabled). Never set visibility: visible on it here:
  // that beats the page being hidden, so the arrow stayed floating over home after leaving Your days (2026-11-23).
  const max = oldestBack(s.days, view), step = (d) => { back = Math.max(0, Math.min(max, back + d)); redraw(); };
  const arrow = (d, t, on) => h("button.round", { "aria-label": d > 0 ? `Earlier ${view}` : `Later ${view}`, disabled: !on, onclick: () => step(d) }, t);
  const date = h("div.period", null, arrow(1, "‹", back < max), h("span", { "aria-live": "polite" }, ser.label), arrow(-1, "›", back > 0));
  const top = mostlyWord(s.days, view, back), anyEver = Object.values(s.days).some((d) => d.mood != null);
  // A new period with nothing noted yet says so, so it never reads as lost data (alex 2026-11-16).
  const head = top != null ? h("p.headline", null, "Mostly ", coloured(top), ` ${ser.when}.`)
    : view === "week" && !back ? h("p.headline", null, anyEver ? "A new week. Your moods show here from tonight." : "Your moods show here after your first evening.")
    : h("p.headline", null, `Nothing noted ${ser.when}.`);
  // "Last week was mostly okay." Under the headline while this period is empty, under the graph once it fills.
  const prev = back ? null : mostlyWord(s.days, view, 1);
  const prevLine = prev == null ? null : h("p.prev", null, `Last ${view} was mostly `, coloured(prev), ".");
  // The switch lives inside the Your moods box, so it's clear it only changes the mood line (alex 2026-11-16, 2A).
  const out = h("div.card.moods", null, h("h3", null, "Your moods"), seg, h("div.col", { style: { gap: "4px" } }, date, head, have.length ? null : prevLine));
  if (!have.length) return out;
  const W = 334, L = 40, R = 334, n = ser.n, X = (i) => L + (i + 0.5) / n * (R - L), Y = (m) => 150 - m * 22.7;
  const P = ser.pts.map((p, i) => (p.m == null ? null : [X(i), Y(p.m), p.m]));
  const runs = []; let cur = []; P.forEach((p) => { if (p) cur.push(p); else { if (cur.length) runs.push(cur); cur = []; } }); if (cur.length) runs.push(cur);
  const hw = Math.max(3, (R - L) / n / 2);
  // A day on its own (no day either side) is just its dot: a shaded hump under it read as a glitch (alex 2026-11-24).
  const area = runs.filter((r) => r.length > 1).map((r) => (r.length > 1 ? `${smoothPath(r)} L ${r[r.length - 1][0].toFixed(1)} 164 L ${r[0][0].toFixed(1)} 164 Z` : `M ${(r[0][0] - hw).toFixed(1)} 164 Q ${r[0][0].toFixed(1)} ${r[0][1] - 6} ${(r[0][0] + hw).toFixed(1)} 164 Z`)).join(" ");
  let bridge = ""; for (let i = 1; i < P.length - 1; i++) if (!P[i] && P[i - 1] && P[i + 1]) bridge += `M ${P[i - 1][0].toFixed(1)} ${P[i - 1][1]} L ${P[i + 1][0].toFixed(1)} ${P[i + 1][1]} `;
  const dotR = n === 7 ? 5.5 : n >= 28 && n <= 31 ? 3.5 : 0;
  const svg = h("svg", { viewBox: `0 0 ${W} 170`, role: "img", "aria-label": `Mood line, ${ser.when}` },
    h("defs", null,
      h("linearGradient", { id: "ln", x1: "0", y1: "14", x2: "0", y2: "150", gradientUnits: "userSpaceOnUse" }, h("stop", { offset: "0", "stop-color": "#56b56c" }), h("stop", { offset: "0.5", "stop-color": "#bdae8e" }), h("stop", { offset: "1", "stop-color": "#4a4fa8" })),
      h("linearGradient", { id: "fl", x1: "0", y1: "14", x2: "0", y2: "164", gradientUnits: "userSpaceOnUse" }, h("stop", { offset: "0", "stop-color": "#7ab57a", "stop-opacity": "0.32" }), h("stop", { offset: "0.55", "stop-color": "#bdae8e", "stop-opacity": "0.12" }), h("stop", { offset: "1", "stop-color": "#4a4fa8", "stop-opacity": "0" }))),
    h("text", { x: "0", y: "18", fill: "#a9a59d", "font-size": "11" }, "Great"), h("text", { x: "0", y: Y(3) + 4, fill: "#a9a59d", "font-size": "11" }, "Okay"), h("text", { x: "0", y: "152", fill: "#a9a59d", "font-size": "11" }, "Awful"),
    h("line", { x1: L, y1: Y(3), x2: R, y2: Y(3), stroke: "rgba(239,237,233,0.08)", "stroke-dasharray": "3 5" }),
    h("path", { d: area, fill: "url(#fl)" }),
    bridge && h("path", { d: bridge, fill: "none", stroke: "rgba(239,237,233,0.2)", "stroke-width": "2", "stroke-dasharray": "2 6", "stroke-linecap": "round" }),
    h("path", { d: runs.filter((r) => r.length > 1).map(smoothPath).join(" "), fill: "none", stroke: "url(#ln)", "stroke-width": n === 52 ? "2" : "2.5", "stroke-linecap": "round", "stroke-linejoin": "round" }),
    dotR ? P.map((p, i) => p && h("circle", { cx: p[0].toFixed(1), cy: p[1], r: dotR, fill: MOOD_COL[p[2]], stroke: "#1d1e22", "stroke-width": "2", "data-k": ser.pts[i].k, style: intro && ser.pts[i].k === intro && view === "week" && !back ? { opacity: "0" } : null })).filter(Boolean) : null);
  const chart = h("div.chart", null, svg);
  // tap a day on the line to open it
  if (view !== "year") ser.pts.forEach((p, i) => p.k && chart.append(h("button.hit", { "aria-label": `${dayTitle(p.k)}${p.m != null ? ", " + MOODS[p.m] : ""}`, style: { left: `${(X(i) - (R - L) / n / 2) / W * 100}%`, width: `${(R - L) / n / W * 100}%` }, onclick: () => openDay(p.k) })));
  const ticks = h("div", { style: { position: "relative", height: "16px", marginLeft: `${L / W * 100}%` } }, ser.ticks.map((t) =>
    h("span.lab", { style: { position: "absolute", top: "0", left: `${(t.i + 0.5) / n * 100}%`, transform: "translateX(-50%)", fontSize: "11px", color: "#a9a59d", whiteSpace: "nowrap" } }, t.l)));
  out.append(h("div.chart-wide", null, chart, ticks), prevLine || "");   // no last week: nothing (it used to print "null")
  return out;
}

// Month: the chart glides freely over the days, always 31 days across, and stays wherever you let go (alex 2026-12-02,
// mockup https://claude.ai/artifact/TJ8YCsiQ6rYHAbPfXQumkt). Early in a month you still see the end of the last one.
// Tap the date to snap the month in the middle into view; the arrows jump a month. It stops at the first day noted
// (or 31 days back when there are fewer) and at today. Week and Year keep their arrows.
const GLIDE_WIN = 31;
let glideAt = null, glided = false;   // glideAt: the day at the left edge (null = ending today)
function glideCard(s, seg) {
  const today = dayKey(), noted = Object.keys(s.days).filter((k) => s.days[k].mood != null && k <= today).sort();
  const start = addDays(today, -(GLIDE_WIN - 1)), first = noted.length && noted[0] < start ? noted[0] : start;
  const ks = []; for (let k = first; k <= today; k = addDays(k, 1)) ks.push(k);
  const n = ks.length, W = 334, L = 40, PW = (W - L) / GLIDE_WIN, X = (i) => (i + 0.5) * PW, Y = (m) => 150 - m * 22.7, last = n - GLIDE_WIN;
  const mood = (i) => (s.days[ks[i]] || {}).mood;
  const P = ks.map((k, i) => (mood(i) == null ? null : [X(i), Y(mood(i)), mood(i)]));
  const runs = []; let cur = []; P.forEach((p) => { if (p) cur.push(p); else { if (cur.length) runs.push(cur); cur = []; } }); if (cur.length) runs.push(cur);
  const area = runs.filter((r) => r.length > 1).map((r) => `${smoothPath(r)} L ${r[r.length - 1][0].toFixed(1)} 164 L ${r[0][0].toFixed(1)} 164 Z`).join(" ");
  let bridge = ""; for (let i = 1; i < P.length - 1; i++) if (!P[i] && P[i - 1] && P[i + 1]) bridge += `M ${P[i - 1][0].toFixed(1)} ${P[i - 1][1]} L ${P[i + 1][0].toFixed(1)} ${P[i + 1][1]} `;
  const dom = (k) => Number(k.slice(8)), gm = (k) => Number(k.slice(5, 7)) - 1;
  const TW = n * PW;
  const svg = h("svg", { viewBox: `0 0 ${TW.toFixed(1)} 176`, "aria-hidden": "true", style: { width: "100%" } },
    h("defs", null,
      h("linearGradient", { id: "ln", x1: "0", y1: "14", x2: "0", y2: "150", gradientUnits: "userSpaceOnUse" }, h("stop", { offset: "0", "stop-color": "#56b56c" }), h("stop", { offset: "0.5", "stop-color": "#bdae8e" }), h("stop", { offset: "1", "stop-color": "#4a4fa8" })),
      h("linearGradient", { id: "fl", x1: "0", y1: "14", x2: "0", y2: "164", gradientUnits: "userSpaceOnUse" }, h("stop", { offset: "0", "stop-color": "#7ab57a", "stop-opacity": "0.32" }), h("stop", { offset: "0.55", "stop-color": "#bdae8e", "stop-opacity": "0.12" }), h("stop", { offset: "1", "stop-color": "#4a4fa8", "stop-opacity": "0" }))),
    h("line", { x1: 0, y1: Y(3), x2: TW, y2: Y(3), stroke: "rgba(239,237,233,0.08)", "stroke-dasharray": "3 5" }),
    ks.map((k, i) => dom(k) === 1 && i ? h("line", { x1: (i * PW).toFixed(1), y1: 10, x2: (i * PW).toFixed(1), y2: 156, stroke: "rgba(239,237,233,0.12)" }) : null),
    area && h("path", { d: area, fill: "url(#fl)" }),
    bridge && h("path", { d: bridge, fill: "none", stroke: "rgba(239,237,233,0.2)", "stroke-width": "2", "stroke-dasharray": "2 6", "stroke-linecap": "round" }),
    h("path", { d: runs.filter((r) => r.length > 1).map(smoothPath).join(" "), fill: "none", stroke: "url(#ln)", "stroke-width": "2.5", "stroke-linecap": "round", "stroke-linejoin": "round" }),
    P.filter(Boolean).map((p) => h("circle", { cx: p[0].toFixed(1), cy: p[1], r: 3.5, fill: MOOD_COL[p[2]], stroke: "#1d1e22", "stroke-width": "2" })),
    ks.map((k, i) => { const d = dom(k); return d === 1 ? h("text", { x: (i * PW + 4).toFixed(1), y: 171, fill: "#efede9", "font-size": "11" }, MONTH[gm(k)]) : d % 7 === 1 && d < 28 ? h("text", { x: X(i).toFixed(1), y: 171, "text-anchor": "middle", fill: "#a9a59d", "font-size": "11" }, String(d)) : null; }));
  const axis = h("svg", { viewBox: `0 0 ${L} 176`, "aria-hidden": "true", style: { width: `${L / W * 100}%`, flex: "none", overflow: "visible" } },
    h("text", { x: "0", y: "18", fill: "#a9a59d", "font-size": "11" }, "Great"), h("text", { x: "0", y: Y(3) + 4, fill: "#a9a59d", "font-size": "11" }, "Okay"), h("text", { x: "0", y: "152", fill: "#a9a59d", "font-size": "11" }, "Awful"));
  const inner = h("div.glide-in", { style: { width: `${n / GLIDE_WIN * 100}%` } }, svg,
    ks.map((k, i) => h("button.hit", { "aria-label": `${dayTitle(k)}${mood(i) != null ? ", " + MOODS[mood(i)] : ""}`, style: { left: `${i / n * 100}%`, width: `${100 / n}%` }, onclick: () => openDay(k) })));
  const sc = h("div.glide", null, inner);
  const per = () => sc.scrollWidth / n, maxL = () => sc.scrollWidth - sc.clientWidth;
  const clampA = (a) => Math.max(0, Math.min(last, a));
  const starts = ks.map((k, i) => (dom(k) === 1 || i === 0 ? i : -1)).filter((i) => i >= 0);
  const monthAt = (i) => { const ym = ks[i].slice(0, 7); return [ks.findIndex((k) => k.startsWith(ym)), ks.map((k) => k.startsWith(ym)).lastIndexOf(true)]; };
  const nameOf = (i) => { const k = ks[i], y = Number(k.slice(0, 4)); return MONTH_NAME[gm(k)] + (y !== Number(today.slice(0, 4)) ? " " + y : ""); };
  const title = h("button.glide-title", { "aria-live": "polite", "aria-label": "Fit the month on screen", onclick: () => snap() }), head = h("p.headline"), prev = arrowBtn("‹", "Earlier month", () => jump(-1)), next = arrowBtn("›", "Later month", () => jump(1));
  function arrowBtn(t, label, fn) { return h("button.round", { "aria-label": label, onclick: fn }, t); }
  function fitMonth(a) {   // the month the date should name: the one that sits at the left edge, or this month once you're at today
    const [ms] = monthAt(a + 15);
    if (Math.abs(a - ms) < 3) return ms;
    if (a === last) { const [ts] = monthAt(n - 1); if (ts > a) return ts; }
    return -1;
  }
  function update(a) {
    const f = fitMonth(a), b = a + GLIDE_WIN - 1, [ms, me] = f >= 0 ? monthAt(f) : [a, b], ms2 = Math.max(ms, 0), sl = [];
    for (let i = ms2; i <= Math.min(me, n - 1); i++) if (mood(i) != null) sl.push(mood(i));
    const A = keyDate(ks[a]), B = keyDate(ks[Math.min(b, n - 1)]), yr = B.getFullYear() !== new Date().getFullYear() ? ` ${B.getFullYear()}` : "";
    title.textContent = f >= 0 ? nameOf(f) : `${A.getDate()} ${MONTH[A.getMonth()]} – ${B.getDate()} ${MONTH[B.getMonth()]}${yr}`;
    const top = sl.length ? mostPicked(sl) : null, when = f < 0 ? "in what you can see" : me === n - 1 && ks[me].slice(0, 7) === today.slice(0, 7) ? "this month" : `in ${MONTH_NAME[gm(ks[ms])]}`;
    head.replaceChildren(...(top != null ? ["Mostly ", coloured(top), ` ${when}.`] : [`Nothing noted ${f < 0 ? "here" : when}.`]));
    prev.disabled = a <= 0; next.disabled = a >= last;
  }
  const idx = () => clampA(Math.round(sc.scrollLeft / per()));
  const go = (left) => sc.scrollTo({ left: Math.max(0, Math.min(maxL(), left)), behavior: reduceMotion() ? "auto" : "smooth" });
  function snap() {
    const a = idx(), f = fitMonth(a), [ms, me] = monthAt(f >= 0 ? f : a + 15);
    go(me === n - 1 && ks[me].slice(0, 7) === today.slice(0, 7) ? maxL() : (ms - (GLIDE_WIN - Math.min(GLIDE_WIN, me - ms + 1)) / 2) * per());
    log("days_snap", "date");
  }
  function jump(d) {
    const a = idx(), to = d < 0 ? starts.filter((i) => i < a - 2).pop() : starts.find((i) => i > a + 2);
    go(to == null ? (d < 0 ? 0 : maxL()) : to * per()); log("days_snap", d < 0 ? "back" : "forward");
  }
  sc.addEventListener("scroll", () => { const a = idx(); update(a); glideAt = a >= last ? null : ks[a]; if (!glided) { glided = true; log("days_glide"); } }, { passive: true });
  const a0 = glideAt && ks.includes(glideAt) ? clampA(ks.indexOf(glideAt)) : last;
  update(a0);
  requestAnimationFrame(() => { sc.scrollLeft = a0 >= last ? 1e6 : a0 * per(); });
  return h("div.card.moods", null, h("h3", null, "Your moods"), seg,
    h("div.col", { style: { gap: "4px" } }, h("div.period", null, prev, title, next), head),
    h("div.chart-wide", null, h("div.glide-row", null, axis, sc)));
}

// B: mood and sleep (alex 2026-11-22). One column per night: taller = more sleep, colour = how the next day felt.
// By hours lines the last 4 weeks up shortest to longest (the columns slide); By date shows the same nights in order.
// Slide a finger across to read a night; tap the line it shows to open that day. The headline and band come from
// sleepPattern (js/stats.js), the same rule "What seems to help you" uses.
const PX_H = 14.5;   // column height per hour of sleep (12 hours fills the chart; longer real nights are kept, just drawn at the top)
let sleepView = "hours", sleepSel = null, sleepT = 0, sleepSlid = false, sleepSeen = false;
function secSleep(s) {
  const P = sleepPattern(s.days), card = h("div.card.slp", null, h("h3", null, "Mood and sleep"));
  if (!sleepSeen) { sleepSeen = true; log("sleep_seen", P.kind); }
  const DAYS3 = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const hw = (hr) => { const m = Math.round(hr * 60); return `${Math.floor(m / 60)}h${m % 60 ? " " + (m % 60) + "m" : ""}`; };
  const dayLabel = (k) => { const d = keyDate(k); return `${DAYS3[d.getDay()]} ${d.getDate()} ${MONTH[d.getMonth()]}`; };

  const tabs = h("div.seg", { role: "tablist", "aria-label": "Order the nights" }, [["hours", "By hours"], ["date", "By date"]].map(([v, l]) =>
    h("button", { role: "tab", id: "slp-" + v, "aria-controls": "slp-chart", "aria-selected": String(sleepView === v), onclick: () => {
      if (sleepView === v) return; sleepView = v; firstDone(); log("sleep_view", v); if (sleepSel) later();
      tabs.querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", String(b.id === "slp-" + v))); update();
    } }, l)));
  const so = (t) => (P.early ? "So far, " + t.charAt(0).toLowerCase() + t.slice(1) : t);
  const lead = P.kind === "empty" ? h("p.lead", null, "This fills in after your first few ", h("b", null, "mornings and evenings"), ".")
    : P.kind === "steady" ? h("p.lead", null, "Your sleep has been ", h("b", null, "steady"), ", so there’s little to compare.")
    : P.kind === "none" ? h("p.lead", null, so("No clear link between "), h("b", null, "sleep and mood"), " yet.")
    : h("p.lead", null, so("Your best days came after "), h("b", null, sleepHours(P)), ".");
  const more = P.kind === "none" || P.kind === "steady" ? h("p.more", null, "Your mood may hang more on other things. ",
    h("button", { onclick: () => { const t = root().querySelector(".helps-card"); t && t.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "start" }); log("sleep_to_helps"); } }, "See what seems to help ›")) : null;
  const read = h("div.read", { "aria-live": "polite" });
  const chart = h("div.slp-chart", { id: "slp-chart", role: "tabpanel" });
  const band = h("div.slp-band"), bandL = h("span.slp-band-l"), seven = h("div.slp-7", { style: { top: `${190 - 7 * PX_H}px` } }), sevenL = h("span.slp-7l", { style: { top: `${174 - 7 * PX_H}px` } }, "7h");
  chart.append(band, bandL, seven, sevenL);
  const cols = P.nights.map((n, idx) => {
    const now = n.m == null;
    const b = h("button.slp-col" + (now ? ".now" : ""), { "aria-label": now ? `Last night, ${hw(n.h)}, today not noted yet` : `${dayTitle(n.k)}, slept ${hw(n.h)}, then a ${moodWord(n.m)} day`,
      onclick: () => { if (!now) pick(sleepSel === n.k ? null : n.k); } }, h("i", { style: { height: `${Math.round(Math.min(n.h, 12) * PX_H)}px`, ...(now ? {} : { background: MOOD_COL[n.m] }) } }));
    b.style.transitionDelay = "0s"; chart.append(b); return { n, b, idx };
  });
  const touch = h("div.slp-touch", { "aria-hidden": "true" }); chart.append(touch);
  const ticks = h("div"); chart.append(ticks);
  // No key under the chart (alex 2026-11-24, rule 29): the first-time hint explains the colours, and sliding names each night.
  const noteEl = h("p.slp-note", null, h("svg", { width: "16", height: "16", viewBox: "0 0 24 24", fill: "none", stroke: "#a9a59d", "stroke-width": "2", "stroke-linecap": "round", "aria-hidden": "true" }, h("circle", { cx: "12", cy: "12", r: "9" }), h("path", { d: "M12 11v5M12 8h.01" })),
    P.left ? h("span", null, h("b", null, P.left === 1 ? "1 more day" : `${P.left} more days`), " and patterns get more reliable.") : h("span", null, `Based on ${P.total} days. Patterns get steadier over time.`));
  card.append(tabs, lead, more || "", read, chart, noteEl);

  // The first time only: what the columns mean, in the hint line. Gone after the first slide or tab switch.
  function firstDone() { if (!s.notes.sleepHint) { s.notes.sleepHint = true; store.save(); } }
  function pick(k) { clearTimeout(sleepT); sleepSel = k; if (k != null) later(); update(); }
  function later() { clearTimeout(sleepT); sleepT = setTimeout(() => { sleepSel = null; if (card.isConnected) update(); }, 4000); }   // the pattern comes back on its own
  const noted = P.noted, rank = new Map(noted.map((n, r) => [n.k, r]));
  const geo = () => {
    const W = chart.clientWidth || 358, dS = Math.min(16, W / Math.max(1, P.nights.length)), sS = Math.min(16, W / Math.max(1, noted.length));
    return { W, dS, sS, dx: (i) => i * dS + dS / 2, sx: (r) => r * sS + sS / 2 };
  };
  function update() {
    const g = geo(), byH = sleepView === "hours", showBand = byH && ["up", "range", "down"].includes(P.kind);
    cols.forEach(({ n, b, idx }) => {
      const now = n.m == null, r = rank.get(n.k), slot = byH ? g.sS : g.dS, cx = byH ? (now ? g.W - g.sS / 2 : g.sx(r)) : g.dx(idx);
      b.style.left = `${Math.round(cx - slot / 2)}px`; b.style.width = `${Math.max(12, Math.round(slot))}px`;
      b.style.opacity = now && byH ? "0" : "1"; b.style.transitionDelay = `${((byH ? r : idx) || 0) * 0.015}s`;
      b.classList.toggle("on", sleepSel === n.k); b.tabIndex = now && byH ? -1 : 0;
    });
    chart.classList.toggle("picking", sleepSel != null);
    chart.setAttribute("aria-labelledby", "slp-" + sleepView);
    const inB = noted.map((n, r) => ({ n, r })).filter((x) => inSleepBand(P, x.n.h));
    band.style.opacity = bandL.style.opacity = showBand && inB.length ? "1" : "0";
    if (inB.length) {
      const L = Math.round(inB[0].r * g.sS), Wd = Math.max(28, Math.round(inB.length * g.sS));
      Object.assign(band.style, { left: L + "px", width: Wd + "px" }); Object.assign(bandL.style, { left: L + "px", width: Wd + "px" });
      bandL.textContent = P.kind === "up" ? `${P.lo}h+` : P.kind === "down" ? `Under ${P.hi}h` : `${P.lo}–${P.hi}h`;
    }
    sevenL.style.opacity = byH ? "0" : "1";
    // Labels under the chart: hours when sorted, dates (every 7th night from the newest) when not. Never overlapping.
    let T;
    if (byH) T = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((hr) => ({ hr, r: noted.findIndex((n) => n.h >= hr) })).filter((t) => t.r >= 0 && noted[t.r].h < t.hr + 1)
      .map((t) => ({ l: g.sx(t.r), text: t.hr + "h", inb: showBand && t.hr >= P.lo && t.hr <= Math.min(P.hi, 12) }));
    else T = P.nights.map((n, i) => ({ n, i })).filter((x) => (P.nights.length - 1 - x.i) % 7 === 0).map((x) => ({ l: g.dx(x.i), text: `${keyDate(x.n.k).getDate()} ${MONTH[keyDate(x.n.k).getMonth()]}` }));
    T = T.filter((t, i) => !T.slice(0, i).some((u) => Math.abs(u.l - t.l) < 32));
    ticks.replaceChildren(...T.map((t) => h("span.slp-tick" + (t.inb ? ".in" : ""), { style: { left: Math.round(t.l) + "px" } }, t.text)));
    const n = sleepSel && P.nights.find((x) => x.k === sleepSel);
    read.classList.toggle("first", !n && !s.notes.sleepHint && P.kind !== "empty");
    if (n) read.replaceChildren(h("button", { "aria-label": `Open ${dayTitle(n.k)}`, onclick: () => { log("sleep_day_open"); openDay(n.k); } },
      h("span.dot", { style: { background: MOOD_COL[n.m] } }), h("span", null, h("b", { style: { fontWeight: "600" } }, dayLabel(n.k)), ` · ${hw(n.h)} · `, h("b", { style: { color: MOOD_COL[n.m], fontWeight: "600" } }, MOODS[n.m])), h("span.chev", { "aria-hidden": "true" }, "›")));
    else if (P.kind === "empty") read.replaceChildren();
    else if (!s.notes.sleepHint) read.replaceChildren(h("span", null, "Each column is a night. Taller is more sleep.", h("br"), "Slide across to see each one."));
    else read.replaceChildren(h("span", null, "Last 4 weeks · slide across to see each night"));
  }
  // Slide a finger across: the line follows the night under it. Up and down still scroll the page.
  const at = (e) => {
    const g = geo(), r = touch.getBoundingClientRect(), x = (e.clientX - r.left) * g.W / (r.width || g.W);
    if (sleepView === "hours") return noted.length ? noted[Math.max(0, Math.min(noted.length - 1, Math.floor(x / g.sS)))].k : null;
    const n = P.nights[Math.max(0, Math.min(P.nights.length - 1, Math.floor(x / g.dS)))];
    return n && n.m != null ? n.k : sleepSel;
  };
  let drag = null;
  touch.addEventListener("pointerdown", (e) => { clearTimeout(sleepT); drag = { x: e.clientX, moved: false, start: sleepSel }; try { touch.setPointerCapture(e.pointerId); } catch { /* ok */ } firstDone(); const k = at(e); if (k !== sleepSel) { sleepSel = k; update(); } });
  touch.addEventListener("pointermove", (e) => { if (!drag) return; if (Math.abs(e.clientX - drag.x) > 4 && !drag.moved) { drag.moved = true; if (!sleepSlid) { sleepSlid = true; log("sleep_slide"); } } const k = at(e); if (k !== sleepSel) { sleepSel = k; update(); } });
  const end = (e) => { const d = drag; drag = null; if (!d) return; if (!d.moved && d.start === sleepSel && e.type === "pointerup") { sleepSel = null; update(); return; } later(); };
  touch.addEventListener("pointerup", end); touch.addEventListener("pointercancel", end);
  requestAnimationFrame(update); update();
  return card;
}

// Activities (alex 2026-11-22). Colours mean the kind of feeling: lifted you, got it done, took a lot.
const KIND_COL = { lift: "#7ab57a", done: "#e3c486", hard: "#8a89c4" };
const NOTE_LINE = { worth: "Hard to do, but those days still went well.", moment: "Helped in the moment, even on lower days." };
const shortDay = (k) => { const d = keyDate(k); return `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()]} ${d.getDate()} ${MONTH[d.getMonth()]}`; };
const kindWord = (a) => a.felt.find((w) => FELT_KIND[w] === a.kind) || a.felt[0];
const chev = () => h("svg", { width: "8", height: "14", viewBox: "0 0 8 14", fill: "none", stroke: "#8d8981", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" }, h("path", { d: "M1 1l6 6-6 6" }));
let actsSeen = false, liftsSeen = false, liftsView = "any";

// C: Mood and activities. Each pillar: how doing it felt (its main kind, how often, the words picked) next to how
// those days went. A gold line where the two tell different stories. Tap a pillar for every card, oldest first.
function secActs(s) {
  const { rows, lead } = moodActivities(s.days);
  if (!actsSeen) { actsSeen = true; log("acts_seen", lead.kind); }
  const card = h("div.card.acts", null, h("h3", null, "Mood and activities"));
  const P = (name) => h("b", { style: { color: PILLAR_COL[name] || "#a9b9d6" } }, name);
  card.append(lead.kind === "worth" ? h("p.lead", null, P(lead.pillar), " often felt hard to do, but those days still went well.")
    : lead.kind === "moment" ? h("p.lead", null, P(lead.pillar), " helped in the moment, even on lower days.")
    : lead.kind === "both" ? h("p.lead", null, P(lead.pillar), " lifted you most, and those days went well too.")
    : lead.kind === "lift" ? h("p.lead", null, P(lead.pillar), " lifted you most.")
    : h("p.lead", null, rows.length ? "This fills in as you do more cards." : "Once you've done a few cards, this shows how each part of your life felt to do, and how those days went."));
  if (!rows.length) return card;
  const list = h("div.acts-list", null, h("div.acts-head", { "aria-hidden": "true" }, h("span", null, "How it felt to do"), h("span", null, "How the day went"), h("span")));
  rows.forEach((r) => {
    const col = KIND_COL[r.kind], fill = Math.round(r.count / r.total * 100);
    list.append(h("button.acts-row", { "aria-label": `${r.pillar}${r.learning ? ", still learning" : ""}: ${KIND_WORD[r.kind].toLowerCase()} ${r.count} of ${r.total} times${r.words.length ? ", mostly " + r.words.join(" and ") : ""}. The day went mostly ${r.usual != null ? moodWord(r.usual) : "not noted"}.${r.note ? " " + NOTE_LINE[r.note] : ""} See your ${r.pillar} cards`,
      onclick: () => { log("acts_open"); cardsSheet(r); } },
      h("span.acts-name", null, h("span.sq", { style: { background: PILLAR_COL[r.pillar] || "#a9a59d" } }), r.pillar, r.learning ? h("span.acts-learn", null, "· still learning") : null),
      h("span.acts-grid", null,
        h("span.acts-felt", null,
          h("span.acts-top", null, h("b", { style: { color: col } }, KIND_WORD[r.kind]), h("span.acts-n", null, `${r.count} of ${r.total}`)),
          h("span.acts-bar", null, h("i", { style: { width: fill + "%", background: col } })),
          r.words.length ? h("span.acts-words", null, r.words.join(", ")) : null),
        h("b.acts-day", { style: { color: r.usual != null ? MOOD_COL[r.usual] : "#8d8981" } }, r.usual != null ? MOODS[r.usual] : "–"),
        chev()),
      r.note ? h("span.acts-note", null, NOTE_LINE[r.note]) : null));
  });
  card.append(list);
  return card;
}
// Every card for one pillar, oldest first: the date, the card, and how it felt.
function cardsSheet(r) {
  openSheet((panel) => {
    panel.append(h("h2", { style: { display: "flex", alignItems: "center", gap: "10px" } }, h("span.sq", { style: { width: "14px", height: "14px", background: PILLAR_COL[r.pillar] || "#a9a59d" } }), `Your ${r.pillar} cards`),
      h("div.acts-cards", null, r.list.map((a) => h("div.acts-card", null,
        h("span.col", { style: { gap: "2px", minWidth: "0" } }, h("span.acts-date", null, shortDay(a.k)), h("span", null, a.text)),
        h("b", { style: { color: KIND_COL[a.kind] } }, kindWord(a))))));
  }, { label: `Your ${r.pillar} cards` });
}

// E: What lifts you (alex 2026-11-23). Cards worth doing again, as real-looking cards you swipe through (the next one
// peeks in). Harder days (Low or below) shows from 3 cards done on harder days, "So far" until 5.
function secLifts(s) {
  const L = lifts(s.days), hasHard = L.harder.length > 0;
  if (!hasHard) liftsView = "any";
  if (!liftsSeen) { liftsSeen = true; log("lifts_seen", { any: L.any.length, harder: L.harder.length }); }
  const card = h("div.card.lifts", null, h("h3", null, "What lifts you"));
  if (!L.any.length && !hasHard) { card.append(h("p.lead", null, "Cards that lift you will show here, so you can do them again.")); return card; }
  const body = h("div.col", { style: { gap: "16px" } });
  const draw = () => {
    const hard = liftsView === "harder", list = hard ? L.harder : L.any;
    const lift = (t) => h("b", { style: { color: KIND_COL.lift } }, t);
    body.replaceChildren(
      hard ? h("p.lead", null, L.harderEarly ? [lift("So far,"), " on harder days these still helped."] : [lift("Even on harder days,"), " these still helped."])
        : h("p.lead", null, list.length ? [lift("Worth doing again:"), " these lifted you lately."] : "Nothing has lifted you yet in the last 4 weeks."),
      list.length ? h("div.lifts-row", { role: "list" }, list.map((g) => { const kind = FELT_KIND[g.word] === "done" ? "done" : "lift";
        const when = hard ? (g.of > 1 ? `${g.n} of ${g.of} harder days` : whenWords(g.last)) : g.n > 1 ? `Lifted you ${g.n} times` : whenWords(g.last);
        return h("div.lifts-card", { role: "listitem", "aria-label": `${g.text}. ${g.pillar}. ${g.word}. ${when}.` },
          h("span.lifts-p", null, h("i", { style: { background: PILLAR_COL[g.pillar] || "#a9a59d" } }), g.pillar),
          h("span.lifts-t", null, g.text),
          h("span.lifts-chip", { style: { color: KIND_COL[kind], background: kind === "done" ? "rgb(227 196 134 / .14)" : "rgb(122 181 122 / .14)" } }, g.word),
          h("span.lifts-n", null, when)); })) : null,
      h("p.note", { style: { textAlign: "left" } }, hard ? "Doing a little often comes before feeling better." : "From your cards over the last 4 weeks."));
  };
  if (hasHard) card.append(h("div.seg", { role: "tablist", "aria-label": "Which days" }, [["any", "Any day"], ["harder", "Harder days"]].map(([v, l]) =>
    h("button", { role: "tab", "aria-selected": String(liftsView === v), onclick: (e) => { liftsView = v; log("lifts_view", v); e.currentTarget.parentNode.querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", String(b === e.currentTarget))); draw(); } }, l))));
  draw(); card.append(body);
  return card;
}

// D: what seems to help you. Always at least three lines; research fills the gaps early on.
function secHelps(s) {
  const pills = [...new Set(Object.values(s.days).flatMap((d) => d.pil || []))];
  const items = helps(s.days, s.hidden, pills);
  if (!helpsSeen) { helpsSeen = true; log("helps_seen", items.map((it) => String(it.id).slice(0, 40))); }
  const card = h("div.card.helps-card", { style: { gap: "4px" } }, h("h3", { style: { paddingBottom: "4px" } }, "What seems to help you"));
  items.forEach((it) => {
    const hide = h("button", { style: { alignSelf: "flex-start", minHeight: "44px", color: "#8d8981", fontSize: "13px" }, onclick: () => { s.hidden[it.id] = true; s.notes.hid = true; store.save(); redraw(); log("help_hide", String(it.id).slice(0, 60)); } }, "That's not it");
    if (it.research) {
      card.append(h("div.help", { "data-id": it.id }, h("span.tag-gold", null, "From research · your own pattern shows here in a few days"), h("p.lead", null, ...it.text()), hide));
      return;
    }
    // Most lines count good days; "rested" counts rested mornings (Well or Very well) and names its hours in sun.
    const rested = it.measure === "rested", t = it.text("");
    const lead = rested ? h("p.lead", null, t[0], h("b", { style: { color: "#ffa51f", fontWeight: "600" } }, t[1]), t[2]) : h("p.lead", null, t[0], coloured(it.top), t[2]);   // t[1] is the slot for the coloured word
    card.append(h("div.help", { "data-id": it.id }, lead,
      h("div", { style: { display: "flex", justifyContent: "flex-end" } }, h("span", { style: { textAlign: "right", fontSize: "11px", color: "#8d8981" } }, rested ? "Rested mornings" : "Good days")),
      it.rows.map(([l, ms]) => { const g = rested ? ms.filter((r) => r >= 3).length : goodCount(ms), p = Math.round(g / ms.length * 100);
        return h("div.prow", null, h("span.l", null, l), h("span.bar", { style: { background: `linear-gradient(90deg, #7ab57a ${p}%, rgba(239,237,233,0.10) ${p}%)` } }), h("span.c", null, `${g} of ${ms.length}`)); }),
      hide));
  });
  if (s.notes.hid) card.append(h("span.sub", { style: { fontSize: "13px", paddingTop: "8px" } }, "Got it. We won't suggest that again."));
  return card;
}

// ---------- Arrange your view: drag rows, applies on Done, tap outside cancels ----------
function arrange() {
  const s = store.get(); let draft = fullOrder(s.order);
  openSheet((panel, close) => {
    const list = h("div.col", { style: { gap: "8px" } });
    const RH = 60;
    const draw = () => {
      list.replaceChildren(...draft.map((k) => {
        const row = h("div.arrange-row", { "data-k": k }, h("span", null, NAME[k]), h("span.grip", { "aria-hidden": "true" }, "≡"));
        // Move a row by its ≡ handle; pulling anywhere else on the card closes it.
        const grip = row.querySelector(".grip");
        let y0 = null, dy = 0;
        grip.addEventListener("pointerdown", (e) => { y0 = e.clientY; dy = 0; row.classList.add("drag"); try { grip.setPointerCapture(e.pointerId); } catch { /* ok */ } });
        grip.addEventListener("pointermove", (e) => {
          if (y0 == null) return; dy = e.clientY - y0;
          const i = draft.indexOf(k);
          if (dy > RH / 2 && i < draft.length - 1) { [draft[i], draft[i + 1]] = [draft[i + 1], draft[i]]; y0 += RH; dy -= RH; reorder(); }
          else if (dy < -RH / 2 && i > 0) { [draft[i], draft[i - 1]] = [draft[i - 1], draft[i]]; y0 -= RH; dy += RH; reorder(); }
          row.style.transform = `translateY(${dy}px) scale(1.02)`;
        });
        const end = () => { y0 = null; row.classList.remove("drag"); row.style.transform = ""; };
        grip.addEventListener("pointerup", end); grip.addEventListener("pointercancel", end);
        return row;
      }));
    };
    const reorder = () => draft.forEach((k) => list.append(list.querySelector(`[data-k="${k}"]`)));
    draw();
    panel.append(h("div.col", { style: { gap: "4px" } }, h("h2", null, "Arrange your view"), h("span.sub", null, "Drag ≡ to put what matters most to you at the top.")), list,
      h("button.btn-main", { onclick: () => { s.order = draft.slice(); store.save(); close("done"); redraw(); log("arrange", draft.join("")); } }, "Done"));
  }, { label: "Arrange your view" });
}

// ---------- Tap a day ----------
// The day's photo, small, under "Today's card". Tapping it opens the photo.
// A set-a-date card (js/later.js): when it is, and "Set the date" for one done in the last 2 weeks with no date yet.
function planLine(k, c, redraw) {
  if (!later.isDate(c.id) || !c.done) return null;
  const set = later.canSetDate(k);
  const line = c.when ? `On ${later.shortDate(c.when)}` : "No date set yet";
  const btn = set || (c.when && c.when >= dayKey()) ? h("button.btn-soft", { onclick: () => whenSheet(k, redraw, "days", c.when || null) }, c.when ? "Change the date" : "Set the date") : null;
  // Inviting friends after the date is set (alex 2026-11-27), beside "Change the date".
  const inv = c.when && c.when >= dayKey() && canShare() ? h("button.btn-soft", { onclick: () => inviteSheet(k, redraw, "days") }, "Invite friends") : null;
  return h("div.col", { style: { gap: "8px" } }, h("span", { style: { fontSize: "15px", color: "#cfcac1" } }, line),
    btn || inv ? h("div", { style: { display: "flex", gap: "8px", flexWrap: "wrap" } }, btn, inv) : null);
}
const dayPhoto = (k) => h("button.day-photo", { "aria-label": "Open the photo", onclick: () => openViewer(k) }, img(k, "thumb"));
const REST_LINE = ["Didn't feel rested", "Felt a little rested", "Felt okay", "Felt well rested", "Felt very well rested"];
export function openDay(k) {
  log("day_tap");
  openSheet((panel) => {
    const body = h("div.col", { style: { gap: "16px" } });
    const draw = () => {
      const d = store.get().days[k] || {};
      const nav = h("div", { style: { display: "flex", gap: "8px" } },
        h("button.btn-soft", { style: { flex: "1" }, onclick: () => { k = addDays(k, -1); draw(); } }, "‹ Day before"),
        h("button.btn-soft", { style: { flex: "1" }, disabled: k >= dayKey(), "aria-disabled": String(k >= dayKey()), onclick: () => { if (k < dayKey()) { k = addDays(k, 1); draw(); } } }, "Next day ›"));
      const parts = [h("div.col", { style: { gap: "4px" } }, h("h2", null, dayTitle(k)), d.mood != null ? h("span", { style: { fontSize: "17px", fontWeight: "600", color: MOOD_COL[d.mood] } }, MOODS[d.mood]) : null)];
      if (d.mood == null && !d.sleep && !(d.crumbs && d.crumbs.length)) parts.push(h("p", { style: { color: "#cfcac1" } }, "You didn't note this day. That's okay."));
      if (d.feel && d.feel.length) parts.push(h("div.col", { style: { gap: "8px" } }, h("span.note", { style: { textAlign: "left" } }, "You felt"), h("div.pills", null, d.feel.map((f) => h("span.chip", null, f)))));
      // Crumbs: kept to look back on, never counted (alex 2026-11-23). Tap one to change or remove it.
      const cr = crumbs.ofDay(k);
      if (cr.length) parts.push(h("div.col", { style: { gap: "4px" } }, h("span.note", { style: { textAlign: "left" } }, cr.length > 1 ? "Your crumbs" : "Your crumb"),
        cr.map((c) => crumbs.row(c, () => crumbs.open({ k, t: c.t, onSaved: draw })))));
      if (d.rest) parts.push(h("div.col", { style: { gap: "8px" } }, h("span.note", { style: { textAlign: "left" } }, "You did"), h("span.chip", { style: { alignSelf: "flex-start" } }, "No card today, on purpose")));
      else if (d.card && d.card.id && cardOf(d.card.id)) { const c = cardOf(d.card.id); parts.push(h("div.col", { style: { gap: "8px" } }, h("span.note", { style: { textAlign: "left" } }, k === dayKey() ? "Today's card" : "That day's card"),
        d.ph ? dayPhoto(k) : null,
        h("span", null, c.text), d.card.how != null ? h("span", { style: { fontSize: "15px", color: "#cfcac1" } }, d.card.felt && d.card.felt.length ? d.card.felt.join(", ") : HOW[d.card.how]) : null,
        planLine(k, d.card, draw),
        d.pil && d.pil.length ? h("div.pills", null, d.pil.map((p) => h("span.chip", null, h("span.sq", { style: { background: PILLAR_COL[p] || "#a9a59d" } }), p))) : null)); }
      else if (d.pil && d.pil.length) parts.push(h("div.col", { style: { gap: "8px" } }, h("span.note", { style: { textAlign: "left" } }, "You gave time to"), h("div.pills", null, d.pil.map((p) => h("span.chip", null, h("span.sq", { style: { background: PILLAR_COL[p] || "#a9a59d" } }), p)))));
      const made = (d.made || []).map((id) => ownCard(id)).filter(Boolean);   // cards made that evening (alex 2026-11-17)
      if (made.length) parts.push(h("div.col", { style: { gap: "8px" } }, h("span.note", { style: { textAlign: "left" } }, made.length > 1 ? "Cards you made" : "A card you made"),
        ...made.map((o) => h("div.col", { style: { gap: "4px" } }, h("span", null, o.text),
          o.felt && o.felt.length ? h("span", { style: { fontSize: "15px", color: "#cfcac1" } }, o.felt.join(", ")) : null,
          h("span.chip", { style: { alignSelf: "flex-start" } }, h("span.sq", { style: { background: PILLAR_COL[o.pillar] || "#a9a59d" } }), o.pillar)))));
      // A second photo on this day: the planned date's, or a week card's tick (js/later.js, alex 2026-11-27).
      Object.keys(d.xph || {}).forEach((f) => { const fc = (store.get().days[f] || {}).card, kd = fc && later.kindOf(fc.id);
        parts.push(h("div.col", { style: { gap: "8px" } }, h("span.note", { style: { textAlign: "left" } }, kd ? kd.l : "Another photo"), dayPhoto(`${k}~${f}`))); });
      if (d.sleep) parts.push(h("div.col", { style: { gap: "4px" } }, h("span.note", { style: { textAlign: "left" } }, "The night before"),
        h("span", null, `Slept ${hoursWords(sleepMins(d.sleep))}, ${clock12(d.sleep.bed)} to ${clock12(d.sleep.wake)}`),
        h("span", { style: { fontSize: "15px", color: "#cfcac1" } }, REST_LINE[d.sleep.rested]),
        d.sleep.tags && d.sleep.tags.length ? h("span", { style: { fontSize: "15px", color: "#cfcac1" } }, d.sleep.tags.join(" · ")) : null));
      body.replaceChildren(...parts, nav);
    };
    draw();
    panel.append(body);
  }, { label: "A day" });
}
