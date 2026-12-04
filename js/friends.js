// Friends (social stage 1, step 2; alex 2026-11-20, CLAUDE.md "Social"). Friends only, seen and supported, never
// measured. Lives in the Friends tab of the glass pill (js/pill.js), open from day one (alex 2026-11-28).
//
// Here: the Friends tab (requests, your friends, a calm start when there are none), Add friends (by exact
// @username or an invite link, plus the "Friend requests" switch), a friend's profile (picture, name, @username,
// friends count, "This season", their moments grid, and the ••• menu: remove friend, block), your own profile on
// the You tab (Edit: name, "This season", picture), Privacy (friends count, requests, blocked people), and the
// "I'm 18 or over" tick the first time. Moments (step 3) fill the feed and the grids; hide and report come with them.
//
// Kept on this phone only, under "daydeck-friends": an invite link someone opened (until it's used) and your own
// invite link (so sharing it twice doesn't make a new one). The service keeps the rest (push/friends.js).
// Tester mode hears only what people do (asked, accepted, removed...), never names or words.
import { h, LIFELINE, reduceMotion } from "./util.js";
import { openSheet, roundBtn } from "./ui.js";
import { log } from "./tester.js";
import * as account from "./account.js";
import * as moments from "./moments.js";
import * as notify from "./notify.js";
import * as comments from "./comments.js";
import * as plans from "./plans.js";
import * as store from "./store.js";
import * as boxes from "./boxes.js";

const KEY = "daydeck-friends";
let local = read();
function read() { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === "object" ? v : {}; } catch { return {}; } }
function keep() { try { localStorage.setItem(KEY, JSON.stringify(local)); } catch { /* storage full or blocked */ } }

let data = null, loading = null, problem = null, dotFn = () => {}, redrawYou = () => {}, goTab = () => {}, mine = null;
let fScreen = null;
export const loaded = () => data;
// The pill hands over: how to show the number on Friends and how to redraw You.
export function connect({ dot, you, go }) { if (dot) dotFn = dot; if (you) redrawYou = you; if (go) goTab = go; }

// ---------------- Notifications (alex 2026-11-25) ----------------
// A number on Friends in the pill and on the bell at the top of Friends: friend requests waiting, plus friends'
// moments shared since you last opened the bell, plus friends' comments on your moments since then (2026-11-26),
// and their replies to your comments anywhere (2026-11-26).
// Never "I see you"s (those stay uncounted). What you've seen is
// kept on this phone as the newest moment's time from the service, so the phone's own clock never matters.
const newMoments = () => {
  const list = moments.cachedFeed();
  if (!list) return [];
  const theirs = list.filter((m) => !m.mine);
  if (local.seen == null) { local.seen = theirs.reduce((a, m) => Math.max(a, m.at || 0), 0); keep(); }   // first time: start from nothing new
  return theirs.filter((m) => (m.at || 0) > local.seen);
};
// Friends' comments on your own moments since you last opened the bell (alex 2026-11-26), kept the same way.
const newComments = () => {
  const list = moments.cachedComments();
  if (!list) return [];
  if (local.cseen == null) { local.cseen = list.reduce((a, c) => Math.max(a, c.at || 0), 0); keep(); }
  return list.filter((c) => (c.at || 0) > local.cseen);
};
export const count = () => (data && data.me.adult ? data.asksYou.length + newMoments().length + newComments().length : 0);
const countText = (n) => (n > 9 ? "9+" : String(n));
// After you've been on Friends and moved on, the pill shows just a small dot for what was there, and the number
// again only once something new comes in (alex 2026-11-25). The bell keeps the number.
export function leftTab() { const n = count(); if (n !== local.ack) { local.ack = n; keep(); } showCount(); }
function showCount() {
  const n = count();
  if (local.ack && n < local.ack) { local.ack = n; keep(); }   // something was answered or seen: keep the dot honest
  dotFn(n, n > 0 && n <= (local.ack || 0));
  setBadge(n);
  document.querySelectorAll(".fr-bell").forEach((b) => {
    b.setAttribute("aria-label", n ? `Notifications, ${n} new` : "Notifications");
    const c = b.querySelector(".fr-bell-n");
    if (n && c) c.textContent = countText(n); else if (n) b.append(h("span.fr-bell-n", { "aria-hidden": "true" }, countText(n))); else if (c) c.remove();
  });
}
function bell() {
  const b = h("button.round.fr-bell", { type: "button", "aria-label": "Notifications", onclick: openNotes }, ICON.bell());
  setTimeout(showCount, 0);
  return b;
}
// The bell's page: requests first (Accept / Not now), then comments on your moments, then friends' new moments.
// Opening it marks the moments and comments seen.
export function openNotes() {
  const fresh = newMoments(), talk = newComments();
  if (fresh.length) { local.seen = Math.max(local.seen || 0, ...fresh.map((m) => m.at || 0)); keep(); }
  if (talk.length) { local.cseen = Math.max(local.cseen || 0, ...talk.map((c) => c.at || 0)); keep(); }
  log("notes_open", Math.min(fresh.length + talk.length + (data ? data.asksYou.length : 0), 50));
  let list = fresh;
  page("Notifications", (redraw) => {
    const parts = [];
    if (data && data.asksYou.length) parts.push(h("section.fr-sec", null, h("h2.fr-sec-head", null, "Friend requests"), data.asksYou.map(requestRow)));
    // Dates friends invited you to and you haven't answered (alex 2026-11-27): here too, for when home has no room.
    const dates = data && data.me.adult ? plans.waiting() : [];
    if (dates.length) parts.push(h("section.fr-sec", null, h("h2.fr-sec-head", null, "Invites"), dates.map((x) => planRow(x, redraw))));
    if (talk.length) parts.push(h("section.fr-sec", null, h("h2.fr-sec-head", null, "New comments"), talk.map(commentNote)));
    if (list.length) parts.push(h("section.fr-sec", null, h("h2.fr-sec-head", null, "New moments"),
      moments.feedList(list, { where: "bell", onPerson: openPerson, onChange: (m, gone) => { if (gone) { list = list.filter((x) => x.id !== gone.id); again(); } } })));
    if (!list.length && !talk.length && !(data && data.asksYou.length) && !(data && data.me.adult && plans.waiting().length)) parts.push(h("div.tab-empty.small", null, h("h2", null, "Nothing new"), h("p", null, "You're all caught up.")));
    return h("div.fr-body", null, parts);
  });
  showCount();
}
// One comment on the bell's page: their picture, "Sam commented: …" (or "Sam replied to you: …", 2026-11-26) and when.
// Tap to open that moment's comments.
function commentNote(c) {
  const m = (moments.cachedFeed() || []).find((x) => x.id === c.moment) || { id: c.moment, mine: c.onMine !== false, by: c.onBy || (data && data.me) };
  return h("button.cm-note", { type: "button", onclick: () => comments.openComments(m, { from: "bell" }) }, pic(c.by, 40),
    h("span.cm-note-text", null, h("b", null, shown(c.by)), c.reply ? " replied to you: " : " commented: ", c.text), h("span.cm-when", null, moments.ago(c.at)));
}
// ---------------- The number on the app icon (alex 2026-11-25) ----------------
// The same number as the bell, on the Daydeck icon on the home screen. Nothing else is ever counted there: never
// cards, check-ins, the weekly recap or levels, so a number never means "you're behind". The iPhone only shows it
// when Daydeck may send notifications. A copy is kept for the service worker, which adds to it when a friend
// notification arrives while Daydeck is closed; opening Daydeck puts the real number back.
let badgeWas = null;
function setBadge(n) {
  try {
    if (!("setAppBadge" in navigator) || typeof Notification === "undefined" || Notification.permission !== "granted") return;
    (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
    if ("caches" in window) caches.open("nudge-plan").then((c) => c.put("badge", new Response(String(n)))).catch(() => {});
    if (n && n !== badgeWas) log("badge", Math.min(n, 10));
    badgeWas = n;
  } catch { /* no number on the icon: nothing lost */ }
}

// ---------------- Friend notifications (alex 2026-11-25; one switch for everything social, on by default, 2026-11-26) ----
// On unless switched off: "Friends" in Settings, Social. A friend's new moment brings "Mia shared a moment" and a
// friend request "Sam wants to be friends" (their name, else @username; never a photo, caption or mood), at most one
// an hour and never 10pm to 8am. Nothing arrives until the phone allows notifications (Apple asks once); then the
// service keeps this phone's push address with the account for it (push/friends.js); off removes it.
// On this phone: pings (true on, false switched off, unset = never chosen, so on), pingSub (the address sent).
// pingAsk is the old bell-page "Not now" (2026-11-25): those people keep it off until they switch it on.
export const pingsOn = () => local.pings === true || (local.pings == null && !local.pingAsk);
const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { return ""; } };
export async function setPings(on, from) {
  if (on) {
    const sub = await notify.pushSub();
    if (!sub) { note(notify.blocked() ? "Notifications are switched off for Daydeck in your phone's Settings app." : SAY.offline); return false; }
    const r = await account.call("/a/f/pings", { on: true, sub: sub.toJSON(), tz: tz() });
    if (!r.ok) { note(say(r)); return false; }
    local.pings = true; local.pingSub = sub.endpoint;
  } else {
    const r = await account.call("/a/f/pings", { on: false });
    if (!r.ok) { note(say(r)); return false; }
    local.pings = false; delete local.pingSub;
  }
  keep();
  log("friend_pings", on ? "on_" + (from || "settings") : "off");
  return true;
}
// alex's own profile tabs (alex 2026-12-05: "a toggle to turn off this so i can take a screenshot and people won't
// think they will have personal and everyone"): Settings → Social, only on the @alex account, kept on this phone only.
// Off, alex's own You shows the profile everyone else has ("What you've shared", every moment in one grid). Friends
// looking at alex's profile still see the two tabs.
export function makerTabs() { return !local.noTabs; }
export function setMakerTabs(on) { if (on) delete local.noTabs; else local.noTabs = 1; keep(); log("maker_tabs", on ? 1 : 0); redrawYou(); }
// First-time setup's Social switch (js/setup.js, alex 2026-11-26). The service only takes the switch once someone has
// ticked 18+ on Friends, which comes later, so setup keeps the choice here; checkPings follows it from then on.
export function choosePings(on) { local.pings = !!on; keep(); log("friend_pings", on ? "on_setup" : "off_setup"); }
// Tells the service quietly whenever it needs to know: on by default once the phone allows notifications, a new push
// address (iPhone sometimes renews it), or notifications switched off for Daydeck in the phone's Settings (then the
// service forgets the phone, and it comes back by itself if they're allowed again). Never asks for permission.
let pingBusy = false;
async function checkPings() {
  if (!pingsOn() || pingBusy || !data || !data.me.adult) return;
  if (typeof Notification !== "undefined" && Notification.permission === "denied") {
    if (local.pingSub) { delete local.pingSub; keep(); account.call("/a/f/pings", { on: false }); }
    return;
  }
  const sub = await notify.currentSub();
  if (!sub || sub.endpoint === local.pingSub) return;
  pingBusy = true;
  const r = await account.call("/a/f/pings", { on: true, sub: sub.toJSON(), tz: tz() });
  pingBusy = false;
  if (r.ok) { local.pingSub = sub.endpoint; keep(); }
}
// Signing out: friend notifications stop (the service also stops them once no phone is signed in).
export async function pingsOffForSignOut() {
  if (!local.pingSub && local.pings !== true) return;
  await account.call("/a/f/pings", { on: false }).catch(() => {});
  delete local.pings; delete local.pingSub; delete local.pingAsk; keep();
  plans.forget();
}
account.beforeLeaving(pingsOffForSignOut);
// Notifications just allowed (from Settings or setup): friend notifications follow straight away.
notify.onAllowed(() => checkPings());

// Coming back to Daydeck: check again now and then, so the number keeps up.
let lastCheck = 0;
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible" || !data || !account.signedIn() || Date.now() - lastCheck < 120000) return;
  load();
});
// Ready to share: signed in, ticked 18+, and at least one friend to share with.
export const canShare = () => !!(account.signedIn() && data && data.me.adult && data.friends.length);
// After sharing or removing a moment: fresh feed and grids, and show Friends.
// Shared from somewhere that isn't the Friends tab (the weekly recap): the lists refresh next time, nothing moves.
export function sharedQuietly() { mine = null; moments.resetFeed(); }
export async function afterShare() { mine = null; moments.resetFeed(); goTab("friends"); await moments.loadFeed(); again(); }

// Everything the Friends screen needs, from the service. Quietly does nothing without an account.
export async function load() {
  if (!account.signedIn()) { data = null; problem = null; suggest = null; dotFn(0); setBadge(0); return null; }
  if (loading) return loading;
  loading = (async () => {
    const r = await account.call("/a/f");
    loading = null;
    if (!r.ok || !r.me) { problem = r.error || "offline"; return null; }
    if (!data || data.friends.length !== r.friends.length || data.me.username !== r.me.username) suggestAt = 0;   // suggestions follow your friends
    data = r; problem = null; lastCheck = Date.now();
    if (r.me.adult && r.friends.length) await moments.loadFeed();
    if (r.me.adult) plans.load();   // shared dates (js/plans.js), quietly
    showCount();
    sendPic();
    checkPings();
    return r;
  })();
  return loading;
}
// Your picture, for friends: which little one it is, or your photo (the small cleaned square kept for your
// picture, 240 by 240). Sent again only when it changes, or when the service doesn't have it yet.
function picKey() { const ph = account.photoPic(), u = account.user(); return (u ? u.username : "") + "|" + (ph ? "photo:" + ph.length + ":" + ph.slice(-48) : account.picId()); }
function sendPic() {
  if (!data) return;
  if (!account.hasPic()) {   // a new phone that hasn't picked one: take the picture friends already see, never send the smile over it
    const svc = data.me.pic, done = () => { local.pic = picKey(); keep(); redrawYou(); };
    if (svc === "photo") face(data.me).then((src) => { if (src && !account.hasPic()) { account.restorePhotoPic(src); done(); } });
    else if (svc && svc !== "smile") { account.useLittle(svc); done(); }
    return;
  }
  const id = account.picId(), k = picKey();
  if (data.me.pic === id && local.pic === k) return;
  const ph = id === "photo" ? account.photoPic() : null;
  account.call("/a/f/profile", ph ? { pic: "photo", photo: ph } : { pic: id }).then((r) => { if (r.ok) { local.pic = k; keep(); if (data) data.me.pic = id; } });
}
const again = async () => { await load(); if (data && data.me.adult) { if (!moments.cachedFeed()) await moments.loadFeed(); if (account.user()) mine = await moments.loadOf(account.user().username); } if (fScreen && fScreen.isConnected) drawFriends(fScreen); redrawYou(); pages.forEach((p) => p.refresh && p.refresh()); };

// An invite link someone opened (…/?add=…): kept until there's an account to use it with.
// On an iPhone the Home Screen copy keeps the link in its address (main.js), so it comes back on every open: a link
// already used is remembered and left alone, so a request someone said no to never comes back.
export function noteInvite(t) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(t) || (local.usedJoin || []).includes(t)) return;
  local.join = t; keep();
}
export async function useInvite() {
  if (!local.join || !account.signedIn()) return null;
  const r = await account.call("/a/f/join", { t: local.join });
  if (r.ok || r.error === "old_invite") { local.usedJoin = [...(local.usedJoin || []), local.join].slice(-10); delete local.join; keep(); }
  if (r.ok) { log("friend", "join"); await load(); }
  return r.ok ? r : null;
}

// Friend boxes (alex 2026-11-29, js/boxes.js): someone who came through a link tells the service once they've done a
// card (a rest day doesn't count), then any phone collects the friend boxes waiting for it. Asked at most every
// 10 minutes unless a card was just done. Returns how many arrived.
let boxesAt = 0;
export async function checkBoxes(now) {
  if (!account.signedIn() || (!now && Date.now() - boxesAt < 600000)) return 0;
  boxesAt = Date.now();
  if (!local.startSent && (local.usedJoin || []).length && Object.values(store.get().days || {}).some((d) => d && d.card && d.card.done)) {
    const r = await account.call("/a/f/started", {});
    if (r.ok) { local.startSent = 1; keep(); }
  }
  const r = await account.call("/a/f/friendboxes", {});
  if (!r.ok || !Array.isArray(r.boxes)) return 0;
  r.boxes.forEach((b) => boxes.addFriendBox(b.from));
  return r.boxes.length;
}

// ---------------- Bits ----------------
export const svg = (w, paths, extra = {}) => h("svg", { width: w, height: w, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "1.9", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true", ...extra }, paths.map(([t, a]) => h(t, a)));
const ICON = {
  add: () => svg(22, [["circle", { cx: "10", cy: "8.5", r: "3.4" }], ["path", { d: "M3.5 19.5c.8-3.3 3.4-5.2 6.5-5.2s5.7 1.9 6.5 5.2" }], ["path", { d: "M18.5 7.5v6M15.5 10.5h6" }]]),
  more: () => svg(22, [["circle", { cx: "5.5", cy: "12", r: ".9", fill: "currentColor" }], ["circle", { cx: "12", cy: "12", r: ".9", fill: "currentColor" }], ["circle", { cx: "18.5", cy: "12", r: ".9", fill: "currentColor" }]], { "stroke-width": "2.2" }),
  link: () => svg(20, [["path", { d: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2" }], ["path", { d: "M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2" }]]),
  lock: () => svg(15, [["rect", { x: "5", y: "11", width: "14", height: "9", rx: "2" }], ["path", { d: "M8 11V8a4 4 0 0 1 8 0v3" }]]),
  bell: () => svg(22, [["path", { d: "M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z" }], ["path", { d: "M10 20.5a2.2 2.2 0 0 0 4 0" }]]),
  tick: () => svg(18, [["path", { d: "M5 12.5l4.5 4.5L19 7.5" }]], { "stroke-width": "2.4" }),
};
const iconBtn = (icon, label, onclick) => h("button.round", { type: "button", "aria-label": label, onclick }, icon());
export const shown = (p) => p.name || p.username;
// You, as friends see you (name, @username, picture), once Friends has loaded.
export const meCard = () => (data ? data.me : null);
// A person's picture: yours always as it really is; a friend's photo is fetched once (the smile shows until it
// arrives, or if it can't be fetched); otherwise their little one.
const isMe = (p) => { const u = account.user(); return !!(u && p && p.username && p.username.toLowerCase() === String(u.username || "").toLowerCase()); };
const facePics = new Map();
function face(p) {
  const k = p.username.toLowerCase() + ":" + (p.pv || 0);
  if (!facePics.has(k)) facePics.set(k, account.call("/a/f/face?u=" + encodeURIComponent(p.username)).then((r) => (r.ok && typeof r.data === "string" && r.data.startsWith("data:image/jpeg;base64,") ? r.data : null)));
  return facePics.get(k);
}
export const pic = (p, size) => {
  if (isMe(p)) return account.picture(size);
  if (p.pic !== "photo") return account.littleOne(p.pic || "smile", size);
  const el = account.littleOne("smile", size);
  face(p).then((src) => { if (src) el.replaceChildren(h("img", { src, alt: "", draggable: "false" })); });
  return el;
};
// Friends in common (alex 2026-11-25, option A): "Friends with Sam, Priya and 1 other", names first, up to three
// small faces, never a number on its own. Nothing at all when there are none.
function commonWords(p) {
  const names = (p.common || []).map(shown), n = p.commonN || names.length;
  if (!n || !names.length) return null;
  const b = (x) => h("b", null, x);
  if (n === 1) return ["Friends with ", b(names[0])];
  if (n === 2 && names.length >= 2) return ["Friends with ", b(names[0]), " and ", b(names[1])];
  const rest = n - 2;
  return ["Friends with ", b(names[0]), ", ", b(names[1] || ""), ` and ${rest} ${rest === 1 ? "other" : "others"}`];
}
const commonFaces = (p, size) => h("span.fr-common-faces", { "aria-hidden": "true" }, (p.common || []).slice(0, 3).map((c) => pic(c, size)));
// On a profile: tap the line for the full page of everyone you both know.
function commonLine(p) {
  const words = commonWords(p);
  if (!words) return null;
  return h("button.fr-common", { type: "button", onclick: () => openCommon(p) }, commonFaces(p, 26), h("span.fr-common-words", null, words), h("span.set-chev", { "aria-hidden": "true" }, "›"));
}
// In a list (a search result, a request): a quieter line under the @username.
const commonSmall = (p) => { const words = commonWords(p); return words ? h("span.fr-common-small", null, commonFaces(p, 18), h("span", null, words)) : null; };
// The full page: everyone you and they both know, A to Z. Tap one for their profile.
export function openCommon(p) {
  let people = null, err = "";
  log("common_open", 1);
  const pg = page("Friends you both have", () => {
    if (err) return h("p.fr-msg", null, err);
    if (!people) return h("div.tab-empty", null, h("span.fr-ring", { role: "status", "aria-label": "Loading" }));
    const n = people.length, first = (p.name || "").split(" ")[0] || "@" + p.username;
    if (!n) return h("p.fr-note.left", null, "No friends in common right now.");
    return h("div.fr-stack", null,
      h("p.fr-field-note", null, `You and ${first} are both friends with ${n === 1 ? "this person" : `these ${n}`}.`),
      h("div.fr-list", null, people.map((c) => row(c, h("span.set-chev", { "aria-hidden": "true" }, "›"), () => openPerson(c.username)))),
      h("p.fr-foot", null, "Only your own friends show here."));
  }, { label: "Friends you both have" });
  account.call("/a/f/common?u=" + encodeURIComponent(p.username)).then((r) => {
    if (r.ok && Array.isArray(r.people)) people = r.people; else err = say(r);
    pg.refresh();
  });
}
// A person in a list: picture, name and @username, with whatever goes on the right.
function row(p, right, open) {
  const who = h("div.fr-who", null, h("span.fr-name", null, shown(p)), h("span.fr-handle", null, "@" + p.username + (p.season ? " · " + p.season : "")), commonSmall(p));
  const main = open ? h("button.fr-open", { type: "button", "aria-label": `${shown(p)}, @${p.username}`, onclick: open }, pic(p, 48), who) : h("div.fr-open", null, pic(p, 48), who);
  return h("div.fr-row", null, main, right ? h("div.fr-right", null, right) : null);
}
export const small = (text, onclick, kind = "soft") => h(`button.fr-btn.${kind}`, { type: "button", onclick }, text);
// While the service answers, the button shows it's working and can't be tapped twice.
export async function busy(btn, job) {
  if (btn.getAttribute("aria-busy") === "true") return;
  btn.setAttribute("aria-busy", "true");
  try { return await job(); } finally { btn.removeAttribute("aria-busy"); }
}
const SAY = {
  offline: "Can't reach Daydeck right now. Check you're online and try again.",
  closed: "They're not taking friend requests right now.",
  full: "That's 150 friends, the most Daydeck keeps. Remove someone to add someone new.",
  too_many_waiting: "You have lots of requests waiting already. Give them a little time.",
  too_many: "That's a lot of looking for now. Try again in a while.",
  too_many_shares: "That's lots of sharing for one day. Try again tomorrow.",
  bad_moment: "That couldn't be shared. Try again.",
  paused: "Sharing is paused on your account while Daydeck looks into a report. Email hello@daydeck.day if you think that's a mistake.",
  bad_report: "That report couldn't be sent. Try again.",
  bad_comment: "Write a few words first.",
  too_many_comments: "That's lots of comments for one day. Try again tomorrow.",
  not_found: "No one by that name. Check the spelling with your friend.",
  name_words: "That name can't be used. Try another.",
  adult: "Friends on Daydeck are for people 18 and over.",
};
export const say = (r) => SAY[r && r.error] || SAY.offline;

// ---------------- The Friends tab ----------------
// fresh: opened from the pill, so check for new moments and requests once it's drawn.
export function drawFriends(screen, fresh) {
  fScreen = screen;
  const ready = account.signedIn() && data && data.me.adult;
  screen.replaceChildren(
    h("div.tab-head", null, h("h1.big-title", { tabindex: "-1" }, "Friends"), ready ? h("div.tab-head-btns", null, bell(), iconBtn(ICON.add, "Add friends", openAdd)) : null),
    body(), h("div.fr-life", null, LIFELINE()));
  if (account.signedIn() && !data && !loading && !problem) again();
  else if (fresh && data && data.me.adult) again();
}
function faces(ids = ["frog", "smile", "cat"]) { return h("div.friends-faces", { "aria-hidden": "true" }, ids.map((id) => account.littleOne(id, 64))); }
function body() {
  if (!account.signedIn()) {
    return h("div.tab-empty", null, faces(),
      h("h2", null, "Friends need an account"),
      h("p", null, "Make a free account to add a few friends and cheer each other on. Your days get backed up too."),
      h("button.btn-main.fr-main", { type: "button", onclick: () => account.openSignup(() => again(), { from: "friends" }) }, "Make an account"));
  }
  if (!data) {
    if (problem) return h("div.tab-empty", null, h("h2", null, "Can't reach Daydeck"), h("p", null, "Your friends will show when you're back online."), small("Try again", (e) => busy(e.currentTarget, again)));
    return h("div.tab-empty", null, h("span.fr-ring", { role: "status", "aria-label": "Loading" }));
  }
  if (!data.me.adult) return adultGate();
  const parts = [];
  if (data.asksYou.length) parts.push(h("section.fr-sec", null, h("h2.fr-sec-head", null, "Friend requests"), data.asksYou.map(requestRow)));
  if (data.friends.length) {
    // Your friends as a row of faces (tap one for their profile), then their moments, newest first.
    parts.push(h("div.fr-faces-row", { role: "list", "aria-label": "Your friends" }, data.friends.map((p) =>
      h("button.fr-face", { type: "button", role: "listitem", onclick: () => openPerson(p.username) }, pic(p, 56), h("span", null, (p.name || p.username).split(" ")[0])))));
    const list = moments.cachedFeed();
    if (!list) { parts.push(h("div.tab-empty.small", null, h("span.fr-ring", { role: "status", "aria-label": "Loading" }))); moments.loadFeed().then(() => fScreen && fScreen.isConnected && drawFriends(fScreen)); }
    else if (!list.length) parts.push(h("div.tab-empty.small", null, h("h2", null, "Nothing shared yet"), h("p", null, "When friends share a moment, it'll show here. Tap Share a moment to share one of yours.")));
    else parts.push(moments.feedList(list, { where: "tab", onPerson: openPerson, onChange: (m, gone) => { if (gone) again(); } }));
  } else {
    parts.push(h("div.tab-empty.fr-start", null, faces(["sprout", "bunny", "bear"]),
      h("h2", null, "Add a few friends"),
      h("p", null, "A few people who get it is plenty. Only your friends ever see what you choose to share."),
      h("div.fr-start-btns", null,
        h("button.btn-main.fr-main", { type: "button", onclick: (e) => invite(e.currentTarget) }, "Invite a friend"),
        h("button.btn-main.soft", { type: "button", onclick: openAdd }, "Add by username"))));
    // People you may know, under the two buttons (alex 2026-11-28).
    if (suggest) parts.push(suggestions("tab", () => fScreen && fScreen.isConnected && drawFriends(fScreen)));
    if (!suggest || Date.now() - suggestAt > 60000) loadSuggest().then((r) => r && r.length && fScreen && fScreen.isConnected && !data.friends.length && drawFriends(fScreen));
    // No friends yet, but alex's moments for everyone still show (alex 2026-12-04), under the way to add friends.
    const list = moments.cachedFeed();
    if (!list) moments.loadFeed().then((l) => l && l.length && fScreen && fScreen.isConnected && !data.friends.length && drawFriends(fScreen));
    else if (list.length) parts.push(moments.feedList(list, { where: "tab", onPerson: openPerson, onChange: (m, gone) => { if (gone) again(); } }));
  }
  return h("div.fr-body", null, parts);
}
// A date a friend shared (alex 2026-11-27): "Mia invited you to Date night · Sat 5 Dec", Not this time / I'm in.
const PLAN_NAMES = { 88: "Date night", 57: "Family meal", 60: "Family visit", 32: "Weekend plan", 563: "Weekend fun", 540: "Hobby class", 534: "Evening for fun", 523: "Careers chat", 482: "Holiday at home",
  388: "Parkrun", 30: "Food at yours", 399: "Neighbours over", 6: "Hang out", 586: "Sunrise or sunset", 25: "Come along" };
const dayWords = (k) => { const d = new Date(k + "T12:00:00"); return d.toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short" }).replace(",", ""); };
function planRow(x, redraw) {
  const go = (yes) => (e) => busy(e.currentTarget, async () => { if (!(await plans.answer(x.id, yes, "bell"))) note(SAY.offline); redraw && redraw(); });
  return h("div.fr-plan", null, pic(x.by, 40), h("div.fr-plan-col", null,
    h("span.fr-plan-text", null, h("b", null, shown(x.by)), ` invited you to ${PLAN_NAMES[x.card] || "a plan"} · ${dayWords(x.day)}`),
    x.note ? h("span.fr-plan-note", null, `“${x.note}”`) : null,
    h("span.fr-plan-btns", null, small("I'm in", go(true), "main"), small("Not this time", go(false)))));
}
function requestRow(p) {
  const yes = small("Accept", (e) => busy(e.currentTarget, () => answer(p, true)), "main"), no = small("Not now", (e) => busy(e.currentTarget, () => answer(p, false)));
  return row(p, [no, yes]);
}
async function answer(p, yes) {
  const r = await account.call("/a/f/answer", { username: p.username, yes });
  if (!r.ok) return note(say(r));
  log("friend", yes ? "accept" : "decline");
  await again();
}

// The first time: Friends is for adults (alex 2026-11-20). One tick, kept with the account.
function adultGate() {
  let ticked = false;
  const box = h("span.fr-check", { "aria-hidden": "true" });
  const tick = h("button.fr-tick", { type: "button", role: "checkbox", "aria-checked": "false" }, box, h("span", null, "I'm 18 or over"));
  const go = h("button.btn-main.fr-main", { type: "button", "aria-disabled": "true" }, "Continue");
  tick.addEventListener("click", () => { ticked = !ticked; tick.setAttribute("aria-checked", String(ticked)); box.replaceChildren(...(ticked ? [ICON.tick()] : [])); go.setAttribute("aria-disabled", String(!ticked)); });
  go.addEventListener("click", () => {
    if (!ticked) return;
    busy(go, async () => {
      const r = await account.call("/a/f/profile", { adult: true });
      if (!r.ok) return note(say(r));
      log("friends_adult", 1);
      await again();
    });
  });
  return h("div.tab-empty", null, faces(),
    h("h2", null, "Friends, gently"),
    h("p", null, "Add a few friends, see the moments they choose to share, and cheer each other on. Nothing is ever shared unless you choose to."),
    h("p", null, "Friends on Daydeck are for people 18 and over."),
    tick,
    h("p.tab-note", null, "By continuing, you agree to the ", h("a.fr-link", { href: "guidelines.html" }, "Friends guidelines"), "."),
    go);
}

// A short line that floats up and fades, for things that went wrong or "Link copied".
export function note(text) {
  document.querySelector(".fr-toast")?.remove();
  const t = h("div.fr-toast", { role: "status" }, text);
  document.body.append(t);
  setTimeout(() => t.classList.add("out"), 2800);
  setTimeout(() => t.remove(), 3300);
}

// ---------------- Invite link ----------------
// Daydeck.day/?add=…: lasts 14 days and works for a few friends; kept so sharing twice sends the same link.
export const SHARE_TEXT = "I've been using Daydeck for calmer days. Join with my link and you'll get 3 free card designs after your first card.";
export async function invite(btn) {
  return busy(btn, async () => {
    const u = (account.user() || {}).username;
    let inv = local.inv;
    if (!inv || inv.u !== u || inv.until - Date.now() < 2 * 86400000) {
      const r = await account.call("/a/f/invite", {});
      if (!r.ok) return note(say(r));
      inv = local.inv = { u, t: r.t, until: r.until }; keep();
    }
    const url = location.origin + "/?add=" + inv.t;
    log("friend", "invite");
    if (navigator.share) {
      // The person getting it hasn't seen a box yet, so it says card designs (alex 2026-11-29).
      try { await navigator.share({ title: "Daydeck", text: SHARE_TEXT, url }); } catch { /* they changed their mind */ }
      return;
    }
    try { await navigator.clipboard.writeText(url); note("Link copied. Send it to a friend."); } catch { note(url); }
  });
}

// ---------------- Full-screen pages (Add friends, a profile, Edit, Privacy, Blocked) ----------------
const pages = [];
export function page(title, build, { right, label, x } = {}) {
  const el = h("div.fr-page", { role: "dialog", "aria-modal": "true", "aria-label": label || title });
  const close = () => {
    const i = pages.indexOf(p); if (i < 0) return;
    pages.splice(i, 1); el.classList.remove("open");
    if (!pages.length) document.body.classList.remove("in-fpage");
    setTimeout(() => el.remove(), reduceMotion() ? 0 : 420);
  };
  const scroll = h("div.fr-scroll");
  const p = { el, close, refresh: null };
  const draw = () => {
    const top = scroll.scrollTop;
    scroll.replaceChildren(h("div.fr-page-in", null,
      h("div.fr-page-head", null, x ? roundBtn("close", "Close", close) : roundBtn("back", "Back", close), h("h1.fr-page-title", { tabindex: "-1" }, title), right ? right() : h("span.fr-head-gap")),
      build(draw, close)));
    scroll.scrollTop = top;
  };
  p.refresh = draw;
  el.append(scroll);
  el.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  draw();
  document.body.append(el);
  pages.push(p);
  document.body.classList.add("in-fpage");
  requestAnimationFrame(() => requestAnimationFrame(() => { el.classList.add("open"); el.querySelector("h1")?.focus({ preventScroll: true }); }));
  // Like iPhone apps: drag from the left edge to go back.
  let x0 = null, dx = 0;
  el.addEventListener("pointerdown", (e) => { if (e.clientX < 28 && e.pointerType !== "mouse") { x0 = e.clientX; dx = 0; el.setPointerCapture(e.pointerId); el.style.transition = "none"; } });
  el.addEventListener("pointermove", (e) => { if (x0 == null) return; dx = Math.max(0, e.clientX - x0); el.style.transform = `translateX(${dx}px)`; });
  const up = () => { if (x0 == null) return; x0 = null; el.style.transition = ""; el.style.transform = ""; if (dx > innerWidth * 0.33) close(); };
  el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  return p;
}
export const closeAll = () => [...pages].reverse().forEach((p) => p.close());

// ---------------- Add friends ----------------
// alex 2026-11-28: one rounded search box (the keyboard's Search finds them, no Find button), People you may know
// straight under it, the invite link as a plain row, and the Friend requests switch.
const cleanName = (s) => String(s || "").trim().replace(/^@/, "").toLowerCase();
const MAG = () => svg(18, [["circle", { cx: "11", cy: "11", r: "6.5" }], ["path", { d: "M16 16l4.5 4.5" }]], { "stroke-width": "2" });
export function openAdd() {
  if (!data || !data.me.adult) return;
  log("friends_add_open", 1);
  let found = null, msg = "", typed = "";
  const pg = page("Add friends", (redraw) => {
    const input = h("input.fr-field.fr-search-box", { type: "search", inputmode: "search", autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: "false", enterkeyhint: "search", maxlength: "21", placeholder: "Search by @username", "aria-label": "Search by username", value: typed });
    const look = async () => {
      typed = input.value; const n = cleanName(typed);
      if (!n) { found = null; msg = ""; return redraw(); }
      if (!/^[a-z0-9._]{3,20}$/.test(n)) { found = null; msg = "Usernames are 3 to 20 letters, numbers, full stops or underscores."; return redraw(); }
      const r = await account.call("/a/f/find?u=" + encodeURIComponent(n));
      log("friend", "find");
      if (!r.ok) { found = null; msg = say(r); }
      else if (!r.found) { found = null; msg = SAY.not_found; }
      else { found = r.person; msg = ""; }
      redraw();
    };
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); input.blur(); look(); } });
    input.addEventListener("input", () => { typed = input.value; if (!typed && (found || msg)) { found = null; msg = ""; redraw(); } });
    const result = found ? h("div.fr-found", null, row(found, stateBtn(found, redraw), found.state === "friends" ? () => openPerson(found.username) : null))
      : msg ? h("p.fr-msg", { role: "status" }, msg) : null;
    const reqs = data.asksYou.length ? h("section.fr-sec", null, h("h2.fr-sec-head", null, "Requests"), data.asksYou.map(requestRow)) : null;
    const waiting = data.asked.length ? h("section.fr-sec", null, h("h2.fr-sec-head", null, "Waiting for them"),
      data.asked.map((p) => row(p, sentBtn(p)))) : null;
    const inviteRow = h("button.fr-plain-row", { type: "button", onclick: (e) => invite(e.currentTarget) },
      h("span.fr-ico", null, ICON.link()), h("span.fr-who", null, h("span.fr-name", null, "Invite friends to Daydeck"), h("span.fr-handle", null, "You both get a friend box when they do their first card")), h("span.set-chev", { "aria-hidden": "true" }, "›"));
    return h("div.fr-stack", null,
      h("label.fr-search-wrap", null, h("span.fr-search-ico", { "aria-hidden": "true" }, MAG()), input), result, reqs,
      suggestions("add", () => pg && pg.refresh()), waiting, inviteRow,
      switchRow("Friend requests", "Let anyone with your username send a request.", !data.me.closed, async (on) => {
        const r = await account.call("/a/f/profile", { closed: !on }); if (!r.ok) { note(say(r)); return false; }
        data.me.closed = !on; log("friend_set", { requests: on ? 1 : 0 }); return true;
      }));
  });
  loadSuggest().then(() => pg.refresh());
}

// ---------------- People you may know (alex 2026-11-28) ----------------
// Someone nobody invited, with no friends yet, sees only alex, with "Made Daydeck. Let's cheer each other on :)".
// Everyone else sees friends of friends, grouped by how many friends they share, most first. Add sends a request
// (the button then says "Sent", and tapping it takes it back); × hides that person for good, and nobody is told.
// Shown on Add friends, and on the Friends tab while it has no friends yet.
const MAKER_LINE = "Made Daydeck. Let's cheer each other on :)";
let suggest = null, suggestAt = 0;
const sent = new Set();    // asked from this list this visit, so the row stays put and says Sent
async function loadSuggest(force) {
  if (!force && suggest && Date.now() - suggestAt < 60000) return suggest;
  const r = await account.call("/a/f/suggest");
  if (r.ok && Array.isArray(r.people)) { suggest = r.people; suggestAt = Date.now(); }
  return suggest;
}
const smallPill = (text, onclick, kind) => h(`button.fr-pill${kind ? "." + kind : ""}`, { type: "button", onclick }, text);
const hideX = (onclick) => h("button.fr-x", { type: "button", "aria-label": "Don't suggest them", onclick },
  svg(14, [["path", { d: "M6 6l12 12M18 6L6 18" }]], { "stroke-width": "2.2" }));
function suggestions(where, redraw) {
  if (!suggest || !suggest.length) return null;
  if (!suggestions.logged || suggestions.logged !== where + suggest.length) { suggestions.logged = where + suggest.length; log("pymk_seen", { w: where, n: suggest.length, m: suggest[0].maker ? 1 : 0 }); }
  const groups = [];
  for (const p of suggest) {
    const k = p.maker ? 0 : p.commonN;
    if (!groups.length || groups[groups.length - 1].k !== k) groups.push({ k, people: [] });
    groups[groups.length - 1].people.push(p);
  }
  const many = groups.length > 1 || (groups[0] && groups[0].k > 1);
  const one = (p) => {
    const asked = sent.has(p.username);
    const btn = asked ? sentBtn(p, () => { sent.delete(p.username); redraw(); })
      : smallPill("Add", (e) => busy(e.currentTarget, async () => {
        const r = await account.call("/a/f/ask", { username: p.username });
        if (!r.ok) return note(say(r));
        log("pymk_add", { m: p.maker ? 1 : 0, n: p.commonN || 0 });
        sent.add(p.username); await load(); redraw();
      }), "main");
    const x = hideX(() => {
      suggest = suggest.filter((q) => q !== p); redraw();
      log("pymk_hide", { m: p.maker ? 1 : 0, n: p.commonN || 0 });
      account.call("/a/f/nosuggest", { username: p.username });
    });
    const who = h("div.fr-who", null, h("span.fr-name", null, shown(p)), h("span.fr-handle", null, "@" + p.username),
      p.maker ? h("span.fr-maker", null, MAKER_LINE) : commonSmall(p));
    return h("div.fr-row.fr-sugg", null, h("div.fr-open", null, pic(p, 48), who), h("div.fr-right", null, btn, x));
  };
  return h("section.fr-sec.fr-pymk", null, h("h2.fr-sec-head", null, "People you may know"),
    groups.map((g) => [many && g.k ? h("h3.fr-pymk-group", null, `${g.k} ${g.k === 1 ? "friend" : "friends"} in common`) : null, g.people.map(one)]));
}
// Dev tools (alex 2026-12-01): who a brand-new person nobody invited would be suggested, from the real service
// (GET /a/f/suggest-new, dev accounts only), so alex can check from a dev account that already has friends. Add and ×
// are shown greyed and do nothing. When nobody would be suggested, it says why.
const NEW_WHY = {
  missing: (n) => `Nobody. There's no @${n} account, so someone new isn't suggested anyone. If the username changed, it needs changing in the code too.`,
  adult: (n) => `Nobody. You (@${n}) wouldn't be suggested because your account hasn't ticked "I'm 18 or over". Open Friends on your account to tick it.`,
  closed: (n) => `Nobody. You (@${n}) wouldn't be suggested because your friend requests are off. Turn them on in Add friends → Friend requests.`,
  hide: (n) => `Nobody. You (@${n}) wouldn't be suggested because "Show my friends" is off. Turn it on in Settings → Friends → Privacy.`,
};
export async function previewNew() {
  const r = await account.call("/a/f/suggest-new");
  if (!r.ok) return note(say(r));
  const off = (el) => { el.disabled = true; el.setAttribute("aria-disabled", "true"); return el; };
  page("As someone new", () => h("div.fr-stack", null,
    h("p.fr-dev-note", null, "Preview from Dev tools. This is what someone new sees on Add friends and the empty Friends tab. Add and × do nothing here."),
    h("section.fr-sec.fr-pymk", null, h("h2.fr-sec-head", null, "People you may know"),
      r.people.length ? r.people.map((p) => h("div.fr-row.fr-sugg.fr-preview", null,
        h("div.fr-open", null, pic(p, 48), h("div.fr-who", null, h("span.fr-name", null, shown(p)), h("span.fr-handle", null, "@" + p.username),
          p.maker ? h("span.fr-maker", null, MAKER_LINE) : commonSmall(p))),
        h("div.fr-right", null, off(smallPill("Add", null, "main")), off(hideX(null)))))
        : h("p.fr-msg", { role: "status" }, (NEW_WHY[r.why] || NEW_WHY.missing)(r.maker || "alex")))));
}
// "Sent" (alex 2026-11-28, replacing "Asked"): a request is waiting. Tapping it offers to take it back.
function sentBtn(p, after) {
  return smallPill("Sent", (e) => takeBack(e.currentTarget, p, after), "soft");
}
// The button beside someone you looked up, by where things stand between you.
function stateBtn(p, redraw) {
  if (p.state === "you") return h("span.fr-chip", null, "That's you");
  if (p.state === "friends") return h("span.fr-chip", null, "Friends");
  if (p.state === "asked") return sentBtn(p, () => { p.state = "none"; redraw(); });
  if (p.state === "asks_you") return smallPill("Accept", (e) => busy(e.currentTarget, async () => { await answer(p, true); p.state = "friends"; redraw(); }), "main");
  if (p.closed) return h("span.fr-chip.two", null, "Not taking requests");   // two short lines, so it keeps the button size
  return smallPill("Add", (e) => busy(e.currentTarget, async () => {
    const r = await account.call("/a/f/ask", { username: p.username });
    if (!r.ok) return note(say(r));
    log("friend", r.state === "friends" ? "accept" : "ask");
    p.state = r.state; await load(); redraw();
  }), "main");
}
function takeBack(btn, p, after) {
  openSheet((panel, close) => {
    panel.append(h("h2", null, `Take back your request to ${shown(p)}?`),
      h("p.fr-sheet-text", null, "They won't be told."),
      h("button.btn-main.fr-main", { type: "button", onclick: () => busy(btn, async () => { close("done"); const r = await account.call("/a/f/cancel", { username: p.username }); if (!r.ok) return note(say(r)); log("friend", "cancel"); if (after) after(); await again(); }) }, "Take it back"),
      h("button.btn-quiet", { type: "button", onclick: () => close("cancel") }, "Keep it"));
  }, { label: "Take back request" });
}
function switchRow(label, sub, on, change) {
  const sw = h("button.switch", { type: "button", role: "switch", "aria-checked": String(on), "aria-label": label });
  sw.addEventListener("click", async () => {
    const next = sw.getAttribute("aria-checked") !== "true";
    sw.setAttribute("aria-checked", String(next)); sw.disabled = true;
    const ok = await change(next);
    sw.disabled = false;
    if (!ok) sw.setAttribute("aria-checked", String(!next));
  });
  return h("div.fr-switch", null, h("div.fr-who", null, h("span.fr-label", null, label), h("span.fr-handle", null, sub)), sw);
}

// ---------------- A friend's profile ----------------
export function openPerson(username) {
  let person = null, err = "", list = null;
  const pg = page("", (redraw, close) => {
    if (err) return h("p.fr-msg", null, err);
    if (!person) return h("div.tab-empty", null, h("span.fr-ring", { role: "status", "aria-label": "Loading" }));
    return profileBody(person, false, close, person.state === "friends" || person.maker ? list : []);
  }, { label: "Profile", right: () => person && (person.state === "friends" || person.maker) ? iconBtn(ICON.more, "More", () => more(person, pg)) : h("span.fr-head-gap") });
  account.call("/a/f/person?u=" + encodeURIComponent(username)).then((r) => {
    if (r.ok) { person = r.person; log("friend_profile", person.state === "friends" ? 1 : 0); } else err = r.error === "not_found" ? "This person isn't on Daydeck any more." : say(r);
    pg.refresh();
    // alex's profile (alex 2026-12-04): anyone sees the moments alex shared with everyone.
    if (r.ok && (person.state === "friends" || person.maker)) moments.loadOf(username).then((m) => { list = m || []; pg.refresh(); });
  });
}
// The top of a profile, yours (You tab) or a friend's: picture, name, @username · friends, This season, moments.
function profileBody(p, isMe, close, list) {
  const mine = isMe;
  const count = p.friends != null;
  const kids = [
    h("div.fr-prof-top", null, mine ? h("button.you-pic", { type: "button", "aria-label": "Change your picture", onclick: () => account.choosePicture(again) }, account.picture(88)) : pic(p, 88),
      h("div.fr-who", null, h("span.fr-prof-name", null, shown(p)), h("span.fr-handle.big", null, "@" + p.username, count ? [" · ", mine && data && data.friends.length
        // Your own friends count opens your friends list, with search (alex 2026-11-21).
        ? h("button.fr-count", { type: "button", onclick: openFriendsList, "aria-label": `${p.friends} ${p.friends === 1 ? "friend" : "friends"}. See your friends` }, h("b", null, String(p.friends)), p.friends === 1 ? " friend" : " friends")
        : h("span", null, h("b", null, String(p.friends)), p.friends === 1 ? " friend" : " friends")] : null))),
    mine ? null : commonLine(p),
    p.season ? h("p.fr-season", null, h("span.fr-dim", null, "This season · "), p.season) : null,
  ];
  const loading = () => h("div.tab-empty.small", null, h("span.fr-ring", { role: "status", "aria-label": "Loading" }));
  if (!mine && p.state !== "friends") {
    kids.push(h("div.fr-prof-btns", null, stateBtn(p, () => { close(); openPerson(p.username); })));
    if (p.maker) {
      // Not a friend of alex's: just the moments alex shared with everyone.
      kids.push(h("h2.fr-sec-head.big", null, "Shared with everyone"));
      const g = list && moments.grid(list, p);
      kids.push(g || (list ? h("p.fr-note.left", null, "Nothing shared yet. When they share a moment, it'll show here.") : loading()));
    }
    return h("div.fr-prof", null, kids);
  }
  const first = (p.name || "").split(" ")[0] || "@" + p.username;
  if (mine && data && data.me.maker && makerTabs()) {
    // alex's own account (alex 2026-12-04): two tabs, Personal (friends only) and Everyone. Only alex sees them
    // (alex 2026-12-05); alex's friends get the usual profile with just the friends-only moments, below.
    const tab = (v, label) => h("button", { type: "button", role: "tab", "aria-selected": String(profTab === v), onclick: () => { if (profTab === v) return; profTab = v; log("prof_tab", v === "all" ? 1 : 0); redrawYou(); pages.forEach((x) => x.refresh && x.refresh()); } }, label);
    kids.push(h("div.seg.fr-prof-tabs", { role: "tablist", "aria-label": "Moments" }, tab("personal", "Personal"), tab("all", "Everyone")));
    const part = list && list.filter((m) => (m.aud === "all") === (profTab === "all"));
    const g = part && moments.grid(part, { ...p, mine });
    if (g) kids.push(g);
    else if (part) kids.push(h("p.fr-note.left", null, profTab === "all"
      ? (mine ? "Moments you share with everyone will show here. Everyone on Daydeck sees them." : "Nothing shared with everyone yet.")
      : (mine ? "Moments you share with friends will show here." : "Nothing shared yet. When they share a moment, it'll show here.")));
    else kids.push(loading());
    return h("div.fr-prof", null, kids);
  }
  kids.push(h("h2.fr-sec-head.big", null, mine ? "What you've shared" : `${first}'s moments`));
  if (!mine && p.maker && list) list = list.filter((m) => m.aud !== "all");   // alex's friends: Personal only (alex 2026-12-05)
  const g = list && moments.grid(list, { ...p, mine });
  if (g) kids.push(g);
  else if (list) kids.push(h("p.fr-note.left", null, mine ? "Moments you share with friends will show here." : "Nothing shared yet. When they share a moment, it'll show here."));
  else kids.push(loading());
  return h("div.fr-prof", null, kids);
}
// Which tab alex's profile shows (Personal or Everyone), kept while the app is open.
let profTab = "personal";
// The ••• menu: hide their moments, remove friend, report, block (all quiet).
function more(p, pg) {
  openSheet((panel, close) => {
    panel.append(...[h("h2", null, shown(p)),
      h("button.btn-soft.fr-sheet-btn", { type: "button", onclick: async () => {
        close("pick");
        const r = await account.call("/a/f/hide", { username: p.username, undo: !!p.hidden });
        if (!r.ok) return note(say(r));
        log(p.hidden ? "unhide" : "hide", 1); p.hidden = !p.hidden; moments.resetFeed(); again();
        note(p.hidden ? `You won't see ${shown(p)}'s moments in your feed. They aren't told.` : `${shown(p)}'s moments are back in your feed.`);
      } }, p.hidden ? "Show their moments" : "Hide their moments"),
      p.state === "friends" ? h("button.btn-soft.fr-sheet-btn.danger", { type: "button", onclick: () => { close("pick"); setTimeout(() => sure(p, "remove", pg), 300); } }, "Remove friend") : null,
      h("button.btn-soft.fr-sheet-btn", { type: "button", onclick: () => { close("pick"); setTimeout(() => openReport({ person: p, pg }), 300); } }, `Report @${p.username}`),
      h("button.btn-soft.fr-sheet-btn.danger", { type: "button", onclick: () => { close("pick"); setTimeout(() => sure(p, "block", pg), 300); } }, `Block @${p.username}`),
      h("button.btn-quiet", { type: "button", onclick: () => close("cancel") }, "Cancel")].filter(Boolean));
  }, { label: "More" });
}
function sure(p, what, pg) {
  const words = what === "remove"
    ? [`Remove ${shown(p)}?`, "They won't be told. You'll stop seeing each other's moments.", "Remove"]
    : [`Block @${p.username}?`, "They won't be told. They won't be able to find you or send you a request, and you'll stop seeing each other.", "Block"];
  openSheet((panel, close) => {
    const go = h("button.btn-main.fr-main", { type: "button" }, words[2]);
    go.addEventListener("click", () => busy(go, async () => {
      const r = await account.call(what === "remove" ? "/a/f/remove" : "/a/f/block", { username: p.username });
      if (!r.ok) return note(say(r));
      log("friend", what); close("done"); pg.close(); await again();
      note(what === "remove" ? `${shown(p)} removed.` : `@${p.username} blocked.`);
    }));
    panel.append(h("h2", null, words[0]), h("p.fr-sheet-text", null, words[1]), go, h("button.btn-quiet", { type: "button", onclick: () => close("cancel") }, "Cancel"));
  }, { label: words[0] });
}

// ---------------- Report (step 5) ----------------
// A moment ({ moment }), a comment ({ comment }, 2026-11-26) or a person ({ person }). Pick why, add a few words if you like, send. They're never told who.
// Then: thanks, and the choice to also hide their moments or block them. "They might not be safe" also shows how to
// get help now (000, Lifeline), since that report is about worry for someone, not about rules.
const WHY = [["hurtful", "Hurtful, bullying or hateful"], ["sexual", "Sexual or violent"], ["risk", "They might not be safe"], ["spam", "Spam or a fake account"], ["else", "Something else"]];
export function openReport({ moment, comment, person, plan, pg }) {
  const kind = comment ? "comment" : moment ? "moment" : plan ? "invite" : "person";
  const who = comment ? comment.by : moment ? moment.by : plan ? plan.by : person, title = comment ? "Report this comment" : moment ? "Report this moment" : plan ? "Report this invite" : `Report @${who.username}`;
  log("report_open", kind);
  openSheet((panel, close) => {
    const step1 = () => panel.replaceChildren(h("span.grabber", { "aria-hidden": "true" }), h("h2", null, title),
      h("p.fr-sheet-text", null, `Why are you reporting it? ${shown(who)} won't know it was you.`),
      h("div.fr-why", { role: "list" }, WHY.map(([k, label]) => h("button.fr-why-row", { type: "button", role: "listitem", onclick: () => step2(k, label) }, h("span", null, label), h("span.set-chev", { "aria-hidden": "true" }, "›")))),
      h("a.fr-link.fr-guide", { href: "guidelines.html" }, "Read the Friends guidelines"),
      h("button.btn-quiet", { type: "button", onclick: () => close("cancel") }, "Cancel"));
    const step2 = (k, label) => {
      const note = h("textarea.fr-field.mo-cap", { maxlength: "300", rows: "3", placeholder: "Anything else we should know? (optional)", "aria-label": "Anything else we should know?" });
      const send = h("button.btn-main.fr-main", { type: "button" }, "Send report");
      send.addEventListener("click", () => busy(send, async () => {
        const r = await account.call("/a/f/report", comment ? { comment: comment.id, why: k, note: note.value } : moment ? { moment: moment.id, why: k, note: note.value } : plan ? { plan: plan.id, why: k, note: note.value } : { username: who.username, why: k, note: note.value });
        if (!r.ok) return friendsNote(r);
        log("report", { kind, why: WHY.findIndex((w) => w[0] === k) });
        step3(k);
      }));
      panel.replaceChildren(h("span.grabber", { "aria-hidden": "true" }), h("h2", null, label), note, send, h("button.btn-quiet", { type: "button", onclick: step1 }, "Back"));
    };
    const step3 = (k) => {
      const kids = [h("span.grabber", { "aria-hidden": "true" }), h("h2", null, "Thanks for telling us"),
        h("p.fr-sheet-text", null, `Daydeck will look at it soon. ${shown(who)} won't know it was you.`)];
      if (k === "risk") kids.push(h("div.fr-lock.fr-help", null, h("span", null, "If they're in danger right now, call 000. Lifeline can help you work out what to say to them."),
        h("div.fr-help-btns", null, h("a.btn-soft", { href: "tel:000" }, "Call 000"), h("a.btn-soft", { href: "tel:131114" }, "Lifeline 13 11 14"))));
      const fd = data && data.friends.find((f) => f.username === who.username);
      if (fd) kids.push(h("button.btn-soft.fr-sheet-btn", { type: "button", onclick: async () => {
        const r = await account.call("/a/f/hide", { username: who.username }); if (!r.ok) return friendsNote(r);
        log("hide", 1); moments.resetFeed(); close("done"); again(); note(`You won't see ${shown(who)}'s moments in your feed.`);
      } }, `Also hide ${shown(who)}'s moments`));
      kids.push(h("button.btn-soft.fr-sheet-btn.danger", { type: "button", onclick: () => { close("done"); setTimeout(() => sure(who, "block", pg || { close: () => {} }), 300); } }, `Also block @${who.username}`),
        h("button.btn-main.fr-main", { type: "button", onclick: () => close("done") }, "Done"));
      panel.replaceChildren(...kids);
    };
    step1();
  }, { label: title });
}
const friendsNote = (r) => note(say(r));

// ---------------- Your friends: A to Z, with search ----------------
// From the friends count on You. Only you see this list; friends only ever see the count (unless it's hidden).
export function openFriendsList() {
  if (!data) return;
  let q = "";
  log("friends_list", 1);
  const fold = (x) => String(x || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  page("Your friends", () => {
    const list = h("div.fr-list");
    const fill = () => {
      const f = fold(q.trim().replace(/^@/, ""));
      const shownList = data.friends.filter((p) => !f || fold(p.name).split(/\s+/).some((w) => w.startsWith(f)) || fold(p.name).startsWith(f) || p.username.toLowerCase().startsWith(f));
      list.replaceChildren(...(shownList.length ? shownList.map((p) => row(p, h("span.set-chev", { "aria-hidden": "true" }, "›"), () => openPerson(p.username)))
        : [h("p.fr-note.left", null, `No friends called “${q.trim()}”.`)]));
    };
    const box = h("input.fr-field.fr-search-box", { type: "search", inputmode: "search", autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: "false", enterkeyhint: "search", placeholder: "Search your friends", "aria-label": "Search your friends", value: q });
    box.addEventListener("input", () => { q = box.value; fill(); });
    fill();
    const n = data.friends.length;
    return h("div.fr-stack", null,
      h("label.fr-search-wrap", null, h("span.fr-search-ico", { "aria-hidden": "true" }, svg(18, [["circle", { cx: "11", cy: "11", r: "6.5" }], ["path", { d: "M16 16l4.5 4.5" }]], { "stroke-width": "2" })), box),
      h("p.fr-field-note", null, `${n} ${n === 1 ? "friend" : "friends"}, A to Z. Only you see this list.`),
      list);
  }, { label: "Your friends", right: () => iconBtn(ICON.add, "Add friends", openAdd) });
}

// ---------------- You: your own profile ----------------
// What the You tab shows under the title, once signed in. Friends not open yet: just your picture and @username.
export function youTop(friendsOpen) {
  const u = account.user();
  if (!u) return null;
  if (!data && !loading && !problem) again();
  const me = data ? data.me : { username: u.username, name: "", season: "", friends: null };
  // Your own friends count always shows to you; "Show my friends" only hides it from others.
  const p = { ...me, username: u.username, friends: friendsOpen && data ? me.friends : null };
  if (data && data.me.adult && mine == null) moments.loadOf(u.username).then((m) => { if (m) { mine = m; redrawYou(); } });
  const top = profileBody({ ...p, state: "you" }, true, () => {}, data && data.me.adult ? mine : []);
  const btns = h("div.fr-prof-btns", null,
    h("button.btn-main.soft", { type: "button", onclick: openEdit }, "Edit"),
    friendsOpen && data && data.me.adult ? h("button.btn-main.soft", { type: "button", onclick: openAdd }, ICON.add(), "Add friends") : null);
  // Put the buttons after "This season", before what you've shared. On alex's own profile that's the Personal and
  // Everyone tabs (alex 2026-12-05: the buttons had dropped to the bottom, under the grid and behind the pill).
  const head = top.querySelector(".fr-prof-tabs, .fr-sec-head");
  top.insertBefore(btns, head);
  return top;
}
export function openEdit() {
  const u = account.user(); if (!u) return;
  const me = data ? data.me : { name: "", season: "" };
  let saving = false;
  page("Edit profile", (redraw, close) => {
    const picBtn = h("button.you-pic.fr-edit-pic", { type: "button", "aria-label": "Change your picture", onclick: () => account.choosePicture(() => { redraw(); again(); }) }, account.picture(96));
    const name = h("input.fr-field", { type: "text", maxlength: "30", autocomplete: "nickname", placeholder: u.username, "aria-label": "Name", value: me.name || "" });
    const season = h("input.fr-field", { type: "text", maxlength: "60", autocomplete: "off", placeholder: "Getting through exams gently", "aria-label": "This season", value: me.season || "" });
    const msg = h("p.fr-msg", { role: "status" });
    const save = h("button.btn-main.fr-main", { type: "button" }, "Save");
    save.addEventListener("click", () => {
      if (saving) return; saving = true;
      busy(save, async () => {
        const r = await account.call("/a/f/profile", { name: name.value, season: season.value });
        saving = false;
        if (!r.ok) { msg.textContent = say(r); return; }
        log("profile", { name: name.value.trim() ? 1 : 0, season: season.value.trim() ? 1 : 0 });   // whether they're filled in, never the words
        close(); await again();
      });
    });
    return h("div.fr-stack", null,
      h("div.fr-edit-top", null, picBtn, h("button.btn-text", { type: "button", onclick: () => picBtn.click() }, "Change picture")),
      h("label.fr-field-label", null, h("span", null, "Name"), name),
      h("p.fr-field-note", null, "Doesn't have to be your real name. Leave it empty to show @" + u.username + "."),
      h("label.fr-field-label", null, h("span", null, "This season"), season),
      h("p.fr-field-note", null, "A line about what you're focusing on lately. Only friends see it."),
      msg, save);
  }, { label: "Edit profile" });
}

// ---------------- Privacy (Settings → Privacy, once Friends is open) ----------------
export function openPrivacy() {
  if (!account.signedIn()) return;
  const go = () => page("Privacy", (redraw) => {
    if (!data) return h("p.fr-msg", null, SAY.offline);
    const blocked = data.blocked.length;
    return h("div.fr-stack", null,
      h("div.fr-lock", null, ICON.lock(), h("span", null, "Only your friends can see you on Daydeck, and only the moments you choose to share.")),
      h("div.fr-group", null,
        switchRow("Share my mood", "Start each share with how the day felt. You can still turn it off each time.", moments.moodOn(), async (on) => { moments.setMood(on); log("friend_set", { mood: on ? 1 : 0 }); return true; }),
        switchRow("Show my friends", "Your friends count, and you as a friend in common. Off: neither shows, to anyone.", !data.me.hide, async (on) => {
          const r = await account.call("/a/f/profile", { hide: !on }); if (!r.ok) { note(say(r)); return false; }
          data.me.hide = !on; log("friend_set", { count: on ? 1 : 0 }); redrawYou(); return true;
        }),
        switchRow("Friend requests", "Let anyone with your username send a request.", !data.me.closed, async (on) => {
          const r = await account.call("/a/f/profile", { closed: !on }); if (!r.ok) { note(say(r)); return false; }
          data.me.closed = !on; log("friend_set", { requests: on ? 1 : 0 }); return true;
        }),
        h("button.fr-link-row", { type: "button", onclick: () => openBlocked(redraw) }, h("span.fr-label", null, "Blocked people"), h("span.set-value", null, blocked ? String(blocked) : "None"), h("span.set-chev", { "aria-hidden": "true" }, "›"))));
  });
  if (data) go(); else load().then(go);
}
function openBlocked(back) {
  page("Blocked people", () => {
    if (!data.blocked.length) return h("p.fr-note.left", null, "Nobody. If you block someone, they'll show here and you can unblock them.");
    return h("div.fr-stack", null, data.blocked.map((p) => h("div.fr-row", null, h("span.fr-name", null, "@" + p.username),
      small("Unblock", (e) => busy(e.currentTarget, async () => {
        const r = await account.call("/a/f/block", { username: p.username, undo: true }); if (!r.ok) return note(say(r));
        log("friend", "unblock"); await again(); back();
      })))),
    h("p.fr-foot", null, "They won't be told. Unblocking doesn't make you friends again."));
  });
}

// Signing out or in: start fresh.
account.onAccount((what) => {
  if (what === "pic") { sendPic(); return; }
  data = null; problem = null;
  if (what === "out") { dotFn(0); closeAll(); } else { useInvite().then(() => again()); }
});
