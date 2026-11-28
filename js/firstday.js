// Day one, by the time someone finishes setup (alex 2026-11-28, thread "Adapt the first day to sign-up time",
// mockups https://claude.ai/artifact/FY5A3BeUqZ9oUrb6o5br1E). Only the day they sign up changes; the window is fixed
// by when setup finished and holds for the rest of that day (so 9:58am still gets the sleep check-in at 10:15).
//   "am"   4am to 10am: the full morning, as every other day.
//   "day"  10am to 8pm: no sleep check-in (a sleep diary is filled in within an hour of waking); straight to the card,
//          and "Draw your card" stays the main button for the rest of the day.
//   "late" 8pm to 4am: no card tonight. The card waits face down: "Your first card comes tomorrow morning." End your
//          day is there if they like. Their first week, starter cards and "Day 1" begin tomorrow.
import * as store from "./store.js";
import { now } from "./clock.js";
import { dayKey, addDays } from "./util.js";

export const AM_END = 10, CARD_END = 20;   // hours on the phone's clock
export const TOMORROW = "Your first card comes tomorrow morning.";

export function windowAt(t = now()) {
  const hr = new Date(t).getHours();
  return hr >= 4 && hr < AM_END ? "am" : hr >= AM_END && hr < CARD_END ? "day" : "late";
}
// Setup has just finished: remember which window day one is in. A late sign-up starts tomorrow.
export function mark(t = now()) {
  const s = store.get(), k = dayKey(t), w = windowAt(t);
  s.first = { day: k, w };
  if (w === "late" && !s.started) s.started = addDays(k, 1);
  store.save();
  return w;
}
const win = (k) => { const f = store.get().first; return f && f.day === k ? f.w : null; };
// Today is day one and it began after 10am: no sleep check-in today.
export const noSleep = (k = dayKey()) => { const w = win(k); return w === "day" || w === "late"; };
// Today is day one and it began after 8pm: no card today.
export const noCard = (k = dayKey()) => win(k) === "late";
// Today is day one and it began between 10am and 8pm: the card is the main thing all day.
export const cardDay = (k = dayKey()) => win(k) === "day";
