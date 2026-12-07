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

// Outside the grid (left, right, top and bottom) is open space: bricks start below the top wall
// with a gap wider than the ball, and there is a margin at each side. Flood-fill from outside
// through every non-steel cell (breakable bricks get broken, so they are passable eventually).
function unreachableBreakables(grid) {
  const h = grid.length, w = grid[0].length, seen = grid.map((r) => Array.from(r, () => false));
  const stack = [];
  function push(r, c) { if (r < 0 || c < 0 || r >= h || c >= w || seen[r][c] || grid[r][c] === "#") return; seen[r][c] = true; stack.push([r, c]); }
  for (let c = 0; c < w; c++) { push(0, c); push(h - 1, c); }
  for (let r = 0; r < h; r++) { push(r, 0); push(r, w - 1); }
  while (stack.length) { const [r, c] = stack.pop(); push(r + 1, c); push(r - 1, c); push(r, c + 1); push(r, c - 1); }
  let n = 0;
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) if (/[12]/.test(grid[r][c]) && !seen[r][c]) n++;
  return n;
}

test("hand-made layouts have every breakable brick reachable", () => {
  L.LEVELS.forEach((g, i) => assert.equal(unreachableBreakables(g), 0, "level " + (i + 1)));
});

test("generated layouts (levels 11-200, many seeds) have every breakable brick reachable", () => {
  for (let n = 11; n <= 200; n++) {
    for (let s = 1; s <= 40; s++) {
      const g = L.generate(n, seeded(n * 1000 + s));
      assert.equal(unreachableBreakables(g), 0, "level " + n + " seed " + s + " " + g.join("|"));
      assert.ok(breakable(g) >= 6);
      assert.ok(/[12]/.test(g[0]), "top row breakable");
    }
  }
});
