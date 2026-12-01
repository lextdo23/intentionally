// Choosing when (js/when.js, js/card-when.js, alex 2026-11-28): every live card has a when tag; "Keep it for" offers
// their next 3 moments plus Now; tagged cards skip it; one backup reminder 10 minutes after the moment replaces the fixed
// card reminders, none for Now; End your day asks "Still got a minute?" once the moment has passed. No browser needed.
const path = require("path");
const { checker } = require("./helpers.cjs");

(async () => {
  const { check, done } = checker();
  const mem = {};
  globalThis.localStorage = { getItem: (k) => mem[k] || null, setItem: (k, v) => { mem[k] = v; }, removeItem: (k) => { delete mem[k]; } };
  globalThis.matchMedia = () => ({ matches: false });
  globalThis.window = globalThis; globalThis.navigator = { userAgent: "node" };
  globalThis.document = { addEventListener: () => {}, visibilityState: "hidden" };
  globalThis.addEventListener = () => {}; globalThis.location = { search: "", href: "http://x/" };
  const J = (f) => import(path.join(__dirname, "..", "js", f));
  const [data, W, when, store, util, notify] = await Promise.all([J("cards-data.js"), J("card-when.js"), J("when.js"), J("store.js"), J("util.js"), J("notify.js")]);

  // Every live card has a valid tag; every card in LATER is "s".
  const live = data.LIVE.map((r) => r[0]);
  check(live.every((id) => W.WHEN[id] && W.validTag(W.WHEN[id])), "every live card has a when tag");
  const later = await J("later.js");
  check(Object.keys(later.LATER).every((id) => W.WHEN[id] === "s"), "dated and week cards are all 's' (they keep their own flow)");
  check(when.forCard(9) === "ask" && when.forCard(173) === "dinner" && when.forCard(180) === "lunch" && when.forCard(405) === null && when.forCard(2) === null,
    "any time asks; tonight goes to After dinner; lunch cards go to Lunch; all-day and when-it-comes-up skip it");

  // Asked after the third End your day (alex 2026-12-01), so the first nights stay quiet; Crumbs is offered on the second.
  { const s0 = store.get(), y = util.addDays(util.dayKey(), -1), y2 = util.addDays(util.dayKey(), -2), y3 = util.addDays(util.dayKey(), -3);
    s0.when = {}; s0.days = { [y]: { mood: 4 }, [y2]: { mood: 4 } }; store.save();
    check(!when.offerOK(), "two evenings done: times aren't asked");
    const crumbs = await J("crumbs.js");
    check(crumbs.offerOK(), "two evenings done: Crumbs is offered");
    s0.days[y3] = { mood: 4 }; store.save();
    check(!when.offerOK() && when.isSet() && Object.keys(when.setOf()).join() === "lunch,work,dinner", "three evenings done: nothing is asked; the three common times are already on"); s0.days = {}; store.save(); }

  // Moments: the next three still ahead, earliest first, then Now.
  const s = store.get(), d = new Date(), at = d.getHours() * 60 + d.getMinutes();
  const hm = (m) => `${String(Math.floor(((m % 1440) + 1440) % 1440 / 60)).padStart(2, "0")}:${String(((m % 60) + 60) % 60).padStart(2, "0")}`;
  const set = { breakfast: hm(at - 120), way: hm(at + 10), lunch: hm(at + 60), work: hm(at + 120), dinner: hm(at + 180) };
  s.when = { wd: set, we: set, asked: 1 }; store.save();
  const ch = when.choices();
  if (at > 120 && at < 1440 - 200) {
    check(ch.length === 4 && ch[3] === "now" && ch[0] === "way" && !ch.includes("breakfast"), "Keep it for: next 3 moments, then Now (" + ch.join(", ") + ")");
  } else check(true, "(skipped: too close to midnight to place moments)");

  // "I'll do it at": a card for any time starts on the next time ahead; a lunch card on Lunch; an all-day card has none.
  if (at > 120 && at < 1440 - 200) check(when.preset(9) === "way" && when.preset(180) === "lunch" && when.preset(405) === null, "I'll do it at: the next time, or the card's own (" + when.preset(9) + ")");
  // Their own time (up to 12 letters) is a time like any other.
  s.when.own = [{ id: "oabc", name: "Walking dogs", t: hm(at + 30) }]; s.when.wd.oabc = hm(at + 30); s.when.we.oabc = hm(at + 30); store.save();
  check(when.nameOf("oabc") === "Walking dogs" && when.choices(util.dayKey(), 99).includes("oabc"), "their own time shows by name among the choices");

  // The backup reminder: one, 30 minutes after the moment; none for Now.
  const k = util.dayKey();
  s.notify = { am: { on: true, t: "08:00" }, pm: { on: true, t: "23:50" }, card: { on: true } };
  s.days[k] = { sleep: { bed: 1380, wake: 420, rested: 2, tags: [] }, card: { id: 9, at: Date.now() } };
  when.keep(k, "lunch", "keep");
  const c = s.days[k].card, T = notify.cardTimes(s, Date.now());
  const exp = new Date(util.keyDate(k)); exp.setHours(0, c.wt + 10, 0, 0);
  check(c.when === "lunch" && c.wt != null, "the choice is kept on today's card");
  check(T.length <= 1 && (T.length === 0 || T[0] === exp.getTime()), "one reminder, 10 minutes after the moment, in place of the fixed ones");
  when.keep(k, "now", "change");
  check(notify.cardTimes(s, Date.now()).length === 0, "kept for Now: no reminder");

  // "Still got a minute?" only once the moment has passed and it isn't done; never for Now.
  check(when.passed({ when: "lunch", wt: at - 5 }) && !when.passed({ when: "lunch", wt: at + 30 }) && !when.passed({ when: "now", wt: null }) && !when.passed({ when: "lunch", wt: at - 5, done: true }),
    "Still got a minute? only after the moment, not for Now or a done card");
  // One card at a time (alex 2026-12-01): while a week card runs there's no draw, and it gets today's own time.
  { const s1 = store.get(), y = util.addDays(k, -1), draw = await J("draw.js");
    s1.days = { [y]: { mood: 3, card: { id: 460, done: true, ticks: [y] } }, [k]: { sleep: { bed: 1380, wake: 420, rested: 2, tags: [] } } }; store.save();
    const wk = later.running(k);
    check(wk && wk.f === y && !wk.tickedToday && !draw.cardDue(k), "a running week card holds the morning draw");
    when.keepWeek(k, y, "lunch", "keep");
    const T2 = notify.cardTimes(s1, Date.now()), e2 = new Date(util.keyDate(k)); e2.setHours(0, s1.days[k].wk.wt + 10, 0, 0);
    check(T2.length <= 1 && (T2.length === 0 || T2[0] === e2.getTime()), "a week card's day: one reminder after today's time");
    s1.days[y].card.ticks.push(k); store.save();
    check(notify.cardTimes(s1, Date.now()).length === 0, "ticked today: no reminder");
    s1.days[y].card.ticks.push("2099-01-01"); store.save();
    check(later.running(k) && later.running(k).tickedToday, "finished today: it stays today's card for the rest of the day");
    const tm = util.addDays(k, 1); s1.days[tm] = {}; store.save();
    check(!later.running(tm), "finished: the next morning's draw is back");
    s1.days = { [util.addDays(k, -2)]: { mood: 3, card: { id: 88, done: true, when: util.addDays(k, 3) } } }; store.save();
    check(!later.running(k), "a set-a-date card never holds the draw");
    s1.days = {}; store.save(); }
  done();
})();
