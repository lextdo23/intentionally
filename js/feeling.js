// The feeling first (alex 2026-12-02, thread "Brainstorm ways to strengthen the core loop", mockups
// https://claude.ai/artifact/2eWf2bjrrjTH54UvUh9yeg). Daydeck already asks how a card felt; this gives the feeling
// back, never a number, at the moments it can change something: tonight (A1 before and after, A3 it's happened
// before), the morning hand (a green dot on a card that lifted them last time), the echo as they pick a feeling, and
// the kept card (last time's memory, or "How are you right now?"). Everything here is worked out on the phone from
// days already kept; nothing new leaves it.
import * as store from "./store.js";
import { dayKey, MOODS, CHART_COL } from "./util.js";
import { FELT_KIND } from "./stats.js";

export const KIND_COL = { lift: "#7ab57a", done: "#e3c486", hard: "#8a89c4" };   // same meaning as Your days
export const FACE_WORDS = ["hard", "low", "okay", "good", "great"];                // the crumb faces, in a sentence
export const FACE_COL = [CHART_COL[1], CHART_COL[2], CHART_COL[3], CHART_COL[4], CHART_COL[5]];
// How rested, as a morning word ("This morning: tired").
const RESTED_WORDS = ["tired", "a bit tired", "okay", "rested", "well rested"];
const RESTED_COL = [CHART_COL[1], CHART_COL[2], CHART_COL[3], CHART_COL[4], CHART_COL[5]];
// A felt word, in a sentence ("After your card: calmer").
const AFTER = { "Enjoyed it": "enjoyed it", Calmer: "calmer", "Closer to someone": "closer", "More energy": "more energy", "Felt like me": "like yourself",
  "Proud of myself": "proud", "Glad it's done": "glad it's done", Hard: "it took a lot", "Drained me": "drained", "Not for me": "not for you" };
// "You enjoyed this one last time." and friends, for the morning hand.
const LAST = { "Enjoyed it": "You enjoyed this one last time.", Calmer: "This one left you calmer last time.", "Closer to someone": "This one brought you closer last time.",
  "More energy": "This one gave you energy last time.", "Felt like me": "This one felt like you last time." };
// The kept card's memory: "Last time you did this, you enjoyed it".
const MEM = { "Enjoyed it": "you enjoyed it", Calmer: "it left you calmer", "Closer to someone": "it brought you closer", "More energy": "it gave you energy", "Felt like me": "it felt like you" };
// The headline of A3 ("Calmer again.") and the word under each small card.
const SHORT = { "Enjoyed it": "Enjoyed it", Calmer: "Calmer", "Closer to someone": "Closer", "More energy": "More energy", "Felt like me": "Felt like me",
  "Proud of myself": "Proud", "Glad it's done": "Glad it's done", Hard: "Hard", "Drained me": "Drained", "Not for me": "Not for me" };

export const kindOf = (w) => FELT_KIND[w] || null;
export const isLift = (w) => kindOf(w) === "lift";
const firstOf = (felt, kind) => (felt || []).find((w) => kindOf(w) === kind) || null;
// The word that says most about how it felt: a lift first, then got it done, then took a lot.
export const mainWord = (felt) => firstOf(felt, "lift") || firstOf(felt, "done") || firstOf(felt, "hard") || null;
const doneDay = (d) => d && !d.rest && d.card && d.card.id && d.card.done && d.card.felt && d.card.felt.length;

// Every earlier time this card was done and answered, newest first (never today).
export function times(id, k = dayKey()) {
  const days = store.get().days || {};
  return Object.keys(days).filter((x) => x < k && doneDay(days[x]) && String(days[x].card.id) === String(id)).sort().reverse()
    .map((x) => ({ k: x, felt: days[x].card.felt.slice(), word: mainWord(days[x].card.felt) }));
}
// The last time, only when it lifted them (so "last time" is always true): { k, word }.
export function lastLift(id, k = dayKey()) {
  const t = times(id, k)[0];
  return t && isLift(t.word) ? { k: t.k, word: t.word } : null;
}
// "…you'll see it left you calmer." (the tonight bubble, day one)
export const memOf = (w) => MEM[w] || null;
export const lastLine = (l) => (l ? LAST[l.word] || "This one lifted you last time." : "");
export const memWords = (l) => (l ? MEM[l.word] || "it lifted you" : "");
export const short = (w) => SHORT[w] || w;

// The echo (C1): a lifting word picked for a card that brought the same feeling before.
// "Calmer, like last time." / "…like the last two times." / "…like the last few times."
export function echo(id, felt, k = dayKey()) {
  const w = (felt || []).find(isLift); if (!w) return "";
  const n = times(id, k).filter((t) => t.felt.includes(w)).length;
  if (!n) return "";
  return `${short(w)}, like ${n === 1 ? "last time" : n === 2 ? "the last two times" : "the last few times"}.`;
}
// Could this card ever echo? Then the question keeps a line's room for it, so nothing moves when it fills in.
export const canEcho = (id, k = dayKey()) => times(id, k).some((t) => t.felt.some(isLift));

// ---------- Tonight ----------
// Which screen tonight, or null (no done card, nothing to give back). A3 when today lifted them and this card lifted
// them twice or more before; otherwise A1. When both fit they take turns, so the same one never shows two nights
// running. A card that took a lot gets A1 only, with gentle words.
export function tonight(k = dayKey()) {
  const s = store.get(), d = (s.days || {})[k];
  if (!doneDay(d)) return null;
  const word = mainWord(d.card.felt), kind = kindOf(word);
  const lifts = times(d.card.id, k).filter((t) => isLift(t.word));
  const a3 = kind === "lift" && lifts.length >= 2;
  const prev = s.tonight || {};
  let v = "a1";
  if (a3) v = prev.k === k ? prev.v : prev.v === "a3" && prev.k && isYesterday(prev.k, k) ? "a1" : "a3";
  return { v, k, id: d.card.id, word, kind, rows: v === "a1" ? rows(d, word, kind) : null, past: v === "a3" ? lifts.slice(0, 2).reverse() : null,
    gentle: kind === "hard", same: v === "a3" && lifts.slice(0, 2).every((t) => t.felt.includes(word)) };
}
function isYesterday(a, b) { const da = new Date(a + "T12:00:00"), db = new Date(b + "T12:00:00"); return Math.round((db - da) / 864e5) === 1; }
// A1's three rows: this morning (the face, else how rested, else left out), after the card, tonight.
function rows(d, word, kind) {
  const out = [];
  if (d.card.now != null && FACE_WORDS[d.card.now]) out.push({ label: "This morning", word: FACE_WORDS[d.card.now], col: FACE_COL[d.card.now] });
  else if (d.sleep && d.sleep.rested != null && RESTED_WORDS[d.sleep.rested]) out.push({ label: "This morning", word: RESTED_WORDS[d.sleep.rested], col: RESTED_COL[d.sleep.rested] });
  out.push({ label: "After your card", word: AFTER[word] || word.toLowerCase(), col: KIND_COL[kind] || "#efede9" });
  if (d.mood != null) out.push({ label: "Tonight", word: MOODS[d.mood].toLowerCase(), col: CHART_COL[d.mood] });
  return out;
}
export function seen(t) {
  const s = store.get(), prev = s.tonight || {};
  s.tonight = { k: t.k, v: t.v, low: t.v === "n2" || t.v === "n3" ? t.v : prev.low };
  if (t.v === "n7") store.day(t.k).hAsk = 1;
  store.save();
}

// ---------- Days the card wasn't done (alex 2026-12-02, Round 3; mockups on the same board) ----------
// The check-ins still give something back. A low evening: "You've had days like this before" (N2, with their own
// good-day words under it, N7) or "On a day like this, this still helped" (N3), taking turns. A good evening: "Anything
// that helped?" (N7, twice a week at most). Mornings: one line under "How rested" (M1), and after a rough night or a
// low evening, a card that helped on a harder day in the hand (M3). Only true things, never the card they didn't do.
export const HELPED = ["Got outside", "Moved my body", "Saw or spoke to someone", "Had time for me"];
const isLow = (m) => m != null && m <= 2, okayUp = (m) => m != null && m >= 3, goodUp = (m) => m != null && m >= 4;
const before = (k) => { const days = store.get().days || {}; return Object.keys(days).filter((x) => x < k).sort().reverse().map((x) => [x, days[x]]); };
const plus1 = (k) => { const d = new Date(k + "T12:00:00"); d.setDate(d.getDate() + 1); return dayKey(d); };
const feelWords = (d) => (d && d.feel ? d.feel.filter((w) => w !== "Not sure") : []);

// N2: an earlier low day whose next day was okay or better, one sharing a feeling with today first.
export function likeBefore(k = dayKey()) {
  const days = store.get().days || {}, d = days[k];
  if (!d || !isLow(d.mood)) return null;
  const mine = feelWords(d), found = [];
  for (const [x, dx] of before(k)) {
    const nk = plus1(x), dn = days[nk];
    if (!isLow(dx.mood) || nk >= k || !dn || !okayUp(dn.mood)) continue;
    found.push({ k: x, nk, d: dx, dn, shared: feelWords(dx).find((w) => mine.includes(w)) });
  }
  const f = found.find((x) => x.shared) || found[0];
  if (!f) return null;
  return { k: f.k, nk: f.nk, word: f.shared || MOODS[f.d.mood].toLowerCase(), col: CHART_COL[f.d.mood], mood: MOODS[f.d.mood], feel: feelWords(f.d).slice(0, 3),
    next: MOODS[f.dn.mood].toLowerCase(), nextCol: CHART_COL[f.dn.mood] };
}
// N7, given back: the newest earlier day they said what helped.
export function goodWords(k = dayKey()) {
  const f = before(k).find(([, d]) => d.helped && d.helped.length);
  return f ? { k: f[0], words: f[1].helped.slice() } : null;
}
// N3: a card that still lifted them on an earlier low day.
export function helpedLow(k = dayKey()) {
  const d = (store.get().days || {})[k];
  if (!d || !isLow(d.mood)) return null;
  const f = before(k).find(([, dx]) => isLow(dx.mood) && doneDay(dx) && isLift(mainWord(dx.card.felt)));
  return f ? { k: f[0], id: f[1].card.id, word: mainWord(f[1].card.felt), mood: MOODS[f[1].mood].toLowerCase(), col: CHART_COL[f[1].mood] } : null;
}
// Good evenings that asked "Anything that helped?" in the six days before.
const askedLately = (k) => { const days = store.get().days || {}; let n = 0; for (let i = 1; i <= 6; i++) { const x = new Date(k + "T12:00:00"); x.setDate(x.getDate() - i); if ((days[dayKey(x)] || {}).hAsk) n++; } return n; };

// The screen after End your day on a day the card wasn't done, or null.
export function noCard(k = dayKey()) {
  const s = store.get(), d = (s.days || {})[k];
  if (!d || doneDay(d) || d.mood == null) return null;
  const prev = s.tonight || {};
  if (isLow(d.mood)) {
    const n2 = likeBefore(k), n3 = helpedLow(k);
    let v = n2 && n3 ? (prev.k === k && (prev.v === "n2" || prev.v === "n3") ? prev.v : prev.low === "n2" ? "n3" : "n2") : n2 ? "n2" : n3 ? "n3" : null;
    if (!v) return null;
    return v === "n2" ? { ...n2, v, k, pk: n2.k, good: goodWords(k) } : { ...n3, v, k, pk: n3.k };   // k is tonight, pk the earlier day
  }
  if (goodUp(d.mood) && ((prev.k === k && prev.v === "n7") || askedLately(k) < 2)) return { v: "n7", k, mood: d.mood, picked: (d.helped || []).slice() };
  return null;
}
// What End your day ends on: the done card's screen, else a no-card one, else nothing.
export const night = (k = dayKey()) => tonight(k) || noCard(k);
export function helped(k, words) { const d = store.day(k); if (words.length) d.helped = words.slice(); else delete d.helped; store.save(); }

// M1: one line under "How rested do you feel?", only when it's true.
const REST_MEM = { "Enjoyed it": "you enjoyed your card", Calmer: "your card left you calmer", "Closer to someone": "your card brought you closer to someone",
  "More energy": "your card gave you energy", "Felt like me": "your card felt like you" };
export function nightLine(rested, k = dayKey()) {
  if (rested == null) return null;
  const past = before(k).filter(([, d]) => d.sleep && d.sleep.rested != null);
  if (rested <= 1) {
    let n = 0;
    for (const [, d] of past.filter(([, d]) => d.sleep.rested <= 1 && d.mood != null)) { if (okayUp(d.mood)) n++; else break; if (n === 3) break; }
    if (!n) return null;
    return { kind: "rough", head: "A rough night.", col: RESTED_COL[rested], line: n === 1 ? "Last time, the day still turned out okay." : `The last ${n === 2 ? "two" : "three"} times, the day still turned out okay.` };
  }
  if (rested >= 3) {
    const f = past.find(([, d]) => d.sleep.rested >= 3);
    const w = f && doneDay(f[1]) ? mainWord(f[1].card.felt) : null;
    if (!w || !isLift(w)) return null;
    return { kind: "rested", head: "Rested.", col: KIND_COL.lift, line: `Last time you felt like this, ${REST_MEM[w] || "your card lifted you"}.` };
  }
  return null;
}
export const canNightLine = (k = dayKey()) => [0, 1, 3, 4].some((r) => nightLine(r, k));

// M3: after a rough night or a low evening, one spot in the morning hand goes to a card that lifted them on a harder
// day, if it's in their deck today. Returns { ids, rough } (rough: that card's id, or null).
export function roughHand(k, ids, ok) {
  const days = store.get().days || {}, d = days[k] || {}, y = days[(() => { const x = new Date(k + "T12:00:00"); x.setDate(x.getDate() - 1); return dayKey(x); })()] || {};
  if (!((d.sleep && d.sleep.rested != null && d.sleep.rested <= 1) || isLow(y.mood))) return { ids, rough: null };
  const f = before(k).find(([, dx]) => isLow(dx.mood) && doneDay(dx) && isLift(mainWord(dx.card.felt)) && ok.includes(dx.card.id));
  if (!f) return { ids, rough: null };
  const id = f[1].card.id;
  if (ids.includes(id)) return { ids, rough: id };
  const out = ids.slice(); out[Math.floor(Math.random() * out.length)] = id;
  return { ids: out, rough: id };
}
export const roughId = (k = dayKey()) => { const d = (store.get().days || {})[k]; return d && d.card && d.card.rough || null; };
export const ROUGH_LINE = "This one helped on a rough day.";
