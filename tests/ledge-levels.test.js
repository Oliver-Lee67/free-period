"use strict";
const test = require("node:test");
const assert = require("node:assert");
const path = require("node:path");
const Levels = require(path.join(__dirname, "..", "games", "ledge", "levels.js"));

const LEGEND_CHARS = Object.keys(Levels.legend);
const SPIKES = "^v<>";

test("legend lists the expected characters", () => {
  assert.deepStrictEqual(LEGEND_CHARS.slice().sort(), [".", "#", "^", "v", "<", ">", "S", "E", "H", "V", "|", "-"].sort());
});

test("there are 12 levels", () => {
  assert.strictEqual(Levels.levels.length, 12);
});

Levels.levels.forEach((level, i) => {
  const n = i + 1;
  const rows = level.rows;
  test("level " + n + " has 17 rows of 30 characters", () => {
    assert.strictEqual(rows.length, 17);
    rows.forEach((r, y) => assert.strictEqual(r.length, 30, "row " + y));
  });
  test("level " + n + " has exactly one S and one E and only legend characters", () => {
    const all = rows.join("");
    assert.strictEqual(all.split("S").length - 1, 1);
    assert.strictEqual(all.split("E").length - 1, 1);
    for (const ch of all) assert.ok(LEGEND_CHARS.includes(ch), "unknown char " + ch);
  });
  test("level " + n + " border is wall or spike", () => {
    for (let y = 0; y < 17; y++) for (let x = 0; x < 30; x++) {
      if (y === 0 || y === 16 || x === 0 || x === 29) {
        const ch = rows[y][x];
        assert.ok(ch === "#" || SPIKES.includes(ch), "border cell " + x + "," + y + " is " + ch);
      }
    }
  });
  test("level " + n + " moving platforms come in pairs", () => {
    ["H", "V"].forEach((p) => {
      rows.forEach((r, y) => {
        // each run of the letter must have even length
        const runs = r.match(new RegExp(p + "+", "g")) || [];
        runs.forEach((run) => assert.strictEqual(run.length % 2, 0, p + " run of " + run.length + " in row " + y));
      });
    });
  });
});
