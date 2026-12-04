// One phone, more than one account (alex 2026-12-04, thread "Fix data carrying over between accounts": signing out
// and into the test account on the same phone kept the first account's days, photos and picture on screen, and
// signing in then backed them up into the test account).
//
// Each account's things on this phone belong to that account. Signing out sets them aside on the phone, under that
// account's email ("daydeck-saved:<email>"), and the phone starts empty; signing back in to the same account brings
// them straight back, and signing in to a different account starts that account empty, then its backup comes down.
// Nothing is ever deleted here: what's set aside stays on this phone until that account signs in again, or until
// Delete everything.
//
// What moves with the account: the days and everything in "daydeck" (except what belongs to the phone itself, below),
// backup's notes ("daydeck-sync"), Friends' notes ("daydeck-friends", "daydeck-together", "daydeck-plans"), which
// photo store holds its photos ("daydeck-photo-db": each account's photos get their own store, so nothing is copied),
// and the profile picture (handed in and out by js/account.js).
// What stays with the phone: tester mode (anonymous, never tied to an account), notification settings (each phone
// asks for its own), the anonymous install counts, and anything waiting to be deleted on the service.
//
// A phone used without an account has no owner: signing up or in then takes its days into that account, as before
// ("their days upload when they sign up"). Kept tiny with no imports, so account.js and photos.js can both use it.
export const OWNER = "daydeck-owner", SAVED = "daydeck-saved:", PHOTO_DB = "daydeck-photo-db";
const KEYS = ["daydeck", "daydeck-sync", "daydeck-friends", "daydeck-together", "daydeck-plans", PHOTO_DB];
const PHONE = ["tester", "notify"];   // parts of "daydeck" that belong to the phone, not the account

const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const json = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const who = (email) => String(email || "").trim().toLowerCase();

export const owner = () => get(OWNER) || "";
export function claim(email) { try { localStorage.setItem(OWNER, who(email)); } catch { /* storage blocked */ } }
export function release() { try { localStorage.removeItem(OWNER); } catch { /* storage blocked */ } }
export const hasSaved = (email) => !!get(SAVED + who(email));
// Whether this phone holds any days at all (a phone that's only been opened has none worth keeping).
export function hasDays() { const s = json("daydeck"); return !!(s && s.days && Object.keys(s.days).length); }
// The photo store for whoever is using the phone now. The first account keeps the original one.
export const photoDB = () => get(PHOTO_DB) || "daydeck-photos";

// The phone's own parts of "daydeck", to carry over whatever account comes next.
function phoneParts() { const s = json("daydeck") || {}, out = {}; PHONE.forEach((k) => { if (s[k] !== undefined) out[k] = s[k]; }); return out; }
function clearKeys() { KEYS.forEach((k) => { try { localStorage.removeItem(k); } catch { /* blocked */ } }); }

// An empty start for the next person: only the phone's own parts, and a new photo store.
export function fresh() {
  const keep = phoneParts();
  clearKeys(); release();
  try {
    if (Object.keys(keep).length) localStorage.setItem("daydeck", JSON.stringify(keep));
    localStorage.setItem(PHOTO_DB, "daydeck-photos-" + Math.random().toString(36).slice(2, 10));
  } catch { /* storage blocked */ }
}

// Put this phone's things aside for an account (extra: the profile picture). Answers false if the phone had no room,
// and then nothing has changed.
export function setAside(email, extra = {}) {
  const set = { at: Date.now(), keys: {}, ...extra };
  KEYS.forEach((k) => { const v = get(k); if (v != null) set.keys[k] = v; });
  try { localStorage.setItem(SAVED + who(email), JSON.stringify(set)); } catch { return false; }
  fresh();
  return true;
}

// Bring an account's things back. Answers what was set aside with them (the profile picture), or null if nothing was.
export function bringBack(email) {
  const set = json(SAVED + who(email));
  if (!set || typeof set !== "object" || !set.keys) return null;
  const keep = phoneParts();
  clearKeys();
  try {
    for (const [k, v] of Object.entries(set.keys)) if (KEYS.includes(k) && typeof v === "string") localStorage.setItem(k, v);
    const s = json("daydeck") || {};
    PHONE.forEach((k) => { delete s[k]; });
    localStorage.setItem("daydeck", JSON.stringify({ ...s, ...keep }));
    localStorage.removeItem(SAVED + who(email));
  } catch { /* storage blocked */ }
  claim(email);
  return set;
}

// Delete everything: every account set aside on this phone goes too. Answers their photo stores, to delete.
export function wipeAll() {
  const stores = [];
  let all = []; try { all = Object.keys(localStorage); } catch { /* blocked */ }
  for (const k of all) if (k.startsWith(SAVED)) {
    const set = json(k); stores.push((set && set.keys && set.keys[PHOTO_DB]) || "daydeck-photos");
    try { localStorage.removeItem(k); } catch { /* blocked */ }
  }
  release();
  return stores;
}
