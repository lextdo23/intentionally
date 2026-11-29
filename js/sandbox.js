// New-user rehearsal (alex 2026-11-29: "go through each of the flows as a new user… go through the set up stage without
// needing to actually create an account. dummy email and number"). Dev accounts only (js/dev.js starts it).
// While it's on, this phone acts as a brand-new person: the real account's data is set aside on the phone (dd-dev-real)
// and comes back exactly as it was when the rehearsal ends. Nothing leaves the phone while it's on:
//  - the account service is answered here (fakeApi): any email, any 6-digit code, any username (except "taken"),
//    so sign-up and setup run end to end without a real account; backup, friends and photos just see "offline";
//  - tester mode never records or sends (js/tester.js), nudges aren't sent to the service (js/notify.js), shared cards
//    aren't sent (js/library.js);
//  - photos go in their own store (js/photos.js), so the real days' photos are never touched.
// Kept tiny with no imports, so any module can ask.
export const FLAG = "dd-dev-sandbox", REAL = "dd-dev-real";
export const on = () => { try { return !!localStorage.getItem(FLAG); } catch { return false; } };
export const CODE = "123456";

// The account service, played locally. An email with "+back" in it acts as an account that already exists
// (for "I already have an account").
export function fakeApi(path, body, me) {
  const p = String(path).split("?")[0];
  if (p === "/a/code") return { ok: true };
  if (p === "/a/verify") {
    if (!/^\d{6}$/.test(String((body || {}).code || ""))) return { error: "code" };
    const back = /\+back/.test(String((body || {}).email || ""));
    return { ok: true, ticket: back ? "back" : "sandbox", existing: back, username: back ? "dummy.back" : "" };
  }
  if (p === "/a/name") { const n = decodeURIComponent(String(path).split("u=")[1] || ""); return n === "taken" ? { error: "taken", why: "taken", try: ["taken.1", "taken_x"] } : { ok: true }; }
  if (p === "/a/finish") {
    const email = String((me && me.email) || "dummy@example.com");
    return { ok: true, session: "sandbox", created: (body || {}).ticket !== "back", user: { username: (body || {}).username || "dummy.back", email, renameAfter: 0, test: false, dev: false, early: false } };
  }
  if (p === "/a/me") return me && me.user ? { ok: true, user: me.user, passkeys: 0 } : { error: "signed_out" };
  if (p === "/a/f/profile" || p === "/a/signout" || p === "/a/delete") return { ok: true };
  return { error: "offline" };
}
