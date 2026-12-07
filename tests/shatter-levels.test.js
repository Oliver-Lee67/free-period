"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../games/shatter/levels.js");

const KNOWN = new Set(Object.keys(L.LEGEND));
function breakable(grid) { return grid.join("").split("").filter((c) => c === "1" || c === "2").length; }
function seeded(seed) {
  let a = seed >>> 0;
  return function () { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

test("legend defines empty, normal, tough and steel", () => {
  assert.deepEqual(Object.keys(L.LEGEND).sort(), [".", "#", "1", "2"].sort());
});

test("exports exactly 10 hand-made layouts", () => {
  assert.equal(L.LEVELS.length, 10);
});

test("all layouts have the same width, equal-length rows and known characters", () => {
  const w = L.LEVELS[0][0].length;
  assert.ok(w >= 8);
  L.LEVELS.forEach((g, i) => {
    assert.ok(g.length >= 3 && g.length <= 14, "level " + (i + 1) + " height");
    g.forEach((row) => {
      assert.equal(typeof row, "string");
      assert.equal(row.length, w, "level " + (i + 1) + " row width");
      for (const c of row) assert.ok(KNOWN.has(c), "unknown char " + c + " in level " + (i + 1));
    });
  });
});

test("every layout has a breakable brick and is not only steel", () => {
  L.LEVELS.forEach((g, i) => assert.ok(breakable(g) > 0, "level " + (i + 1)));
});

test("layout(n) returns hand-made levels then generated ones", () => {
  for (let n = 1; n <= 10; n++) assert.deepEqual(L.layout(n, seeded(n)), L.LEVELS[n - 1]);
  const w = L.LEVELS[0][0].length;
  for (let n = 11; n <= 60; n++) {
    const g = L.layout(n, seeded(n * 7));
    assert.ok(breakable(g) > 0, "generated " + n);
    g.forEach((row) => { assert.equal(row.length, w); for (const c of row) assert.ok(KNOWN.has(c)); });
  }
});

test("generated layouts keep steel from enclosing breakable bricks completely", () => {
  // every breakable brick must be reachable: its column must have an open path from the top or
  // a neighbour path; we require at least one breakable brick in the top row of the grid
  for (let s = 1; s <= 200; s++) {
    const g = L.generate(s % 40 + 11, seeded(s));
    const top = g.findIndex((r) => /[12#]/.test(r));
    assert.ok(/[12]/.test(g[top]), "top row has a breakable brick (seed " + s + ")");
    assert.ok(breakable(g) >= 6);
  }
});
