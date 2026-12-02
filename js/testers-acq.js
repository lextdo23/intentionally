// The tester page's Acquisition tab (alex 2026-12-02, thread "Track installs and acquisition in analytics").
// Built from the anonymous daily totals in push/metrics.js (GET /m/acq): no person, phone or tester code is ever in
// them, so every number here is a count of events, not of people. Pure acqHtml() so tests can check the sums.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromKey = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d || 1, 12); };
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const PLAT = [["all", "Everyone"], ["ios", "iPhone"], ["android", "Android"], ["desktop", "Computer"], ["other", "Other"]];
export const PERIODS = [["day", "Daily", 14], ["week", "Weekly", 12], ["month", "Monthly", 12]];
export const TREND = [["website_visit", "Browser sessions"], ["pwa_first_launch", "Installs"], ["onboarding_completed", "Finished setup"], ["first_checkin_completed", "First check-ins"], ["pwa_launch", "App opens"]];

// The period a day belongs to: the day, the Monday of its week, or its month.
export function periodOf(day, p) {
  if (p === "day") return day;
  if (p === "month") return day.slice(0, 7);
  const d = fromKey(day); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d);
}
// The last n periods up to today, oldest first.
export function periods(p, n, today = new Date()) {
  const out = [], d = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  if (p === "month") { d.setDate(1); for (let i = 0; i < n; i++) { out.unshift(ymd(d).slice(0, 7)); d.setMonth(d.getMonth() - 1); } return out; }
  if (p === "week") d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  for (let i = 0; i < n; i++) { out.unshift(ymd(d)); d.setDate(d.getDate() - (p === "week" ? 7 : 1)); }
  return out;
}
const label = (k, p) => { const d = fromKey(k); return p === "month" ? `${MON[d.getMonth()]} ${d.getFullYear()}` : `${p === "week" ? "Week of " : ""}${d.getDate()} ${MON[d.getMonth()]}`; };
const pct = (a, b) => (b ? Math.round((a / b) * 100) + "%" : "–");

function bars(rows, max) {
  max = max || Math.max(1, ...rows.map((r) => r[1]));
  return `<div class="bars">${rows.map(([l, v, note]) => `<div class="bar"><span>${esc(l)}</span><span class="t"><i style="width:${Math.min(100, (v / max) * 100)}%"></i></span><span class="n">${v}${note ? ` <small>${esc(note)}</small>` : ""}</span></div>`).join("")}</div>`;
}
const sec = (title, ask, body, means) => `<section><h2>${title}</h2><p class="ask">${ask}</p>${body}${means ? `<p class="means"><b>What this means:</b> ${means}</p>` : ""}</section>`;

export function acqHtml(rows, state = {}, today = new Date()) {
  const p = state.period || "week", plat = state.platform || "all", metric = state.metric || "pwa_first_launch";
  const n = (PERIODS.find(([k]) => k === p) || PERIODS[1])[2];
  const keys = periods(p, n, today), inRange = new Set(keys);
  const live = (rows || []).filter((r) => inRange.has(periodOf(r.day, p)));
  const mine = live.filter((r) => plat === "all" || r.platform === plat);
  const sum = (list, e, f = () => true) => list.reduce((a, r) => a + (r.event === e && f(r) ? r.n : 0), 0);
  const tot = (e) => sum(mine, e);
  const span = `${label(keys[0], p)} to ${p === "month" ? label(keys[keys.length - 1], p) : "today"}`;

  const switches = (name, list, cur) => `<div class="watch acq-sw" role="group" aria-label="${name}">${list.map(([k, l]) => `<button type="button" data-acq="${name}" data-v="${k}" aria-pressed="${k === cur}">${l}</button>`).join("")}</div>`;
  let html = `<section><h2>Acquisition</h2><p class="ask">Where people come from, who installs Daydeck, and who gets going. Anonymous daily totals from every phone (not just testers), with no IDs, so each number counts times something happened, not people.</p>
    ${switches("period", PERIODS.map(([k, l]) => [k, l]), p)}${switches("platform", PLAT, plat)}<p class="note">${esc(span)}${plat === "all" ? "" : " · " + esc(PLAT.find(([k]) => k === plat)[1]) + " only"}.</p></section>`;

  if (!rows || !rows.length) return html + sec("Nothing yet", "Counts start the day this update reaches people's phones.", "", "");

  // The funnel
  const vis = tot("website_visit"), ins = tot("install_instructions_viewed"), first = tot("pwa_first_launch");
  const obs = tot("onboarding_started"), obd = tot("onboarding_completed"), fc = tot("first_checkin_completed");
  html += sec("From a visit to a first check-in", "Each step over the same stretch of time. The percentage is out of the step before.",
    bars([["Browser sessions", vis], ["Saw how to install", ins, pct(ins, vis)], ["Installed (first opened from the Home Screen)", first, pct(first, ins)],
      ["Started setup", obs, pct(obs, first)], ["Finished setup", obd, pct(obd, obs)], ["First check-in", fc, pct(fc, obd)]]),
    "On iPhone, Daydeck has to be on the Home Screen before setup, so setup happens in the installed app. On Android and computers setup can start in the browser, so \"Started setup\" can be bigger than installs. Totals for the same stretch aren't always the same people, so the percentages are a guide, not exact.");

  // Activation
  const ret = tot("onboarding_returning");
  html += sec("New activated users", "Someone new who finished setup and then did their first morning or evening check-in.",
    `<div class="tiles"><div class="tile"><b>${fc}</b>new activated</div><div class="tile"><b>${pct(obd, obs)}</b>finish setup once started</div><div class="tile"><b>${pct(fc, obd)}</b>check in after setup</div><div class="tile"><b>${ret}</b>signed back in on a new phone</div></div>`,
    "\"Signed back in\" is \"I already have an account\": people moving phones, not new people, so they're left out of the rates.");

  // Confirmed installs
  const conf = (pl) => sum(live, "pwa_installed", (r) => r.platform === pl);
  html += sec("Confirmed installs", "When the browser itself says Daydeck was installed. Android and computers only: iPhones never say, which is why first opens from the Home Screen are the main install number.",
    bars([["Android", conf("android")], ["Computer", conf("desktop")], ["Other", conf("other")]]) +
    `<p class="note">Install button tapped (Android and computers): ${tot("install_button_clicked")}. Never added to the installs above, so nothing is counted twice.</p>`, "");

  // Phones
  const by = (pl, e) => sum(live, e, (r) => r.platform === pl);
  const prow = ([k, l]) => `<tr><td>${l}</td>${["website_visit", "install_instructions_viewed", "pwa_first_launch", "pwa_installed", "onboarding_completed", "first_checkin_completed"].map((e) => `<td>${by(k, e)}</td>`).join("")}</tr>`;
  html += sec("iPhone, Android and computer", "Every platform, whatever is picked above.",
    `<div class="tbl"><table><thead><tr><th></th><th>Browser sessions</th><th>Saw how to install</th><th>Installed</th><th>Confirmed</th><th>Finished setup</th><th>First check-in</th></tr></thead><tbody>${PLAT.slice(1).map(prow).join("")}</tbody></table></div>`, "");

  // Trend
  const per = (e) => keys.map((k) => [label(k, p), mine.reduce((a, r) => a + (r.event === e && periodOf(r.day, p) === k ? r.n : 0), 0)]);
  html += sec(p === "day" ? "Day by day" : p === "week" ? "Week by week" : "Month by month", "Pick what to follow.",
    switches("metric", TREND, metric) + bars(per(metric)), "");

  // Browser vs app
  const bv = per("website_visit"), af = per("pwa_first_launch"), al = per("pwa_launch");
  html += sec("Browser or the app?", "Browser sessions beside opens of the installed app (first and later opens).",
    `<div class="tbl"><table><thead><tr><th></th><th>Browser sessions</th><th>App opens</th><th>In the app</th></tr></thead><tbody>${keys.map((k, i) => {
      const b = bv[i][1], a = af[i][1] + al[i][1];
      return `<tr><td>${esc(bv[i][0])}</td><td>${b}</td><td>${a}</td><td>${pct(a, a + b)}</td></tr>`;
    }).reverse().join("")}</tbody></table></div>`, "");

  // Sources
  const src = {};
  for (const r of mine) { const k = r.source + "|" + r.campaign; (src[k] ||= { s: r.source, c: r.campaign, v: 0, i: 0, o: 0, f: 0 }); const x = src[k];
    if (r.event === "website_visit") x.v += r.n; if (r.event === "pwa_first_launch") x.i += r.n; if (r.event === "onboarding_completed") x.o += r.n; if (r.event === "first_checkin_completed") x.f += r.n; }
  const list = Object.values(src).filter((x) => x.v + x.i + x.o + x.f).sort((a, b) => (b.v + b.i * 3) - (a.v + a.i * 3));
  html += sec("Where people come from", "UTM tags on your links first (utm_source and utm_campaign), then friends' invite links, then the site that sent them. Each event keeps the source from that phone's first visit for 30 days.",
    list.length ? `<div class="tbl"><table><thead><tr><th>Source</th><th>Campaign</th><th>Browser sessions</th><th>Installed</th><th>Finished setup</th><th>First check-in</th></tr></thead><tbody>${list.map((x) =>
      `<tr><td>${esc(x.s)}</td><td>${esc(x.c || "–")}</td><td>${x.v}</td><td>${x.i}</td><td>${x.o}</td><td>${x.f}</td></tr>`).join("")}</tbody></table></div>` : `<p class="sub">Nothing in this stretch.</p>`,
    "\"direct\" means nothing said where they came from: typed in, a saved link, or an app like Instagram that hides it. Tag your links (for example daydeck.day/?utm_source=instagram&utm_campaign=bio) to see them here. A source or campaign with fewer than 3 counts in all shows as \"other\", so it can't point at anyone.");
  return html;
}

// Draws the tab into box and keeps the switches working. Chosen period and platform are remembered on this computer.
export function wireAcq(box, rows) {
  let state = { period: "week", platform: "all", metric: "pwa_first_launch" };
  try { state = { ...state, ...JSON.parse(localStorage.getItem("daydeck-tester-acq") || "{}") }; } catch { /* first time */ }
  const draw = () => {
    box.innerHTML = acqHtml(rows, state);
    box.querySelectorAll("[data-acq]").forEach((b) => (b.onclick = () => {
      state[b.dataset.acq] = b.dataset.v;
      try { localStorage.setItem("daydeck-tester-acq", JSON.stringify(state)); } catch { /* fine */ }
      draw();
    }));
  };
  draw();
}
