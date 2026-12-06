"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../games/flipside/chunks.js");

function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("gapNeeded grows with speed and covers a full flip", () => {
  assert.ok(C.gapNeeded(700) > C.gapNeeded(300));
  assert.ok(C.gapNeeded(300) > 300 * C.FLIP_TIME);
  assert.ok(C.gapNeeded(700) > 700 * C.FLIP_TIME);
});

test("checker rejects a too-tight side switch", () => {
  const bad = [
    { type: "spike", side: "floor", x: 1000, w: 36, h: 38 },
    { type: "spike", side: "ceil", x: 1036 + 100, w: 36, h: 38 },
  ];
  assert.equal(C.checkPassable(bad, 300, 200).ok, false);
  const good = [bad[0], Object.assign({}, bad[1], { x: 1036 + C.gapNeeded(340) })];
  assert.equal(C.checkPassable(good, 300, 200).ok, true);
});

test("checker rejects overlapping obstacles", () => {
  const bad = [
    { type: "block", side: "floor", x: 1000, w: 100, h: 80 },
    { type: "spike", side: "floor", x: 1050, w: 36, h: 38 },
  ];
  assert.equal(C.checkPassable(bad, 300, 200).ok, false);
});

test("every generated chunk is passable at every speed, across chunk boundaries", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const gen = C.createGenerator(rng(seed));
    const all = [];
    for (let i = 0; i < 80; i++) {
      // speed rises while generating, like in the game
      const speed = 300 + (400 * i) / 80;
      const chunk = gen.next(speed);
      assert.ok(chunk.obstacles.length >= 1);
      assert.ok(chunk.endX > chunk.startX);
      for (const o of chunk.obstacles) {
        all.push(o);
        // each obstacle must be placed using a speed no higher than the one it is checked at
        o.genSpeed = speed;
      }
    }
    // check each adjacent pair at the speed it was generated for
    const res = C.checkPassable(all, 0, gen.startX, (o) => o.genSpeed);
    assert.equal(res.ok, true, "seed " + seed + ": " + res.reason);
  }
});

test("obstacle kinds all appear and fit the lane", () => {
  const gen = C.createGenerator(rng(7));
  const seen = {};
  for (let i = 0; i < 200; i++) {
    for (const o of gen.next(500).obstacles) {
      seen[o.type + ":" + o.side] = true;
      assert.ok(o.w > 0);
      assert.ok(o.type === "gap" || o.h < 130);
    }
  }
  for (const t of ["spike", "gap", "block"]) for (const s of ["floor", "ceil"]) assert.ok(seen[t + ":" + s], t + s);
});
