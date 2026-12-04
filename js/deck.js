// The daily card: which cards are in your deck, how three are drawn each morning, and what the app remembers
// about each card (seen, passed over, done, loved, saved for later). Everything stays on this phone.
import { BANK, LIVE } from "./cards-data.js";
import * as store from "./store.js";
import { dayKey, keyDate, addDays } from "./util.js";
import * as later from "./later.js";

export const HOW = ["Didn't get to it", "Drained", "Okay", "Good", "Loved it"];
// Pillar tints: one per group (people, body, doing, purpose, rest and learning).
export const PILLAR_COL = { Friends: "#d9b3a6", Family: "#d9b3a6", Love: "#d9b3a6", Community: "#d9b3a6", Move: "#a9c4b5", Outdoors: "#a9c4b5",
  Food: "#cfc59b", "Work and study": "#cfc59b", Money: "#cfc59b", Rest: "#a9b9d6", Learn: "#a9b9d6", "Play and create": "#c4b4c9", Give: "#c4b4c9", Meaning: "#c4b4c9",
  Self: "#a9c9cf" };   // Self has its own group and tint (placeholder until alex picks one)
export const card = (id) => {
  if (isLib(id)) { const l = libCard(id); return l && { id, pillar: l.pillar, size: "Tiny", for: "Everyone", text: l.text, why: "", source: "", lib: true, by: l.name || "", mine: !!l.mine }; }
  if (isOwn(id)) { const o = ownCard(id); return o && { id, pillar: o.pillar, size: "Tiny", for: "Everyone", text: o.text, why: "", source: "", own: true }; }
  const r = BANK[id - 1]; return r && { id: r[0], pillar: r[1], size: r[2], for: r[3], text: r[4], why: r[5], source: r[6] };
};

// Cards people make themselves in the evening (alex 2026-11-17): "o1", "o2"... Their words stay on this phone.
// Tester data never carries an own card's number or words: it says 0 instead (tid).
export const isOwn = (id) => typeof id === "string" && /^o\d+$/.test(id);
// Library cards ("l" + the service's id) are sent as 0 too: tester logs only ever carry the bank's own card numbers.
export const tid = (id) => (typeof id === "string" ? 0 : id);
// Cards from the card library (js/library.js) that you added: a copy is kept on the phone, so they work offline.
export const isLib = (id) => typeof id === "string" && /^l[a-z0-9]{10}$/.test(id);
const libState = () => store.get().lib || {};
export const libCard = (id) => (libState().cards || {})[id.slice(1)];
// Added library cards whose pillar is one of yours (a card for another pillar waits until you pick that pillar).
export const libAdded = (ps = myPillars()) => (libState().added || []).filter((sid) => { const c = (libState().cards || {})[sid]; return c && ps.some((p) => p.name === c.pillar); }).map((sid) => "l" + sid);
export const ownCards = () => (store.get().own = store.get().own || []);
export const ownCard = (id) => ownCards().find((o) => o.id === id);
export function addOwn(k, { pillar, text, felt, inDeck }) {
  const list = ownCards(), n = list.reduce((m, o) => Math.max(m, +o.id.slice(1)), 0) + 1;
  const o = { id: "o" + n, day: k, pillar, text, felt, deck: !!inDeck };
  list.push(o);
  const d = store.day(k);
  d.made = (d.made || []).concat(o.id);
  if (!(d.pil || []).includes(pillar)) d.pil = (d.pil || []).concat(pillar);
  store.save();
  return o;
}
// The pillars a day's own cards gave time to: these stay in "You gave time to" whatever happens to today's card.
export const madePil = (d) => (d.made || []).map((id) => ownCard(id)).filter(Boolean).map((o) => o.pillar);

// Until "Choose your pillars" is built (its own thread), the deck uses the everyday cards of five common pillars.
// That thread saves answers as  pillars: [{ name: "Friends", mindsets: ["I feel lonely"] }]  and this picks them up.
export const STAND_IN = ["Friends", "Move", "Rest", "Work and study", "Play and create"];
export function myPillars() {
  const p = store.get().pillars;
  return Array.isArray(p) && p.length ? p : STAND_IN.map((name) => ({ name, mindsets: [] }));
}
export function deck() {
  const ps = myPillars();
  // A pillar with no answer for where you're at (stand-in pillars, or "Not now" after the rework) gets all its cards.
  return [...new Set(LIVE.filter((r) => ps.some((p) => p.name === r[1] && (r[3] === "Everyone" || !(p.mindsets || []).length || r[3].some((m) => p.mindsets.includes(m))))).map((r) => r[0])
    .concat(ownCards().filter((o) => o.deck).map((o) => o.id))   // own cards you chose to add to your deck
    .concat(boxAdded().filter((id) => BANK[id - 1] && !BANK[id - 1][7] && ps.some((p) => p.name === BANK[id - 1][1])))   // new cards from boxes (js/boxes.js)
    .concat(libAdded(ps)))];   // cards you added from the card library (js/library.js)
}
// Boxes (js/boxes.js): cards a box brought from outside your deck, and when each new card joins your draws.
const boxAdded = () => ((store.get().boxes || {}).added || []);
const boxFrom = (id) => ((store.get().boxes || {}).boost || {})[id];
// A box's new card waits until the day after the box was opened ("Joins your draws from tomorrow").
export const notYet = (id, k = dayKey()) => { const f = boxFrom(id); return !!f && k < f; };

export function mem() {
  const s = store.get();
  return (s.cards = Object.assign({ seen: {}, passed: {}, done: {}, loved: {}, less: {}, last: {}, saved: [], thumbs: {}, never: {}, grow: {} }, s.cards || {}));
}
const dayN = (k) => Math.floor(keyDate(k).getTime() / 864e5);
export function dayOfUse(k = dayKey()) { const st = store.get().started; return st ? dayN(k) - dayN(st) + 1 : 1; }

// Next week's plan, kept on screen 5 of the weekly wrapped (js/wrapped.js): items still running on day k.
export function planItems(k = dayKey()) {
  const p = store.get().wrap && store.get().wrap.plan;
  if (!p || k < p.start || k > p.end) return [];
  return p.items.filter((it) => !it.off);
}

// "Not for me" in the morning hand (alex 2026-11-25): the card isn't dealt again. "Not where I'm at right now" only
// rests it for 8 weeks. "I already do this" also leans that pillar toward its bigger cards. Kept on the phone only.
export const NOT_FOR_ME = [["life", "It doesn't fit my life"], ["cant", "I can't do this one"], ["already", "I already do this"], ["notnow", "Not where I'm at right now"]];
const REST_WEEKS = 8;
export function hidden(id, k = dayKey()) {
  const x = mem().never[id];
  return !!x && (x.r !== "notnow" || dayN(k) - x.n < REST_WEEKS * 7);
}
// The cards that can be dealt today.
export function dealable(k = dayKey()) {
  const full = later.full(k);   // two cards already wait behind today's: no more date or week cards for now (js/later.js)
  return deck().filter((id) => !notYet(id, k) && !hidden(id, k) && !(full && later.kindOf(id)));
}
export function notForMe(id, r, k = dayKey()) {
  const m = mem(); m.never[id] = { r, n: dayN(k) };
  if (r === "already") m.grow[card(id).pillar] = 1;
  m.saved = m.saved.filter((x) => x !== id);
}
export function undoNotForMe(id, pillarGrew) { const m = mem(); delete m.never[id]; if (pillarGrew) delete m.grow[card(id).pillar]; }
// One card in place of a card that's not for you: the same pillar if it can be, and never a second bigger card.
export function swapFor(id, hand, k = dayKey()) {
  const c = card(id), others = hand.filter((x) => x !== id);
  const ok = dealable(k).filter((x) => !hand.includes(x) && !(card(x).size === "Bigger" && others.some((o) => card(o).size === "Bigger")));
  const same = ok.filter((x) => card(x).pillar === c.pillar), from = same.length ? same : ok;
  if (!from.length) return null;
  return pick(from, from.map((x) => weight(x, k)));
}

// How likely each card is to be drawn today. Never predicts: it's mostly random, leaning gently.
function weight(id, k) {
  const m = mem(), c = card(id), d = dayOfUse(k), n = dayN(k);
  let w;
  if (m.less[id]) w = 0.05;                                   // "show me less of this"
  else if (m.done[id]) w = m.loved[id] && d >= 8 ? 3 : 0.4;   // loved cards come back from week 2
  else if (!m.seen[id]) w = 10;                               // cards you haven't seen come first
  else if ((m.passed[id] || 0) >= 2) w = 0.2;                 // passed over twice: sinks
  else w = 2;
  if (m.last[id] != null && n - m.last[id] < 3) w *= 0.15;    // not the same faces two mornings running
  if (c.size === "Bigger") w *= d <= 3 ? 0.3 : 0.8;           // first days: mostly tiny and small
  if (c.size === "Bigger" && m.grow[c.pillar]) w *= 2.5;       // "I already do this": more bigger cards in that pillar
  if (planItems(k).some((it) => (it.kind === "more" || it.kind === "try") && it.pillar === c.pillar)) w *= 2.5;   // "More Friends cards"
  if (boxFrom(id) && !m.seen[id]) w *= 3;                    // a box's new card comes up soon after it joins
  return w;
}
const pick = (ids, ws) => { let t = ws.reduce((a, b) => a + b, 0), r = Math.random() * t; for (let i = 0; i < ids.length; i++) { r -= ws[i]; if (r <= 0) return ids[i]; } return ids[ids.length - 1]; };

// The starter deck (alex 2026-11-28, plan "Daydeck: getting people to do their card", The first days): on days 1 to 3
// the hand comes from tiny cards picked to be easy and likely to lift, so the first cards are wins. Only cards in the
// person's own deck (their pillars and mindsets) are dealt; if fewer than three of them are starters, other tiny cards
// from their deck fill in, and only then the rest. Card numbers only, so nothing changes in tester data.
export const STARTER_DAYS = 3;
export const STARTER = new Set([
  1, 10, 12, 369, 574,              // Friends
  37, 38, 40, 43, 44, 371,          // Family
  65, 66, 378, 379, 385,            // Love
  122, 131, 463, 464,               // Move
  166, 167, 173, 175, 570, 572, 582,   // Rest
  392, 397, 400, 575,               // Community
  412, 416, 418, 424, 427, 432, 433, 438, 580,   // Self
  468, 476, 477, 479, 484, 497,     // Meaning
  498, 499, 508, 510, 525, 526,     // Work and study
  535, 543, 546, 549, 555, 571, 583,   // Play and create
]);
export function starterPool(all, k = dayKey()) {
  if (dayOfUse(k) > STARTER_DAYS) return all;
  const st = all.filter((id) => STARTER.has(id));
  if (st.length >= 3) return st;
  const tiny = all.filter((id) => STARTER.has(id) || card(id).size === "Tiny");
  return tiny.length >= 3 ? tiny : all;
}

// Three different cards. At most one bigger card, and never two from the same pillar if it can be helped.
export function draw3(exclude = [], k = dayKey()) {
  const m = mem(), out = [];
  let all = starterPool(dealable(k).filter((id) => !exclude.includes(id)), k);
  if (planItems(k).some((it) => it.kind === "tiny")) { const t = all.filter((id) => card(id).size === "Tiny"); if (t.length >= 3) all = t; }   // "Only tiny cards"
  const saved = m.saved.find((id) => all.includes(id));
  if (saved) out.push(saved);                                 // a card saved for later comes back first
  // The week's focus (js/focus.js, alex 2026-12-03): two of the three are for it, and the third for the second focus
  // when there is one ("a little of that too"), else from the rest of the deck. Fewer if the deck hasn't enough.
  const f = store.get().focus;
  if (f && f.p) {
    const fill = (pool, n) => { while (out.length < n) {
      const left = pool.filter((id) => !out.includes(id) && !(card(id).size === "Bigger" && out.some((o) => card(o).size === "Bigger")));
      if (!left.length) break; out.push(pick(left, left.map((id) => weight(id, k)))); } };
    fill(all.filter((id) => fitsFocus(id, f.p, f.m)), 2);
    if (f.p2) fill(all.filter((id) => fitsFocus(id, f.p2, f.m2)), 3);
  }
  while (out.length < 3) {
    const left = all.filter((id) => !out.includes(id) && !(card(id).size === "Bigger" && out.some((o) => card(o).size === "Bigger")));
    if (!left.length) break;
    const ws = left.map((id) => weight(id, k) * (out.some((o) => card(o).pillar === card(id).pillar) ? 0.25 : 1));
    out.push(pick(left, ws));
  }
  return out;
}

// Is this card for a focus (a pillar, and where they're at with it)? Own and box cards count for the whole pillar only.
export function fitsFocus(id, p, m) {
  const r = LIVE.find((x) => x[0] === id);
  if (!r) return !m && card(id).pillar === p;
  return r[1] === p && (!m || r[3] === "Everyone" || r[3].includes(m));
}

// A tiny card from the same pillar, for "Make it smaller".
export function smaller(id, exclude = []) {
  const c = card(id), opts = dealable().filter((x) => x !== id && !exclude.includes(x) && card(x).pillar === c.pillar && card(x).size === "Tiny");
  if (!opts.length) return null;
  return pick(opts, opts.map((x) => weight(x, dayKey())));
}
export const canShrink = (id) => card(id).size !== "Tiny" && smaller(id) != null;

// One rest day a week (Monday to Sunday).
export function restLeft(k = dayKey()) {
  const d = keyDate(k), mon = addDays(k, -((d.getDay() + 6) % 7)), days = store.get().days;
  for (let i = 0; i < 7; i++) { const x = addDays(mon, i); if (x !== k && days[x] && days[x].rest) return false; }
  return true;
}

// Bookkeeping, called by the screens.
export function shown(ids, k = dayKey()) { const m = mem(), n = dayN(k); ids.forEach((id) => { m.seen[id] = (m.seen[id] || 0) + 1; m.last[id] = n; }); m.saved = m.saved.filter((x) => !ids.includes(x)); }
export function passed(ids) { const m = mem(); ids.forEach((id) => (m.passed[id] = (m.passed[id] || 0) + 1)); }
export function save(id) { const m = mem(); if (!m.saved.includes(id)) m.saved.push(id); }
export function unsave(id) { const m = mem(); m.saved = m.saved.filter((x) => x !== id); }
// "How did doing it feel?" (alex 2026-11-17, option 4B): pick any that fit. Five that suit the card's pillar show first,
// the rest sit under "Show more". Research: behavioural activation rates enjoyment and achievement separately, plus
// energy, calm, connection and values. Shared by the evening step and anything else that asks after a card.
// The order never changes: tester data sends positions in this list, never words.
export const FELT = ["Enjoyed it", "Proud of myself", "Glad it's done", "Calmer", "Closer to someone", "More energy", "Felt like me", "Hard", "Drained me", "Not for me"];
const FELT_GOOD = FELT.slice(0, 7);
const FELT_PILLAR = { Friends: "Closer to someone", Family: "Closer to someone", Love: "Closer to someone", Community: "Closer to someone",
  Move: "More energy", Outdoors: "More energy", Rest: "Calmer", Food: "Calmer",
  "Work and study": "Proud of myself", Money: "Proud of myself", Learn: "Proud of myself",
  "Play and create": "Felt like me", Give: "Felt like me", Meaning: "Felt like me", Self: "Felt like me" };
// The five shown first for a pillar (a pillar of your own gets "Felt like me"); always with an honest low end.
export function feltMain(pillar) { return [...new Set([FELT_PILLAR[pillar] || "Felt like me", "Enjoyed it", "Glad it's done", "Hard", "Drained me"])]; }
// The old one-tap scale (HOW) still drives card memory and charts: none good = Drained, good and hard = Okay, one good = Good, two or more = Loved it.
export function howFromFelt(felt) {
  const good = felt.filter((w) => FELT_GOOD.includes(w)).length, low = felt.length - good;
  return !felt.length ? null : !good ? 1 : low ? 2 : good === 1 ? 3 : 4;
}
// "Not for me" works like "Show less": the card comes up much less often.
export function feltWent(id, felt) { if (felt.includes("Not for me")) mem().less[id] = 1; }
export function howWent(id, how) {
  const m = mem();
  if (how >= 1) m.done[id] = (m.done[id] || 0) + 1;
  if (how === 4) m.loved[id] = (m.loved[id] || 0) + 1;
}
// "Not done yet" after it was answered: take back what howWent counted.
export function unWent(id, how) {
  const m = mem();
  if (how >= 1 && m.done[id]) m.done[id]--;
  if (how === 4 && m.loved[id]) m.loved[id]--;
}
// "Back again": a card you've done before shows how many times.
export const doneTimes = (id) => mem().done[id] || 0;
export const today = (k = dayKey()) => { const d = store.get().days[k]; return d && d.card && d.card.id ? card(d.card.id) : null; };
