// The stack behind today's card (alex 2026-11-27, option B on "Daydeck · Week cards and set dates on home").
// Cards that happen later (js/later.js) wait behind today's card, only their tops showing: "Date night · Sat 5 Dec",
// "Walk or jog · ●○○". Tapping a top brings that card to the front (the front card slips back, the new one comes
// forward), and today's card becomes a top itself. On a planned date that card is in front when the day opens,
// with a camera in the middle of its foot (alex 2026-11-27: just the camera, no words).
// Three cards at most (today's and two waiting, later.MAX_WAIT). The tops float too, more gently than the front card,
// with no glow (alex 2026-11-27). Switching feels like real cards, side to side: the tapped card slides out sideways from
// behind the pile and sweeps in front while the old front card tucks back into the pile, with no fading.
// A card's photos together (alex 2026-12-01): once a week card's last day is ticked, its photos sit small and
// overlapping in the foot, and "Share with friends" waits under it for the rest of that day (js/moments.js).
import { h, dayKey, addDays, reduceMotion } from "./util.js";
import * as store from "./store.js";
import * as deck from "./deck.js";
import * as photos from "./photos.js";
import * as later from "./later.js";
import { homeCard, camBtn, tickEl } from "./draw.js";
import { openSheet } from "./ui.js";
import { log } from "./tester.js";
import * as plans from "./plans.js";
import * as friends from "./friends.js";
import * as when from "./when.js";

const MAX_TOPS = 2;
let front = { day: "", f: null, picked: false, prev: undefined }, pending = null;

// Which card is in front on day k: one picked by tapping, else a date that's today, else today's card.
export function frontOf(items, k = dayKey()) {
  if (front.day !== k) front = { day: k, f: null, picked: false };
  if (front.picked) return items.some((x) => x.f === front.f) ? front.f : null;
  const t = items.find((x) => x.today);
  return t ? t.f : null;
}
// prev: the card that was in front before, so it sits right behind the new front card (a card you push back goes
// just behind the one you pulled forward, not to the back of the pile).
export function bringForward(f, prev) { front = { day: dayKey(), f, picked: true, prev }; }

const dots = (it) => h("span.st-dots", { "aria-hidden": "true" }, Array.from({ length: it.n }, (_, i) => h(`i${i < it.ticks.length ? ".on" : ""}`)));
const dot = (pillar) => h("i.st-pil", { style: { background: deck.PILLAR_COL[pillar] || "#a9a59d" }, "aria-hidden": "true" });
// A shared date (alex 2026-11-27) shows a small face before its date: the friend who invited you, or the first
// friend you invited.
const faceOf = (it) => (it.guest ? it.guest.by : it.plan && it.plan.guests.length ? it.plan.guests[0] : null);
const smallFace = (it) => { const p = faceOf(it); if (!p) return null; const el = friends.pic(p, 22); el.classList.add("st-face"); return el; };
const statusOf = (it) => (it.kind === "week" ? h("span.st-status", null, it.n > 1 ? dots(it) : it.tickedToday ? "Done" : "This week") : h("span.st-status", null, smallFace(it), it.status));
const said = (it) => (it.kind === "week" ? `${it.label}, ${it.ticks.length} of ${it.n} this week` : `${it.label}, ${it.status}`);

// The whole stack: the tops, then the card in front. today = today's card (a lifter from homeCard) or null.
export function stackEl({ items, today, todayCard, k = dayKey(), redraw, hide }) {
  let f = frontOf(items, k);
  if (f === null && !today) f = items[0].f;   // no card of today's to show: the first waiting card comes forward (a running week card sorts first)
  const tops = [];
  if (f !== null && today) tops.push({ f: null, label: "Today's card", pillar: todayCard ? (deck.card(todayCard.id) || {}).pillar : "", el: h("span.st-status", null, todayCard && (todayCard.done || todayCard.how >= 1) ? "Done" : "To do") });
  items.filter((x) => x.f !== f).forEach((x) => tops.push({ ...x, el: statusOf(x) }));
  const pi = front.prev === undefined ? -1 : tops.findIndex((t) => t.f === front.prev);
  if (pi > 0) tops.unshift(tops.splice(pi, 1)[0]);
  const shown = tops.slice(0, MAX_TOPS);
  const wrap = h("div.stack");
  const go = (to, topEl) => {
    if (wrap.dataset.busy) return; wrap.dataset.busy = "1";
    const cur = wrap.querySelector(".stack-front");
    log("stack_front", to === null ? "today" : (later.kindOf((items.find((x) => x.f === to) || {}).id) || {}).k || "?");
    if (!reduceMotion() && cur) {
      // A copy of the front card stays where it is, so it can tuck back into the pile after home redraws.
      const wr = wrap.getBoundingClientRect(), r = cur.getBoundingClientRect(), ghost = cur.cloneNode(true);
      ghost.classList.add("stack-ghost"); ghost.classList.remove("stack-front");
      ghost.style.animation = "none";   // the copy holds the angle the card had mid-sway, rather than restarting its sway
      const tilt = getComputedStyle(cur).transform;
      Object.assign(ghost.style, { left: `${r.left - wr.left}px`, top: `${r.top - wr.top}px`, width: `${r.width}px` });
      const tops = {}; wrap.querySelectorAll(".stack-top").forEach((t) => { tops[t.dataset.f] = t.getBoundingClientRect(); });
      pending = { ghost, from: topEl.getBoundingClientRect(), wasTop: wr.top, oldF: f, tops, tilt: tilt && tilt !== "none" ? tilt : "none" };
    }
    bringForward(to, f); redraw();
  };
  // Nearest the card is widest; each one further back is a little narrower, like cards in a pile.
  const topsEl = h("div.stack-tops", null, shown.slice().reverse().map((t, i, arr) => {
    const depth = arr.length - 1 - i;
    const b = h("button.stack-top", { type: "button", "data-f": t.f === null ? "today" : t.f, style: { "--d": depth }, "aria-label": `${t.f === null ? "Today's card" : said(t)}. Bring it to the front.` },
      h("span.st-name", null, dot(t.pillar), h("span.st-label", null, t.label)), t.el);
    b.addEventListener("click", () => go(t.f, b));
    return b;
  }));
  const it = f !== null ? items.find((x) => x.f === f) : null;
  const card = it ? planCard(it, { redraw, hide }) : today;
  if (!card) return null;
  card.classList.add("stack-front");
  topsEl.querySelectorAll(".stack-top").forEach((t) => { t.style.animationDelay = `-${Math.round(performance.now() % 7000)}ms`; });   // each keeps drifting in step across a redraw
  const und = it ? under(it, redraw) : null;
  wrap.append(shown.length ? topsEl : "", card, und ? h("div.stack-under", null, und) : "");
  if (pending) { const pd = pending; pending = null; requestAnimationFrame(() => swap(pd, wrap)); }
  return wrap;
}

// The switch, one move at a time like a real pile (alex 2026-11-27):
// 1. Switch: the tapped card slides out sideways from the pile and lands in front. The old front card stays still and
//    ends up hidden behind it (a copy, since home has redrawn; same size and place, so it's exactly covered).
// 2. Make room: if the back card was tapped, the middle card's top slides back into the place it left.
// 3. Rise: the old front card's top rises from behind the front card into the place right behind it.
// Nothing fades; only the warm light behind a card eases in, so it never pops on.
function swap(pd, wrap) {
  const nf = wrap.querySelector(".stack-front");
  if (!nf || !wrap.isConnected) return pd.ghost.remove();
  const wr = wrap.getBoundingClientRect(), nr = nf.getBoundingClientRect(), g = pd.ghost;
  g.style.top = `${parseFloat(g.style.top) + (pd.wasTop - wr.top)}px`;
  wrap.append(g);
  const slot = wrap.querySelector(`.stack-top[data-f="${pd.oldF === null ? "today" : pd.oldF}"]`);
  if (slot) slot.style.visibility = "hidden";
  const D1 = 360, D2 = 160, D3 = 160, ease = "cubic-bezier(.45,.05,.25,1)";
  // 1. Switch.
  const s0 = Math.min(1, pd.from.width / nr.width), dy0 = pd.from.top - nr.top, out = Math.round(nr.width * 0.6);
  nf.style.transformOrigin = "50% 50%";
  nf.style.animationDelay = `${D1 - 2750}ms`;   // its sway is level just as it lands, so there's no snap
  nf.animate([
    { transform: `translate(0px, ${dy0}px) scale(${s0})`, zIndex: 0, offset: 0 },
    { transform: `translate(${out}px, ${Math.round(dy0 * 0.35)}px) scale(${(s0 + 1) / 2}) rotate(4deg)`, zIndex: 0, offset: 0.5 },
    { transform: `translate(${out}px, ${Math.round(dy0 * 0.35)}px) scale(${(s0 + 1) / 2}) rotate(4deg)`, zIndex: 3, offset: 0.5 },
    { transform: "none", zIndex: 3, offset: 1 },
  ], { duration: D1, easing: ease, fill: "backwards" }).finished.then(() => g.remove(), () => g.remove());
  const nGlow = nf.querySelector(".glow");
  if (nGlow) nGlow.animate([{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1 }], { duration: D1 + 500, easing: "ease-out", fill: "backwards" });
  g.style.zIndex = "1";   // above the new card until it's out to the side, always below it once it's in front
  g.style.transform = pd.tilt;   // holds the angle it had mid-sway
  // 2. Make room: tops that changed place glide there once the switch is done.
  let moved = false;
  wrap.querySelectorAll(".stack-top").forEach((t) => {
    const was = pd.tops && pd.tops[t.dataset.f];
    if (!was || t === slot) return;
    const now = t.getBoundingClientRect();
    if (Math.abs(was.top - now.top) < 1 && Math.abs(was.width - now.width) < 1) return;
    moved = true;
    t.style.transformOrigin = "50% 0";
    t.animate([{ transform: `translateY(${was.top - now.top}px) scaleX(${was.width / now.width})` }, { transform: "none" }], { delay: D1, duration: D2, easing: ease, fill: "backwards" });
  });
  // 3. Rise.
  if (slot) {
    const sr = slot.getBoundingClientRect(), hide = Math.round(nr.top - sr.top + 4), at = D1 + (moved ? D2 : 0);
    slot.style.visibility = "";
    slot.animate([
      { transform: `translateY(${hide}px)`, visibility: "hidden", offset: 0 },
      { transform: `translateY(${hide}px)`, visibility: "visible", offset: at / (at + D3), easing: "cubic-bezier(.2,0,.1,1)" },
      { transform: "none", visibility: "visible", offset: 1 },
    ], { duration: at + D3, easing: "linear", fill: "backwards" });
  }
}

// One quiet line under a shared date in front (alex 2026-11-27): who's in ("With Mia", "With Mia and Josh"), who
// hasn't answered yet ("Waiting for Sam"), or for an invite, "Not this time". Nothing when it isn't shared.
const nameList = (ps) => { const n = ps.map(friends.shown); return n.length <= 2 ? n.join(" and ") : `${n[0]}, ${n[1]} and ${n.length - 2} ${n.length === 3 ? "other" : "others"}`; };
const bold = (ps) => h("b", null, nameList(ps));
// The note a friend added to their invite (alex 2026-11-29, "so I can say what it is"), in quotes. Tapping it shows it
// whole, with a quiet way to report it (typed words from someone else, like a comment).
function noteEl(it) {
  const n = it.guest && it.guest.note;
  if (!n) return null;
  return h("button.plan-note", { type: "button", onclick: (e) => { e.stopPropagation(); noteSheet(it); } }, `“${n}”`);
}
function noteSheet(it) {
  const by = it.guest.by, who = friends.shown(by);
  openSheet((panel, close) => {
    panel.append(h("div.col", { style: { gap: "8px" } }, h("h2", null, `${it.label} · ${later.shortDate(it.when)}`),
      h("p.plan-note-full", null, `“${it.guest.note}”`), h("p.sub", null, `A note from ${who}.`)),
    h("button.btn-main", { onclick: () => close("done") }, "Done"),
    h("button.btn-quiet", { onclick: () => { close("report"); friends.openReport({ plan: { id: it.guest.id, by } }); } }, "Report this invite"));
  }, { label: "Their note" });
}
// The finished card's photos, small and overlapping (up to seven). A tap changes today's, like the camera it replaces.
function minis(pics, cam) {
  const b = h("button.card-cam.card-minis", { type: "button", "aria-label": `${pics.length} photos from this card. Change today's.` }, pics.map((p) => h("span.card-mini", null, photos.img(p.pk, "thumb"))));
  const stop = (e) => e.stopPropagation();
  b.addEventListener("pointerdown", stop); b.addEventListener("touchstart", stop, { passive: true });
  b.addEventListener("click", (e) => { e.stopPropagation(); e.preventDefault(); cam(); });
  return b;
}
// "Share with friends" under a week card finished today that has photos: they go together as one moment.
function shareSet(it) {
  if (it.kind !== "week" || it.ticks.length < it.n || !it.tickedToday || !later.cardPhotos(it.f).length || !friends.canShare()) return null;
  const item = "s" + it.f.replace(/-/g, "");
  return h("button.add-photo.share-link", { type: "button", onclick: () => import("./moments.js").then((m) => m.openShare({ day: dayKey(), item, from: "week" })) },
    friends.svg(18, [["path", { d: "M12 15V4M8 8l4-4 4 4" }], ["path", { d: "M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" }]]), "Share with friends");
}
function under(it, redraw) {
  const set = shareSet(it);
  if (set) return set;
  // A week card that's today's card (alex 2026-12-01): "I'll do it at" under it, a time for today only.
  if (it.kind === "week" && !it.tickedToday && store.get().days[dayKey()]?.mood == null && later.running() && later.running().f === it.f) return when.weekLine(dayKey(), it.f, () => { import("./notify.js").then((n) => n.sync()); redraw(); });
  const note = noteEl(it);
  const body = underLine(it, redraw);
  if (!note) return body;
  return h("div.plan-under", null, note, body || "");
}
function underLine(it, redraw) {
  if (it.guest && it.ask) {
    return h("button.btn-quiet.plan-no", { type: "button", onclick: async (e) => { e.currentTarget.disabled = true; if (!(await plans.answer(it.guest.id, false))) friends.note("Couldn't reach Daydeck. Try again in a moment."); redraw(); } }, "Not this time");
  }
  const ins = it.guest ? [it.guest.by].concat(it.guest.others || []) : it.plan ? it.plan.guests.filter((g) => g.state === "in") : [];
  const asks = !it.guest && it.plan ? it.plan.guests.filter((g) => g.state !== "in") : [];
  if (!ins.length && !asks.length) return null;
  const words = [];
  if (ins.length) words.push("With ", bold(ins));
  if (asks.length) words.push(ins.length ? " · Waiting for " : "Waiting for ", bold(asks));
  return h("div.plan-with", null, friends.pic(ins[0] || asks[0], 24), h("span", null, words));
}

// A card from the stack in front: the card itself, with its own foot.
function planCard(it, { redraw, hide }) {
  const k = dayKey(), pk = it.pk;
  const cam = () => import("./camera.js").then(({ openCamera }) => openCamera(pk, { onSaved: () => { log("plan_photo", it.kind); redraw(); } }));
  let lifter = null;
  const foot = (f) => {
    if (it.guest && it.ask) {   // a friend's invite: who it's from, and "I'm in"
      const by = it.guest.by, face = friends.pic(by, 24);
      f.append(h("span.size.plan-from", null, face, h("span", null, "From ", h("b", null, friends.shown(by)))),
        h("button.did", { type: "button", onclick: async (e) => { e.stopPropagation(); e.currentTarget.disabled = true; if (!(await plans.answer(it.guest.id, true))) friends.note("Couldn't reach Daydeck. Try again in a moment."); redraw(); } }, "I'm in"));
      return;
    }
    if (it.guest && !pk) {   // a friend's date you're in: only they can change it; you can say you can't make it
      f.classList.add("mid-foot");
      f.append(h("button.did.quiet", { type: "button", onclick: (e) => { e.stopPropagation(); cantMake(it, redraw); } }, "Can't make it"));
      return;
    }
    if (it.kind === "date" && it.unset) {
      f.classList.add("mid-foot");
      f.append(h("button.did", { type: "button", onclick: (e) => { e.stopPropagation(); whenSheet(it.f, redraw, "stack"); } }, "Set the date"));
    } else if (it.kind === "date" && pk) {
      // On the date (and the day after): just the camera, in the middle; with the invite button on the left on the
      // day itself, the camera moves to the right (alex 2026-11-27).
      const inv = it.when >= k ? inviteBtn(it, redraw) : null;
      if (inv) f.append(inv, camBtn(pk, cam)); else { f.classList.add("mid-foot"); f.append(camBtn(pk, cam)); }
    } else if (it.kind === "date") {
      const inv = inviteBtn(it, redraw), change = h("button.did.quiet", { type: "button", onclick: (e) => { e.stopPropagation(); whenSheet(it.f, redraw, "stack", it.when); } }, "Change the date");
      if (inv) f.append(inv, change); else { f.classList.add("mid-foot"); f.append(change); }
    } else {
      const c = deck.card(it.id), done = it.n > 1 && it.ticks.length >= it.n, pics = done ? later.cardPhotos(it.f) : [];
      const right = h("span.foot-right", null, it.tickedToday ? (pics.length > 1 ? minis(pics, cam) : camBtn(pk, cam)) : null,
        it.tickedToday ? tickEl(c) : h("button.did", { type: "button", onclick: (e) => { e.stopPropagation(); didToday(); } }, "Did it today"));
      f.append(it.n > 1 ? h("span.st-dots.big", { "aria-label": `${it.ticks.length} of ${it.n} days` }, Array.from({ length: it.n }, (_, i) => h(`i${i < it.ticks.length ? ".on" : ""}`))) : h("span.size", null, "This week"), right);
    }
  };
  // The last tick asks how it felt, the same way "I did it" does; any other tick just fills its dot.
  const didToday = () => {
    const r = later.tick(it.f, k);
    import("./notify.js").then((n) => n.sync()).catch(() => {});   // today's week reminder isn't needed now
    if (!r.done || !lifter) return redraw();
    import("./draw.js").then(({ askFelt }) => askFelt(lifter, it.id, { mid: lifter.closest(".home-mid"), hide,
      onPick: (list) => {
        const c = store.get().days[it.f].card;
        if (list.length) { c.felt = list; c.how = deck.howFromFelt(list); deck.feltWent(it.id, list); log("card_felt", { id: deck.tid(it.id), f: list.map((w) => deck.FELT.indexOf(w)), week: 1 }); }
        store.save();
      },
      onEnd: () => redraw() }));
  };
  lifter = homeCard(it.id, { state: "up", tag: it.kind === "week" ? (it.n > 1 ? `${it.ticks.length} of ${it.n} days` : "This week") : it.unset ? "No date yet" : it.ask ? later.shortDate(it.when) : it.status, foot });
  return lifter;
}

// Inviting friends after the date is set (alex 2026-11-27, "after the fact"): a round button in your own date card's
// foot, any time up to and on the date, once Friends is ready (signed in, 18+ ticked, friends to ask).
const ADD_ICON = () => friends.svg(22, [["circle", { cx: "10", cy: "8.5", r: "3.4" }], ["path", { d: "M3.5 19.5c.8-3.3 3.4-5.2 6.5-5.2s5.7 1.9 6.5 5.2" }], ["path", { d: "M18.5 7.5v6M15.5 10.5h6" }]], { width: "55%", height: "55%" });
function inviteBtn(it, redraw) {
  if (it.guest || !it.when || it.unset || !friends.canShare()) return null;
  const b = h("button.card-cam.plan-add", { type: "button", "aria-label": it.plan && it.plan.guests.length ? "Invite more friends" : "Invite friends" }, ADD_ICON());
  const stop = (e) => e.stopPropagation();
  b.addEventListener("pointerdown", stop); b.addEventListener("touchstart", stop, { passive: true });
  b.addEventListener("click", (e) => { e.stopPropagation(); e.preventDefault(); inviteSheet(it.f, redraw, "stack"); });
  return b;
}
// "Invite friends": just the row of friends for a date already set. Those already invited show ticked; untick
// someone to take them off (told only if they'd said "I'm in", as when the date is called off for them).
export function inviteSheet(f, done, from = "stack", logged = false) {
  const c = (store.get().days[f] || {}).card, kd = c && later.kindOf(c.id);
  if (!c || !c.when || !kd || kd.k !== "date") return;
  const plan = plans.mineById(c.plan), before = plan ? plan.guests.map((g) => g.username) : [];
  let guests = before.slice();
  if (!logged) log("plan_invite_open", from === "days" ? 1 : 0);
  openSheet((panel, close) => {
    const d = friends.loaded(), nm = (u) => { const p = d && d.friends.find((x) => x.username === u); return p ? friends.shown(p) : u; };
    const btn = h("button.btn-main", { disabled: true, onclick: async () => {
      btn.disabled = true;
      if (await plans.save(f, guests, noteIn.value)) close("done");
      else { btn.disabled = false; friends.note("Couldn't send the invite. Check your connection and try again."); }
    } }, "Invite");
    const oldNote = plan ? plan.note || "" : "";
    const fresh = () => {
      const add = guests.filter((u) => !before.includes(u)), gone = before.some((u) => !guests.includes(u));
      noteIn.hidden = !guests.length;
      btn.disabled = !add.length && !gone && noteIn.value.trim() === oldNote;
      btn.textContent = add.length === 1 ? `Invite ${nm(add[0])}` : add.length > 1 ? `Invite ${add.length} friends` : "Save";
    };
    const noteIn = noteField(oldNote, () => fresh());
    const row = friendRow(before, (list) => { guests = list; fresh(); }, { head: false });
    panel.append(h("div.col", { style: { gap: "4px" } }, h("h2", null, "Invite friends"),
      h("p.sub", null, `${kd.l} · ${later.shortDate(c.when)}. They'll get an invite. It lands on their home if they say yes.`)), row || "", noteIn, btn);
    fresh();
  }, { label: "Invite friends", onClose: () => done && done() });
}

// Who you've invited, under today's card (alex 2026-11-30: "it should show invited with their face", and it stays):
// their faces and "Invited Mia", "Mia's in · Invited Josh", all day, also once the day is ended. Tapping it invites
// more (onTap). Nothing when today's card isn't shared.
export function invitedLine(k, onTap) {
  const c = (store.get().days[k] || {}).card, plan = c && c.plan && plans.mineById(c.plan);
  if (!plan || !plan.guests.length) return null;
  const ins = plan.guests.filter((g) => g.state === "in"), asks = plan.guests.filter((g) => g.state !== "in");
  const words = [];
  if (ins.length) words.push(bold(ins), ins.length === 1 ? "'s in" : " are in");
  if (asks.length) words.push(ins.length ? " · Invited " : "Invited ", bold(asks));
  const faces = h("span.inv-faces", { "aria-hidden": "true" }, ...ins.concat(asks).slice(0, 3).map((p) => friends.pic(p, 26)));
  return h("button.pal-row.invited-row", { type: "button", onclick: () => { log("plan_invite_open", 2); onTap && onTap(); } }, faces, h("span", null, words));
}

// "Can't make it" on a friend's date you said yes to: asks first, since the friend is told.
function cantMake(it, redraw) {
  const who = friends.shown(it.guest.by);
  openSheet((panel, close) => {
    panel.append(h("div.col", { style: { gap: "4px" } }, h("h2", null, `Can't make ${it.label}?`), h("p.sub", null, `${who} will see you can't make it.`)),
      h("button.btn-main", { onclick: async () => { if (await plans.leave(it.guest.id)) close("done"); else friends.note("Couldn't reach Daydeck. Try again in a moment."); } }, `Let ${who} know`),
      h("button.btn-quiet", { onclick: () => close("keep") }, "Keep it"));
  }, { label: `Can't make ${it.label}?`, onClose: () => redraw && redraw() });
}

// Friends you can invite to a date, as a row of faces to tick (alex 2026-11-27, up to 5). Only once Friends is open
// and you've ticked 18+ and have friends. picked: usernames already invited.
const MAX_GUESTS = 5;
function friendRow(picked, onChange, { head = true } = {}) {
  const d = friends.loaded();
  if (!friends.canShare() || !d) return null;
  const chosen = new Set(picked);
  const people = d.friends.slice().sort((a, b) => (chosen.has(b.username) ? 1 : 0) - (chosen.has(a.username) ? 1 : 0));
  const row = h("div.plan-ppl", { role: "group", "aria-label": "Friends to invite" });
  const draw = () => row.replaceChildren(...people.map((p) => {
    const on = chosen.has(p.username), full = !on && chosen.size >= MAX_GUESTS;
    return h(`button.fr-face.plan-face${on ? ".on" : ""}`, { type: "button", "aria-pressed": on ? "true" : "false", disabled: full, "aria-label": `Invite ${friends.shown(p)}`,
      onclick: () => { if (on) chosen.delete(p.username); else chosen.add(p.username); draw(); onChange([...chosen]); } },
    h("span.plan-pic", null, friends.pic(p, 56), on ? h("i.plan-tick", { "aria-hidden": "true" }, "✓") : null), h("span", null, friends.shown(p)));
  }));
  draw();
  if (!head) return row;
  return h("div.col.plan-invite", { style: { gap: "8px" } }, h("h3", null, "Doing it with a friend?"),
    h("p.sub", null, "They'll get an invite. It lands on their home if they say yes."), row);
}

// An optional note for the friends invited (alex 2026-11-29): what and where, since a card like "Come along" doesn't
// say. Up to 60, kept with the plan; friends see it in quotes. Never in the notification.
const NOTE_MAX = 60;
function noteField(value, onInput) {
  const input = h("input.plan-note-in", { type: "text", maxlength: String(NOTE_MAX), value: value || "", autocomplete: "off",
    placeholder: "Add a note, like what and where", "aria-label": "A note for your friends" });
  input.addEventListener("input", onInput);
  return input;
}

// "When is it?" (alex 2026-11-27): just a date, from today up to 8 weeks ahead, or "Not set yet".
export function whenSheet(f, done, from = "home", current = null) {
  const k = dayKey(), min = f > k ? f : k, max = addDays(f, later.AHEAD);
  const c = (store.get().days[f] || {}).card, kd = c && later.kindOf(c.id);
  openSheet((panel, close) => {
    const input = h("input.when-date", { type: "date", min, max, value: current || "", "aria-label": "The date" });
    // Shared with friends (alex 2026-11-27): the row of faces, ticked for those already invited.
    const plan = plans.mineById(c && c.plan), before = plan ? plan.guests.map((g) => g.username) : [];
    let guests = before.slice();
    const label = () => {
      const fresh = guests.filter((u) => !before.includes(u)), d = friends.loaded();
      const nm = (u) => { const p = d && d.friends.find((x) => x.username === u); return p ? friends.shown(p) : u; };
      return fresh.length === 1 ? `Save and invite ${nm(fresh[0])}` : fresh.length > 1 ? `Save and invite ${fresh.length} friends` : "Save";
    };
    const oldNote = plan ? plan.note || "" : "";
    const changed = () => guests.length !== before.length || guests.some((u) => !before.includes(u)) || (noteIn && noteIn.value.trim() !== oldNote);
    const save = h("button.btn-main", { disabled: !current, onclick: async () => {
      if (!input.value) return;
      later.setDate(f, input.value, from);
      const share = guests.length || (plan && (changed() || input.value !== plan.day));
      close("done");
      if (share && !(await plans.save(f, guests, noteIn ? noteIn.value : undefined))) friends.note("Couldn't send the invite. Check your connection and try again from Change the date.");
    } }, "Save");
    let noteIn = null;
    const fresh = () => { if (noteIn) noteIn.hidden = !guests.length; save.disabled = !input.value || input.value < min || input.value > max || (input.value === current && !changed()); save.textContent = label(); };
    input.addEventListener("input", fresh);
    const row = kd && kd.k === "date" ? friendRow(before, (list) => { guests = list; fresh(); }) : null;
    if (row) { noteIn = noteField(oldNote, () => fresh()); noteIn.hidden = !guests.length; row.append(noteIn); }
    panel.append(h("div.col", { style: { gap: "4px" } }, h("h2", null, "When is it?"),
      h("p.sub", null, kd ? `${kd.l} shows behind today's card until then, and on the day you can add a photo.` : "It shows behind today's card until then.")),
      input, row || "", save,
      h("button.btn-quiet", { onclick: () => { later.setDate(f, null, from); if (plan) plans.drop(f); close("later"); } }, plan ? "Not set yet (calls it off)" : "Not set yet"));
    if (current) fresh();
    setTimeout(() => { try { input.showPicker && input.showPicker(); } catch { /* not allowed without a tap */ } }, 50);
  }, { label: "When is it?", onClose: (why) => {
    // Closed without choosing, the first time: the same as "Not set yet", so "Set the date" waits in the stack.
    const cc = (store.get().days[f] || {}).card;
    if (why === "outside" && from === "home" && cc && !cc.when && !cc.nodate) later.setDate(f, null, from);
    done && done();
  } });
}
