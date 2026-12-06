/*
 * Flipside obstacle generator (pure logic, no DOM).
 *
 * THE PASSABILITY GUARANTEE lives in two small, separate pieces so a reviewer can check it:
 *   1. gapNeeded(speed)      - how much clear horizontal space a side switch needs.
 *   2. placeNextPiece(...)   - the ONLY place that decides where the next obstacle goes.
 *   (checkPassable() re-verifies any obstacle list from scratch; the tests use it.)
 *
 * Model: every obstacle sits on a surface ("floor" or "ceil") and forbids that surface over [x, x+w].
 * The player must therefore be on the OPPOSITE surface while passing it (requiredSide).
 * Two neighbouring obstacles that need the same side impose no timing at all.
 * Two neighbouring obstacles that need different sides need a flip in between, and a flip takes
 * FLIP_TIME seconds to cross the lane, so the clear distance between them must be at least
 * the distance run during a flip plus a human reaction window plus the player's own width.
 * Speeds used are padded by SPEED_MARGIN because chunks are built before the player reaches them
 * (and the game keeps speeding up).
 */
(function () {
  "use strict";

  var PLAYER = 36; // player square size, px
  var FLIP_TIME = 0.4; // seconds to cross the lane (game gravity is tuned to this)
  var REACT_TIME = 0.3; // seconds of slack to see the next obstacle and press flip
  var SPEED_MARGIN = 40; // px/s added for speed gained between generation and arrival
  var MIN_SAME_SIDE = 70; // minimum spacing between obstacles that need the same side
  var SPIKE_W = 36;
  var SPIKE_H = 38;

  function gapNeeded(speed) {
    return (speed + SPEED_MARGIN) * (FLIP_TIME + REACT_TIME) + PLAYER;
  }

  function requiredSide(o) {
    return o.side === "floor" ? "ceil" : "floor";
  }

  function randInt(rng, lo, hi) {
    return lo + Math.floor(rng() * (hi - lo + 1));
  }

  function makeObstacle(rng, side) {
    var r = rng();
    if (r < 0.45) {
      var teeth = randInt(rng, 1, 3);
      return { type: "spike", side: side, w: teeth * SPIKE_W, h: SPIKE_H, teeth: teeth };
    }
    if (r < 0.72) return { type: "gap", side: side, w: randInt(rng, 120, 260), h: 0 };
    return { type: "block", side: side, w: randInt(rng, 60, 140), h: randInt(rng, 70, 110) };
  }

  /*
   * THE generator rule. Given where the last obstacle ended and which side the player must be on
   * there, choose the next obstacle and its x. Mutates nothing; returns the obstacle with x set.
   * `ease` in 0..1 is the amount of extra breathing room (1 = start of run, 0 = full speed).
   */
  function placeNextPiece(rng, speed, lastEnd, lastReq, ease) {
    var side = rng() < 0.5 ? "floor" : "ceil";
    var o = makeObstacle(rng, side);
    var extra = rng() * (120 + 380 * ease);
    var need = requiredSide(o) === lastReq ? MIN_SAME_SIDE : gapNeeded(speed);
    o.x = Math.round(lastEnd + need + extra);
    return o;
  }

  function createGenerator(rng) {
    var startX = 700; // runway before the first obstacle (world px)
    var state = { lastEnd: startX, lastReq: "floor" }; // player starts on the floor
    return {
      startX: startX,
      get lastEnd() {
        return state.lastEnd;
      },
      next: function (speed) {
        var ease = Math.max(0, Math.min(1, (700 - speed) / 400));
        var count = randInt(rng, 2, 4);
        var list = [];
        var chunkStart = state.lastEnd;
        for (var i = 0; i < count; i++) {
          var o = placeNextPiece(rng, speed, state.lastEnd, state.lastReq, ease);
          list.push(o);
          state.lastEnd = o.x + o.w;
          state.lastReq = requiredSide(o);
        }
        return { startX: chunkStart, endX: state.lastEnd, obstacles: list };
      },
    };
  }

  /*
   * Independent verifier. obstacles: any list; startX: where the player starts (needs side "floor").
   * speedFn(o) optionally gives the speed to use for the gap in front of obstacle o.
   */
  function checkPassable(obstacles, speed, startX, speedFn) {
    var list = obstacles.slice().sort(function (a, b) {
      return a.x - b.x;
    });
    var prevEnd = startX;
    var prevReq = "floor";
    for (var i = 0; i < list.length; i++) {
      var o = list[i];
      var req = requiredSide(o);
      var gap = o.x - prevEnd;
      if (gap < 0) return { ok: false, reason: "overlap at x=" + o.x };
      var need = req === prevReq ? 0 : gapNeeded(speedFn ? speedFn(o) : speed);
      if (gap < need) return { ok: false, reason: "gap " + gap + " < " + need + " at x=" + o.x };
      prevEnd = o.x + o.w;
      prevReq = req;
    }
    return { ok: true };
  }

  var api = {
    PLAYER: PLAYER,
    FLIP_TIME: FLIP_TIME,
    REACT_TIME: REACT_TIME,
    SPEED_MARGIN: SPEED_MARGIN,
    SPIKE_W: SPIKE_W,
    SPIKE_H: SPIKE_H,
    gapNeeded: gapNeeded,
    requiredSide: requiredSide,
    placeNextPiece: placeNextPiece,
    createGenerator: createGenerator,
    checkPassable: checkPassable,
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else window.FlipsideChunks = api;
})();
