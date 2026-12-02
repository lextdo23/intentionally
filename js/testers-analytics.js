// The tester page's Analytics tab (alex 2026-12-02, thread "Build a tester analytics dashboard"; mockup
// https://claude.ai/artifact/TypNWsCTQokobUEVx89r1A): laid out like a shop's analytics page. Headline numbers with the
// change from the stretch before and a small chart each, active phones per day, sign-ups per day, the steps from a
// visit to a first check-in, what phones did each day, where visits come from and which phones are in use.
// Built from the same anonymous daily totals as the Acquisition detail (push/metrics.js, GET /m/acq) plus sign-ups per
// day from the accounts service. Every number counts events or phones on a day, never people. Every chart has its
// axes: numbers up the side and dates along the bottom (alex 2026-12-02). Pure analyticsHtml() so tests check the sums.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const RANGES = [[7, "Last 7 days"], [14, "Last 14 days"], [28, "Last 28 days"], [90, "Last 90 days"]];
export const PLATS = [["all", "Everyone"], ["ios", "iPhone"], ["android", "Android"], ["desktop", "Computer"], ["other", "Other"]];
export const ACTS = [["morning_checkin", "Morning check-ins"], ["card_done", "Cards done"], ["evening_checkin", "Evening check-ins"], ["photo_added", "Photos added"], ["moment_shared", "Moments shared"]];

// The n days up to today, oldest first, and the n before them.
export function daysBack(n, today = new Date(), skip = 0) {
  const out = [], d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - skip, 12);
  for (let i = 0; i < n; i++) { out.unshift(ymd(d)); d.setDate(d.getDate() - 1); }
  return out;
}
const short = (k, first) => { const [, m, d] = k.split("-").map(Number); return first || d === 1 ? `${d} ${MON[m - 1]}` : String(d); };
const long = (k) => { const [, m, d] = k.split("-").map(Number); return `${d} ${MON[m - 1]}`; };
// A round top for the side numbers and a whole-number step, at most `most` steps: 0, 5, 10, 15 or 0, 1, 2, 3.
export function axis(m, most = 4) {
  m = Math.max(1, m);
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000].find((s) => Math.ceil(m / s) <= most) || 10000;
  const n = Math.max(1, Math.ceil(m / step));
  return { top: n * step, step, n };
}
export function median(list) {
  if (!list.length) return null;
  const s = [...list].sort((a, b) => a - b), h = s.length >> 1;
  return s.length % 2 ? s[h] : Math.round((s[h - 1] + s[h]) / 2);
}
// "↑ 18%", "↓ 4%", "New" when there was nothing before, nothing when both are empty.
export function change(a, b) {
  if (a == null || b == null || (!a && !b)) return null;
  if (!b) return { t: "New", up: true };
  const p = Math.round(((a - b) / b) * 100);
  return { t: `${p >= 0 ? "↑" : "↓"} ${Math.abs(p)}%`, up: p >= 0 };
}
const chip = (c) => (c ? `<span class="an-ch ${c.up ? "up" : "down"}">${c.t}</span>` : "");

// One chart with both axes. kind "line" (cur, and prev dashed) or "bar". Numbers up the side from 0 to a round top,
// dates along the bottom (first, last, and evenly between).
export function chart({ cur, prev = null, keys, kind = "line", w = 170, h = 84, label = "", ends = null, ticks = 3, big = false }) {
  const fs = big ? 13 : 11, L = big ? 36 : 26, R = w - (ends ? 104 : 4), T = 6, B = h - (big ? 22 : 18);
  // null = a day before counting began: drawn as nothing, never as 0.
  const { top, n: steps } = axis(Math.max(0, ...cur.filter((v) => v != null), ...(prev || []).filter((v) => v != null)), ticks); ticks = steps;
  const y = (v) => B - (v / top) * (B - T), n = cur.length;
  const x = (i) => (kind === "bar" ? L + ((i + 0.5) * (R - L)) / n : L + (n === 1 ? 0 : (i * (R - L)) / (n - 1)));
  let s = `<svg class="an-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">`;
  for (let i = 0; i <= ticks; i++) {
    const v = (top * i) / ticks, yy = y(v).toFixed(1), t = v;
    if (i) s += `<line x1="${L}" x2="${R}" y1="${yy}" y2="${yy}" class="an-grid"/>`;
    s += `<text x="${L - 6}" y="${(+yy + fs / 3).toFixed(1)}" text-anchor="end" font-size="${fs}" class="an-lab">${t}</text>`;
  }
  s += `<line x1="${L}" x2="${L}" y1="${T}" y2="${B}" class="an-axis"/><line x1="${L}" x2="${R}" y1="${B}" y2="${B}" class="an-axis"/>`;
  const path = (vs) => vs.map((v, i) => (v == null ? "" : `${i && vs[i - 1] != null ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`)).join(" ").trim();
  const dot = (vs, cls) => vs.map((v, i) => (v != null && (i === 0 || vs[i - 1] == null) && (i === n - 1 || vs[i + 1] == null) ? `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3" class="${cls}"/>` : "")).join("");
  if (kind === "line") {
    if (prev && prev.some((v) => v != null)) s += `<path d="${path(prev)}" class="an-prev"/>`;
    const first = cur.findIndex((v) => v != null);
    if (big && first >= 0 && cur.slice(first).every((v) => v != null)) s += `<path d="${path(cur)} L${x(n - 1).toFixed(1)} ${B} L${x(first).toFixed(1)} ${B} Z" class="an-area"/>`;
    if (first >= 0) s += `<path d="${path(cur)}" class="an-cur${big ? " big" : ""}"/>` + dot(cur, "an-dot");
    if (ends && cur[n - 1] != null) {
      s += `<text x="${R + 8}" y="${(y(cur[n - 1]) + 5).toFixed(1)}" font-size="${fs}" class="an-end">${esc(ends[0])}</text>`;
      if (prev && prev[n - 1] != null) s += `<text x="${R + 8}" y="${(y(prev[n - 1]) + 5 + (Math.abs(y(prev[n - 1]) - y(cur[n - 1])) < 14 ? 14 : 0)).toFixed(1)}" font-size="${fs}" class="an-lab">${esc(ends[1])}</text>`;
    }
  } else {
    const bw = Math.max(2, Math.min(24, ((R - L) / n) * 0.7));
    cur.forEach((v, i) => { if (v == null) return; const hh = Math.max(v ? 2 : 1, B - y(v)); s += `<rect x="${(x(i) - bw / 2).toFixed(1)}" y="${(B - hh).toFixed(1)}" width="${bw.toFixed(1)}" height="${hh.toFixed(1)}" rx="${Math.min(4, bw / 3).toFixed(1)}" class="an-bar${i === n - 1 ? " last" : ""}"/>`; });
  }
  const step = Math.max(1, Math.ceil((n - 1) / (big ? 7 : 2)));
  const at = new Set([0, n - 1]); for (let i = step; i < n - 1; i += step) if (n - 1 - i >= step) at.add(i);
  [...at].sort((a, b) => a - b).forEach((i, j) => {
    const anchor = kind === "line" && i === 0 ? "start" : kind === "line" && i === n - 1 ? "end" : "middle";
    s += `<text x="${x(i).toFixed(1)}" y="${h - 4}" text-anchor="${anchor}" font-size="${fs}" class="an-lab">${esc(big ? short(keys[i], j === 0 || i === n - 1) : long(keys[i]))}</text>`;
  });
  return s + `</svg>`;
}

const hbar = (label, n, max, right) => `<div class="an-row"><span>${esc(label)}</span><span class="an-track"><i style="width:${max ? Math.round((n / max) * 100) : 0}%"></i></span><b>${right}</b></div>`;

export function analyticsHtml(rows, signups, state = {}, today = new Date()) {
  const range = RANGES.some(([n]) => n === +state.range) ? +state.range : 14, plat = PLATS.some(([k]) => k === state.platform) ? state.platform : "all";
  const keys = daysBack(range, today), prevKeys = daysBack(range, today, range);
  const mine = (rows || []).filter((r) => plat === "all" || r.platform === plat);
  const per = {}; for (const r of mine) { const k = r.event + "|" + r.day; per[k] = (per[k] || 0) + r.n; }
  // Counting began on different days: installs and visits with the Acquisition update, daily use with this one, and
  // each phone only once it opens the new version. Days before an event's group began are null (not counted), never 0,
  // so a chart never shows a fake drop to nothing and a stretch before counting isn't compared against.
  const startOf = (list) => (rows || []).filter((r) => list.includes(r.event)).map((r) => r.day).sort()[0] || null;
  const USE = ["active_day", ...ACTS.map(([e]) => e)];
  const useStart = startOf(USE), acqStart = startOf((rows || []).map((r) => r.event).filter((e) => !USE.includes(e)));
  const startFor = (e) => (USE.includes(e) ? useStart : acqStart);
  const series = (e, ks) => { const st = startFor(e); return ks.map((k) => (!st || k < st ? null : per[e + "|" + k] || 0)); };
  const counted = (a) => a.some((v) => v != null);
  const sum = (a) => a.reduce((x, y) => x + (y || 0), 0);
  const total = (a) => (counted(a) ? sum(a) : null);
  const since = (st) => (st && st > keys[0] ? ` since ${long(st)}` : "");
  const su = signups && typeof signups === "object" ? signups : {};
  const suSeries = (ks) => ks.map((k) => +su[k] || 0);
  // The usual day only counts days since counting began, so the days before don't drag it to 0.
  const usual = (ks) => median(series("active_day", ks).filter((v) => v != null));
  const sel = (name, list, cur) => `<label class="an-pick"><span class="vh">${name}</span><select data-an="${name}">${list.map(([k, l]) => `<option value="${k}"${String(k) === String(cur) ? " selected" : ""}>${l}</option>`).join("")}</select></label>`;
  let html = `<section class="an-head"><div><h2>Analytics</h2><p class="ask">Counts from every phone, with no names, accounts or phone IDs. Compared with the ${range} days before.</p></div>
    <div class="an-picks">${sel("range", RANGES, range)}${sel("platform", PLATS, plat)}</div></section>`;
  if (!rows || !rows.length) return html + `<section><p class="sub">Nothing yet. Counts start the day this update reaches people's phones.</p></section>`;

  // Headline numbers
  const vis = series("website_visit", keys), visP = series("website_visit", prevKeys);
  const act = series("active_day", keys), actP = series("active_day", prevKeys);
  const sig = suSeries(keys), sigP = suSeries(prevKeys);
  const card = series("card_done", keys), cardP = series("card_done", prevKeys);
  const uA = usual(keys), uB = usual(prevKeys);
  // Compared only when the stretch before was counted all the way through.
  const full = (a) => a.every((v) => v != null);
  const before = (a, v) => (full(a) ? v : null);
  const foot = (st, prevA, v, word) => (!st ? "Counting starts as phones update" : full(prevA) ? `${word}: ${v}` : `Counting began ${long(st)}`);
  const kpi = (label, value, was, cur, prev, ft) => `<div class="an-card"><span class="an-k">${label}</span><div class="an-v"><b>${value == null ? "–" : value}</b>${chip(change(value, was))}</div>${chart({ cur, prev: prev && counted(prev) ? prev : null, keys, label: `${label} per day` })}<span class="an-foot">${ft}</span></div>`;
  html += `<div class="an-kpis">
    ${kpi("Website visits", total(vis), before(visP, sum(visP)), vis, visP, foot(acqStart, visP, sum(visP), `${range} days before`))}
    ${kpi("Active phones, usual day", uA, before(actP, uB), act, actP, foot(useStart, actP, uB, "Usual day before"))}
    ${kpi("Sign-ups", sum(sig), sum(sigP), sig, sigP, `${range} days before: ${sum(sigP)}${plat === "all" ? "" : " · every phone"}`)}
    ${kpi("Cards done", total(card), before(cardP, sum(cardP)), card, cardP, foot(useStart, cardP, sum(cardP), `${range} days before`))}
  </div>`;

  // Active phones per day
  html += `<section class="an-box"><h2>Active phones per day</h2><p class="ask">Phones that opened Daydeck that day, each counted once a day. ${useStart ? `Usual day${since(useStart)}: <b>${uA == null ? "–" : uA}</b>${uB == null || !full(actP) ? "" : `, ${uA >= uB ? "up" : "down"} from ${uB}`}.` : "Nothing counted yet."}</p>
    ${!useStart ? `<p class="sub">Phones start counting this the first time they open the new version of Daydeck. Your own test and dev accounts never count.</p>` : chart({ cur: act, prev: actP, keys, w: 700, h: 260, big: true, ticks: 4, ends: [`Last ${range} days`, `${range} days before`], label: `Active phones per day for the last ${range} days, with the ${range} days before as a dashed line` })}
    <p class="note">${useStart && useStart > keys[0] ? `Counting began ${long(useStart)}, so days before it are left blank, not 0. ` : ""}${counted(actP) ? `The dashed line is the ${range} days before, lined up day for day. ` : ""}A phone using both the website and the Home Screen app on one day counts twice.</p></section>`;

  // Sign-ups and the steps
  // The steps all cover the same days: those since visits began counting, sign-ups included.
  const ins = sum(series("pwa_first_launch", keys)), obd = sum(series("onboarding_completed", keys)), fc = sum(series("first_checkin_completed", keys)), tv = sum(vis);
  const sigF = sum(keys.map((k, i) => (acqStart && k >= acqStart ? sig[i] : 0)));
  const fcP = full(visP) ? sum(series("first_checkin_completed", prevKeys)) : 0, tvP = full(visP) ? sum(visP) : 0;
  const pc = (a, b) => (b ? Math.round((a / b) * 100) + "%" : "–");
  html += `<div class="an-two"><section class="an-box"><h2>Sign-ups per day</h2><p class="ask">New accounts made (Sydney days). <b>${sum(sig)}</b> in ${range} days${signups ? `, ${sum(sig) >= sum(sigP) ? "up" : "down"} from ${sum(sigP)}` : ""}.</p>
      ${signups ? chart({ cur: sig, keys, kind: "bar", w: 340, h: 180, big: true, label: `Sign-ups per day for the last ${range} days` }) : `<p class="sub">Couldn't load sign-ups.</p>`}
      <p class="note">Every phone, whatever is picked above (accounts don't know the phone). Leaves out your test and dev accounts, and accounts since deleted.</p></section>
    <section class="an-box"><h2>From a visit to a first check-in</h2><p class="ask">Out of every website visit${since(acqStart)}. <b>${pc(fc, tv)}</b> get to a first check-in${tvP ? `, from ${pc(fcP, tvP)} before` : ""}.</p>
      <div class="an-rows">${[["Website visits", tv], ["Added to Home Screen", ins], ["Finished setup", obd], ["Made an account", sigF], ["First check-in", fc]].map(([l, n]) => hbar(l, n, tv || Math.max(ins, obd, fc, 1), `${pc(n, tv)} <small>${n}</small>`)).join("")}</div>
      <p class="note">Counts, not the same people walking through: someone can visit in one stretch and sign up in the next, so a step can be bigger than the one before.</p></section></div>`;

  // What phones did each day
  html += `<section class="an-box"><h2>What people did each day</h2><p class="ask">How many phones did each thing that day (moments shared counts every share).${useStart && useStart > keys[0] ? ` Counting began ${long(useStart)}.` : ""}</p>
    ${!useStart ? `<p class="sub">Nothing counted yet. Phones start counting these the first time they open the new version of Daydeck.</p>` : ""}
    ${!useStart ? "" : ACTS.map(([e, l]) => { const c = series(e, keys), pA = series(e, prevKeys), p = full(pA) ? sum(pA) : null, t = sum(c);
      return `<div class="an-act"><div><span>${l}</span><small>${t}${since(useStart) || ` in ${range} days`}</small></div>${chart({ cur: c, keys, kind: "bar", w: 420, h: 74, label: `${l} per day` })}${chip(change(t, p)) || "<span></span>"}</div>`; }).join("")}</section>`;

  // Sources and phones
  const src = {}; for (const r of mine) if (r.event === "website_visit" && keys.includes(r.day)) src[r.source] = (src[r.source] || 0) + r.n;
  const sl = Object.entries(src).sort((a, b) => b[1] - a[1]).slice(0, 8), smax = sl.length ? sl[0][1] : 0;
  const NAMES = { invite: "Friend invite", direct: "Direct", tester_link: "Tester link", other_site: "Other sites", other: "Other" };
  const dev = {}; for (const r of rows) if (r.event === "active_day" && keys.includes(r.day)) dev[r.platform] = (dev[r.platform] || 0) + r.n;
  const dt = sum(Object.values(dev));
  html += `<div class="an-two"><section class="an-box"><h2>Where visits come from</h2>${sl.length ? `<div class="an-rows">${sl.map(([s, n]) => hbar(NAMES[s] || s[0].toUpperCase() + s.slice(1), n, smax, String(n))).join("")}</div>` : `<p class="sub">No visits in this stretch.</p>`}
      <p class="note">More detail, with campaigns, under "Installs and sources in detail" below.</p></section>
    <section class="an-box"><h2>Phones in use</h2>${dt ? `<div class="an-rows">${PLATS.slice(1).map(([k, l]) => hbar(l, dev[k] || 0, dt, pc(dev[k] || 0, dt))).join("")}</div>` : `<p class="sub">No active phones in this stretch.</p>`}
      <p class="note">Share of active phones each day, last ${range} days, every platform.</p></section></div>`;
  html += `<p class="means"><b>Your testers:</b> each person's days, hour by hour, stay on the Usage tab. Everything here is counts from every phone, never a name, account or phone ID.</p>
    <h2 class="an-more">Installs and sources in detail</h2>`;
  return html;
}

// Draws the tab into box; the range and platform picked are remembered on this computer.
export function wireAnalytics(box, rows, signups) {
  let state = { range: 14, platform: "all" };
  try { state = { ...state, ...JSON.parse(localStorage.getItem("daydeck-tester-an") || "{}") }; } catch { /* first time */ }
  const draw = () => {
    box.innerHTML = analyticsHtml(rows, signups, state);
    box.querySelectorAll("[data-an]").forEach((s) => (s.onchange = () => {
      state[s.dataset.an] = s.value;
      try { localStorage.setItem("daydeck-tester-an", JSON.stringify(state)); } catch { /* fine */ }
      draw();
    }));
  };
  draw();
}
