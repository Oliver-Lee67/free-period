/*
 * Shatter levels.
 * Legend:  .  empty    1  normal brick (1 hit)    2  tough brick (2 hits)    #  steel (unbreakable)
 * Every layout is 12 columns wide. A level is cleared when no 1 or 2 bricks remain;
 * steel is never required.
 */
(function () {
  "use strict";

  var LEGEND = { ".": "empty", "1": "normal", "2": "tough", "#": "steel" };
  var COLS = 12;

  var LEVELS = [
    // 1  Warm-up: three plain bands
    [
      "111111111111",
      "111111111111",
      "111111111111",
    ],
    // 2  Staircase
    [
      "1...........",
      "111.........",
      "11111.......",
      "1111111.....",
      "111111111...",
      "11111111111.",
    ],
    // 3  Checkerboard
    [
      "1.1.1.1.1.1.",
      ".1.1.1.1.1.1",
      "1.1.1.1.1.1.",
      ".1.1.1.1.1.1",
      "1.1.1.1.1.1.",
    ],
    // 4  Arch with a tough keystone core
    [
      "....1111....",
      "...111111...",
      "..11....11..",
      ".11..22..11.",
      "11...22...11",
      "11........11",
    ],
    // 5  Diamond
    [
      ".....11.....",
      "....1221....",
      "...122221...",
      "..12222221..",
      "...122221...",
      "....1221....",
      ".....11.....",
    ],
    // 6  Fences: first steel
    [
      "111111111111",
      "222222222222",
      "#..#..#..#..",
      "111111111111",
      "..#..#..#..#",
      "222222222222",
    ],
    // 7  Columns
    [
      "2.1.2.1.2.1.",
      "2.1.2.1.2.1.",
      "#.1.#.1.#.1.",
      "2.1.2.1.2.1.",
      "2.1.2.1.2.1.",
      "2.1.2.1.2.1.",
      "2.1.2.1.2.1.",
    ],
    // 8  Zig-zag ribbon
    [
      "2221........",
      "..#2221.....",
      "....#2221...",
      "......#2221.",
      ".......#2221",
      "....2221#...",
      "..2221#.....",
      "2221#.......",
    ],
    // 9  Fortress
    [
      "#2222222222#",
      "#2111111112#",
      "#21#....#12#",
      "#21.2222.12#",
      "#21#....#12#",
      "#2111111112#",
      "###......###",
    ],
    // 10  The grid
    [
      "222222222222",
      "2#2#2#2#2#2#",
      "222222222222",
      "#2#2#2#2#2#2",
      "222222222222",
      "2#2#2#2#2#2#",
      "222222222222",
      "#.#.#.#.#.#.",
    ],
  ];

  // ---- generated layouts for level 11 and up ----
  function pick(rng, n) { return Math.floor(rng() * n); }

  function generate(level, rng) {
    rng = rng || Math.random;
    var rows = Math.min(10, 6 + pick(rng, 3) + Math.floor((level - 10) / 8));
    var half = COLS / 2;
    var toughP = Math.min(0.65, 0.25 + (level - 10) * 0.02);
    var steelP = Math.min(0.16, 0.05 + (level - 10) * 0.004);
    var density = Math.min(0.92, 0.6 + (level - 10) * 0.01);
    var style = pick(rng, 4); // 0 random, 1 stripes, 2 rings, 3 diagonal
    var grid = [], r, c;
    for (r = 0; r < rows; r++) {
      var left = [];
      for (c = 0; c < half; c++) {
        var on;
        if (style === 1) on = r % 2 === 0 || rng() < 0.35;
        else if (style === 2) on = (Math.min(r, rows - 1 - r, c) % 2) === 0 || rng() < 0.2;
        else if (style === 3) on = ((r + c) % 3) !== 0 || rng() < 0.25;
        else on = rng() < density;
        var ch = ".";
        if (on) {
          var x = rng();
          ch = r > 0 && x < steelP ? "#" : (rng() < toughP ? "2" : "1");
        }
        left.push(ch);
      }
      var row = left.join("") + left.slice().reverse().join("");
      grid.push(row);
    }
    // the top row must be solid-ish and breakable so steel can never wall off the level
    var topRow = "";
    for (c = 0; c < half; c++) topRow += rng() < toughP ? "2" : "1";
    grid[0] = topRow + topRow.split("").reverse().join("");
    // guarantee a healthy number of breakables
    var count = 0;
    grid.forEach(function (g) { count += g.replace(/[^12]/g, "").length; });
    var rr = 1;
    while (count < 8 && rr < rows) {
      grid[rr] = "11" + grid[rr].slice(2, COLS - 2) + "11";
      count = 0;
      grid.forEach(function (g) { count += g.replace(/[^12]/g, "").length; });
      rr++;
    }
    return makeReachable(grid);
  }

  // The ball can travel in the margins left, right and above the grid and below it, so the outside
  // is open. Breakable bricks get broken, so only steel blocks. Any breakable brick that the flood
  // fill from outside cannot reach is sealed in by steel: turn the steel touching the unreached
  // region into normal bricks and repeat until nothing is sealed.
  function makeReachable(grid) {
    var h = grid.length, w = grid[0].length;
    for (var guard = 0; guard < h * w; guard++) {
      var seen = [], r, c;
      for (r = 0; r < h; r++) { seen.push([]); for (c = 0; c < w; c++) seen[r].push(false); }
      var stack = [];
      var push = function (rr, cc) {
        if (rr < 0 || cc < 0 || rr >= h || cc >= w || seen[rr][cc] || grid[rr].charAt(cc) === "#") return;
        seen[rr][cc] = true; stack.push([rr, cc]);
      };
      for (c = 0; c < w; c++) { push(0, c); push(h - 1, c); }
      for (r = 0; r < h; r++) { push(r, 0); push(r, w - 1); }
      while (stack.length) { var p = stack.pop(); push(p[0] + 1, p[1]); push(p[0] - 1, p[1]); push(p[0], p[1] + 1); push(p[0], p[1] - 1); }
      var sealed = false;
      for (r = 0; r < h && !sealed; r++) for (c = 0; c < w; c++) if (/[12]/.test(grid[r].charAt(c)) && !seen[r][c]) { sealed = true; break; }
      if (!sealed) return grid;
      var fix = [];
      for (r = 0; r < h; r++) for (c = 0; c < w; c++) {
        if (grid[r].charAt(c) !== "#") continue;
        var d = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (var k = 0; k < 4; k++) {
          var rr = r + d[k][0], cc = c + d[k][1];
          if (rr >= 0 && cc >= 0 && rr < h && cc < w && !seen[rr][cc] && grid[rr].charAt(cc) !== "#") { fix.push([r, c]); break; }
        }
      }
      fix.forEach(function (f) { grid[f[0]] = grid[f[0]].slice(0, f[1]) + "1" + grid[f[0]].slice(f[1] + 1); });
    }
    return grid;
  }

  function layout(level, rng) {
    if (level >= 1 && level <= LEVELS.length) return LEVELS[level - 1];
    return generate(level, rng);
  }

  var api = { LEGEND: LEGEND, COLS: COLS, LEVELS: LEVELS, generate: generate, layout: layout };
  if (typeof module === "object" && module.exports) module.exports = api;
  else window.ShatterLevels = api;
})();
