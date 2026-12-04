// Everything lives on this phone, in localStorage under "daydeck". Nothing is sent anywhere.
const KEY = "daydeck";
export const SCHEMA = 1;
const fresh = () => ({
  v: SCHEMA, started: null,
  days: {},                         // "2026-11-12": { sleep: {bed, wake, rested, tags}, mood, feel: [], pil: [], rest }
  sleepTags: { last: {}, own: [] }, // when each tag was last picked (day number), and the person's own words
  feel: { last: {}, own: [] },      // last[band][word] = day number
  order: ["A", "B", "E", "C", "D"], hidden: {}, notes: {}, test: { offset: 0 },
});
let state;
export function load() {
  try { state = JSON.parse(localStorage.getItem(KEY)) || fresh(); } catch { state = fresh(); }
  state = Object.assign(fresh(), state);
  return state;
}
export function get() { return state || load(); }
const listeners = [];
// Backup (js/sync.js) listens, so changes go up a few seconds after they're made.
export function onSave(fn) { listeners.push(fn); }
// Dev tools swap this phone's whole data just before reloading (js/dev.js, new-user rehearsal): nothing may write the old
// copy back on the way out.
let frozen = false;
export function freeze() { frozen = true; }
export const isFrozen = () => frozen;
export function save() { if (frozen) return; try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or blocked */ } listeners.forEach((fn) => { try { fn(); } catch { /* never break saving */ } }); }
// keepTester: "Start again" in test mode keeps someone testing (alex 2026-11-25: phones were quietly dropping out
// of testing when reset). Delete everything and Restore don't use it: they deal with tester mode themselves.
export function reset({ keepTester = false } = {}) { const t = state && state.tester; state = fresh(); if (keepTester && t) state.tester = t; save(); return state; }
export function day(k) { const s = get(); return (s.days[k] = s.days[k] || {}); }
