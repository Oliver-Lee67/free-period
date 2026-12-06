"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../js/catalog.js");

const DAY = 86400000;
const games = [
  { id: "pipe-dash", title: "Pipe Dash", description: "Connect the pipes fast", category: "Puzzle" },
  { id: "duel", title: "Duel", description: "Two players, one keyboard", category: "2 Player" },
  { id: "hop", title: "Hop", description: "Jump across gaps", category: "Platformer" },
];

test("CATEGORIES lists the five in order", () => {
  assert.deepEqual(C.CATEGORIES, ["Action", "Arcade", "Puzzle", "Platformer", "2 Player"]);
});

test("normalize fills src and thumb, keeps explicit values", () => {
  const g = C.normalize({ id: "abc", title: "A" });
  assert.equal(g.src, "games/abc/index.html");
  assert.equal(g.thumb, "games/abc/thumb.svg");
  const h = C.normalize({ id: "abc", src: "x/y.html", thumb: "x/t.png" });
  assert.equal(h.src, "x/y.html");
  assert.equal(h.thumb, "x/t.png");
});

test("filter by query is case-insensitive over title, description, category", () => {
  assert.deepEqual(C.filter(games, { query: "PIPE" }).map((g) => g.id), ["pipe-dash"]);
  assert.deepEqual(C.filter(games, { query: "keyboard" }).map((g) => g.id), ["duel"]);
  assert.deepEqual(C.filter(games, { query: "platform" }).map((g) => g.id), ["hop"]);
});

test("filter by category, and All / undefined return everything", () => {
  assert.deepEqual(C.filter(games, { category: "2 Player" }).map((g) => g.id), ["duel"]);
  assert.equal(C.filter(games, { category: "All" }).length, 3);
  assert.equal(C.filter(games, {}).length, 3);
  assert.equal(C.filter(games).length, 3);
  assert.deepEqual(C.filter(games, { query: "pipe", category: "Action" }), []);
});

test("isNew is true within 14 days and false after", () => {
  const now = Date.parse("2026-12-20");
  const added = (d) => new Date(now - d * DAY).toISOString().slice(0, 10);
  assert.equal(C.isNew({ added: added(13) }, now), true);
  assert.equal(C.isNew({ added: added(15) }, now), false);
  assert.equal(C.isNew({ added: "garbage" }, now), false);
});

test("find returns the game or null", () => {
  assert.equal(C.find(games, "duel").title, "Duel");
  assert.equal(C.find(games, "nope"), null);
});

test("pushRecent dedupes, puts newest first and caps at 6", () => {
  assert.deepEqual(C.pushRecent(["a", "b", "c"], "b"), ["b", "a", "c"]);
  const out = C.pushRecent(["a", "b", "c", "d", "e", "f"], "g");
  assert.deepEqual(out, ["g", "a", "b", "c", "d", "e"]);
  assert.deepEqual(C.pushRecent(["a", "b"], "c", 2), ["c", "a"]);
});

test("toggleFavorite adds then removes without mutating input", () => {
  const start = ["a"];
  const added = C.toggleFavorite(start, "b");
  assert.deepEqual(added, ["a", "b"]);
  assert.deepEqual(start, ["a"]);
  assert.deepEqual(C.toggleFavorite(added, "b"), ["a"]);
});
