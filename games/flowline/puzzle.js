(function () {
  "use strict";
  // Pure puzzle logic for Flowline. Cell openings are a 4-bit mask: N=1, E=2, S=4, W=8.
  var N = 1, E = 2, S = 4, W = 8;
  var DIRS = [
    { bit: N, dx: 0, dy: -1, opp: S },
    { bit: E, dx: 1, dy: 0, opp: W },
    { bit: S, dx: 0, dy: 1, opp: N },
    { bit: W, dx: -1, dy: 0, opp: E },
  ];

  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function bitCount(m) { return (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1); }

  // "end" | "straight" | "corner" | "tee" | "cross" | "empty"
  function tileType(m) {
    var n = bitCount(m);
    if (n === 0) return "empty";
    if (n === 1) return "end";
    if (n === 3) return "tee";
    if (n === 4) return "cross";
    return (m === (N | S) || m === (E | W)) ? "straight" : "corner";
  }

  function rotMask(m, dir) {
    return dir >= 0 ? (((m << 1) | (m >> 3)) & 15) : (((m >> 1) | ((m & 1) << 3)) & 15);
  }

  function sourceFor(size) { var c = Math.floor((size - 1) / 2); return { x: c, y: c }; }

  function copy(p) {
    return { size: p.size, cells: p.cells.slice(), solution: p.solution.slice(), outlets: p.outlets.slice(), source: { x: p.source.x, y: p.source.y } };
  }

  function connected(p) {
    var n = p.size, seen = new Array(n * n), i;
    for (i = 0; i < n * n; i++) seen[i] = false;
    var start = p.source.y * n + p.source.x, stack = [start];
    seen[start] = true;
    while (stack.length) {
      var cur = stack.pop(), cx = cur % n, cy = (cur - cx) / n;
      for (var d = 0; d < 4; d++) {
        var D = DIRS[d];
        if (!(p.cells[cur] & D.bit)) continue;
        var nx = cx + D.dx, ny = cy + D.dy;
        if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
        var ni = ny * n + nx;
        if (seen[ni] || !(p.cells[ni] & D.opp)) continue;
        seen[ni] = true; stack.push(ni);
      }
    }
    return seen;
  }

  function isSolved(p) {
    var c = connected(p);
    for (var i = 0; i < p.outlets.length; i++) if (p.outlets[i] && !c[i]) return false;
    return true;
  }

  function rotate(p, x, y, dir) {
    var i = y * p.size + x;
    p.cells[i] = rotMask(p.cells[i], dir);
    return p;
  }

  function solvedCopy(p) {
    var q = copy(p);
    q.cells = p.solution.slice();
    return q;
  }

  function generate(size, seed) {
    var rnd = mulberry32(seed);
    var n = size, total = n * n, src = sourceFor(n), sIdx = src.y * n + src.x;
    var cells = new Array(total), inTree = new Array(total), i;
    for (i = 0; i < total; i++) { cells[i] = 0; inTree[i] = false; }
    // Randomised growth: mix of newest-first (long corridors) and random (branches).
    var frontier = [sIdx];
    inTree[sIdx] = true;
    while (frontier.length) {
      var k = rnd() < 0.55 ? frontier.length - 1 : Math.floor(rnd() * frontier.length);
      var cur = frontier[k], cx = cur % n, cy = (cur - cx) / n;
      var opts = [];
      for (var d = 0; d < 4; d++) {
        var nx = cx + DIRS[d].dx, ny = cy + DIRS[d].dy;
        if (nx >= 0 && ny >= 0 && nx < n && ny < n && !inTree[ny * n + nx]) opts.push(d);
      }
      if (!opts.length) { frontier.splice(k, 1); continue; }
      var dd = opts[Math.floor(rnd() * opts.length)], ni = (cy + DIRS[dd].dy) * n + cx + DIRS[dd].dx;
      cells[cur] |= DIRS[dd].bit; cells[ni] |= DIRS[dd].opp;
      inTree[ni] = true; frontier.push(ni);
    }
    var outlets = new Array(total);
    for (i = 0; i < total; i++) outlets[i] = i !== sIdx && bitCount(cells[i]) === 1;
    var p = { size: n, cells: cells.slice(), solution: cells.slice(), outlets: outlets, source: src };
    // Scramble; retry until not already solved.
    for (var tries = 0; tries < 50; tries++) {
      for (i = 0; i < total; i++) {
        var turns = Math.floor(rnd() * 4);
        p.cells[i] = cells[i];
        for (var t = 0; t < turns; t++) p.cells[i] = rotMask(p.cells[i], 1);
      }
      if (!isSolved(p)) return p;
    }
    // Fallback (practically unreachable): turn a rotatable tile until unsolved.
    for (i = 0; i < total && isSolved(p); i++) {
      for (var r = 0; r < 3 && isSolved(p); r++) p.cells[i] = rotMask(p.cells[i], 1);
    }
    return p;
  }

  var api = { generate: generate, rotate: rotate, isSolved: isSolved, solvedCopy: solvedCopy, connected: connected, tileType: tileType, N: N, E: E, S: S, W: W };
  if (typeof module === "object" && module.exports) module.exports = api; else window.FlowlinePuzzle = api;
})();
