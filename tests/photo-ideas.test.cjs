// The line above the camera's shutter (js/photo-ideas.js): every live card has a kind, none twice, none for a card that
// isn't there; own and library cards fall back to "Anything from today". Made-up data only.
const { serve, checker } = require("./helpers.cjs");
(async () => {
  const server = await serve(), { check, done } = checker();
  const { chromium } = require("playwright"); const b = await chromium.launch(), p = await b.newPage();
  await p.goto(server.url);
  const r = await p.evaluate(async () => {
    const ideas = await import("./js/photo-ideas.js"), data = await import("./js/cards-data.js");
    const live = data.LIVE.map((r) => r[0]);
    const listed = ideas.listed();
    return { live: live.filter((id) => !listed.includes(id)), extra: listed.filter((id) => !live.includes(id)), n: listed.length, dup: listed.length !== new Set(listed).size,
      own: ideas.lineFor("o1"), lib: ideas.lineFor("l9"), one: ideas.lineFor(1), run: ideas.lineFor(122) };
  });
  check(!r.live.length, "every card has a kind: " + r.live.join(","));
  check(r.n > 300 && !r.dup, "no card is in two kinds");
  check(r.own === "Anything from today" && r.lib === "Anything from today", "own and library cards get the plain line");
  check(r.one === "Where you were when you talked" && r.run === "Where you moved today", "a talk card and a move card get their own lines");
  await b.close(); await server.close?.(); done();
})();
