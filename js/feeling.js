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
export function seen(t) { const s = store.get(); s.tonight = { k: t.k, v: t.v }; store.save(); }
