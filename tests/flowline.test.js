"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const P = require("../games/flowline/puzzle.js");

const SIZES = [4, 5, 6, 7, 8, 9];
const SEEDS = Array.from({ length: 20 }, (_, i) => i * 31 + 7);
function bits(m) { return ((m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1)); }

test("solvedCopy is solved, fully connected, outlets equal leaf count", () => {
  for (const n of SIZES) for (const seed of SEEDS) {
    const s = P.solvedCopy(P.generate(n, seed));
    assert.equal(P.isSolved(s), true, "solved " + n + " seed " + seed);
    assert.ok(P.connected(s).every(Boolean), "every cell connected");
    const src = s.source.y * n + s.source.x;
    const leaves = s.cells.filter((m, i) => bits(m) === 1 && i !== src).length;
    assert.equal(s.outlets.filter(Boolean).length, leaves);
    assert.ok(leaves >= 1);
  }
});

test("generated puzzle is scrambled, not solved, same tile types as solution", () => {
  for (const n of SIZES) for (const seed of SEEDS) {
    const p = P.generate(n, seed);
    assert.equal(P.isSolved(p), false, "fresh puzzle must not be solved");
    const s = P.solvedCopy(p);
    for (let i = 0; i < n * n; i++) assert.equal(P.tileType(p.cells[i]), P.tileType(s.cells[i]));
  }
});

test("same seed gives same puzzle; different seeds differ", () => {
  assert.deepEqual(P.generate(6, 42), P.generate(6, 42));
  assert.notDeepEqual(P.generate(6, 42).cells, P.generate(6, 43).cells);
});

test("rotate turns a tile 90 degrees and returns to start after four turns", () => {
  const p = P.generate(5, 3);
  const i = p.cells.findIndex((m) => bits(m) === 1);
  const x = i % 5, y = Math.floor(i / 5), m0 = p.cells[i];
  P.rotate(p, x, y, 1);
  assert.equal(p.cells[i], m0 === 8 ? 1 : m0 << 1);
  P.rotate(p, x, y, -1);
  assert.equal(p.cells[i], m0);
  for (let k = 0; k < 4; k++) P.rotate(p, x, y, 1);
  assert.equal(p.cells[i], m0);
});

test("rotating each tile back into place solves the puzzle", () => {
  const p = P.generate(5, 11);
  const s = P.solvedCopy(p);
  for (let i = 0; i < 25; i++) {
    let guard = 0;
    while (p.cells[i] !== s.cells[i] && guard++ < 4) P.rotate(p, i % 5, Math.floor(i / 5), 1);
  }
  assert.equal(P.isSolved(p), true);
});

test("solvedCopy does not mutate the puzzle", () => {
  const p = P.generate(4, 5), before = p.cells.slice();
  P.solvedCopy(p);
  assert.deepEqual(p.cells, before);
});
