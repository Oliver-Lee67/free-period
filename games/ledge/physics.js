/*
 * Ledge physics: a pure, deterministic simulation (no DOM, no randomness).
 *   LedgePhysics.createState(rows)  -> state for a level (array of 17 strings)
 *   LedgePhysics.step(state, input, dt) -> array of events ("jump", "walljump", "land", "died", "exit")
 * input = { left, right, jumpHeld, jumpPressed }; dt is normally 1/60.
 * All units are pixels and seconds; one map tile is 32 px.
 */
(function () {
  "use strict";

  var TILE = 32, COLS = 30, ROWS = 17;
  var C = {
    TILE: TILE,
    PW: 20, PH: 28,          // player hitbox
    RUN: 200,                // run speed, px/s
    ACC_GROUND: 2400, ACC_AIR: 1500,
    GRAVITY: 1800,
    JUMP: 620,               // jump launch speed (full height 106.8 px = 3.3 tiles)
    CUT: 240,                // upward speed kept when jump is released early
    WALL_JUMP_V: 560, WALL_JUMP_PUSH: 230, WALL_LOCK: 0.16,
    SLIDE: 90,               // wall-slide fall speed
    MAX_FALL: 800,
    COYOTE: 0.1, BUFFER: 0.1,
    PLAT_SPEED: 90, PLAT_W: 64, PLAT_H: 16,
  };

  function isMarker(ch) { return ch === "|" || ch === "-"; }

  function createState(rows) {
    var solid = [], spikes = [], plats = [], start = null, exit = null;
    for (var r = 0; r < ROWS; r++) {
      var row = rows[r] || "";
      var srow = [];
      for (var c = 0; c < COLS; c++) {
        var ch = row.charAt(c) || "#";
        srow.push(ch);
        var x = c * TILE, y = r * TILE;
        if (ch === "^") spikes.push({ x: x + 6, y: y + 14, w: 20, h: 18 });
        else if (ch === "v") spikes.push({ x: x + 6, y: y, w: 20, h: 18 });
        else if (ch === "<") spikes.push({ x: x + 14, y: y + 6, w: 18, h: 20 });
        else if (ch === ">") spikes.push({ x: x, y: y + 6, w: 18, h: 20 });
        else if (ch === "S") start = { x: x + (TILE - C.PW) / 2, y: y + TILE - C.PH };
        else if (ch === "E") exit = { x: x + 4, y: y, w: 24, h: TILE };
        else if ((ch === "H" || ch === "V") && row.charAt(c + 1) === ch) {
          plats.push({ type: ch, x0: x, y0: y, x: x, y: y, w: C.PLAT_W, h: C.PLAT_H, dir: ch === "H" ? 1 : -1, dx: 0, dy: 0 });
          srow[c] = "."; srow.push("."); c++;
        }
      }
      solid.push(srow);
    }
    var s = {
      grid: solid, spikes: spikes, plats: plats, start: start, exit: exit,
      x: 0, y: 0, vx: 0, vy: 0, onGround: false, platIdx: -1, wall: 0, wallT: 0, wallSide: 0,
      coyote: 0, buffer: 0, lock: 0, face: 1, frame: 0, deaths: 0, done: false,
    };
    reset(s);
    return s;
  }

  function reset(s) {
    s.x = s.start.x; s.y = s.start.y; s.vx = 0; s.vy = 0;
    s.onGround = true; s.platIdx = -1; s.wall = 0; s.wallT = 0; s.wallSide = 0;
    s.coyote = 0; s.buffer = 0; s.lock = 0;
    for (var i = 0; i < s.plats.length; i++) {
      var p = s.plats[i]; p.x = p.x0; p.y = p.y0; p.dir = p.type === "H" ? 1 : -1;
    }
  }

  function cell(s, c, r) {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return "#";
    return s.grid[r][c];
  }

  // Solid rectangles (wall tiles and platforms) overlapping the box.
  function solidsIn(s, x, y, w, h, out) {
    var c0 = Math.floor(x / TILE), c1 = Math.floor((x + w - 1e-6) / TILE);
    var r0 = Math.floor(y / TILE), r1 = Math.floor((y + h - 1e-6) / TILE);
    for (var r = r0; r <= r1; r++) for (var c = c0; c <= c1; c++) {
      if (cell(s, c, r) === "#") out.push({ x: c * TILE, y: r * TILE, w: TILE, h: TILE, p: -1 });
    }
    for (var i = 0; i < s.plats.length; i++) {
      var p = s.plats[i];
      if (x < p.x + p.w && x + w > p.x && y < p.y + p.h && y + h > p.y) out.push({ x: p.x, y: p.y, w: p.w, h: p.h, p: i });
    }
    return out;
  }

  function moveX(s, dx) {
    if (!dx) return false;
    s.x += dx;
    var hits = solidsIn(s, s.x, s.y, C.PW, C.PH, []), hit = false;
    for (var i = 0; i < hits.length; i++) {
      var r = hits[i];
      if (dx > 0) s.x = Math.min(s.x, r.x - C.PW); else s.x = Math.max(s.x, r.x + r.w);
      hit = true;
    }
    return hit;
  }
  function moveY(s, dy) {
    if (!dy) return false;
    s.y += dy;
    var hits = solidsIn(s, s.x, s.y, C.PW, C.PH, []), hit = false;
    for (var i = 0; i < hits.length; i++) {
      var r = hits[i];
      if (dy > 0) s.y = Math.min(s.y, r.y - C.PH); else s.y = Math.max(s.y, r.y + r.h);
      hit = true;
    }
    return hit;
  }

  function platBlocked(s, p, x, y) {
    var marker = p.type === "H" ? "|" : "-";
    var c0 = Math.floor(x / TILE), c1 = Math.floor((x + p.w - 1e-6) / TILE);
    var r0 = Math.floor(y / TILE), r1 = Math.floor((y + p.h - 1e-6) / TILE);
    for (var r = r0; r <= r1; r++) for (var c = c0; c <= c1; c++) {
      var ch = cell(s, c, r);
      if (ch === "#" || ch === marker) return true;
    }
    return false;
  }

  function overlapsPlayer(s, p) {
    return s.x < p.x + p.w && s.x + C.PW > p.x && s.y < p.y + p.h && s.y + C.PH > p.y;
  }

  // Returns true if the player got crushed.
  function movePlatforms(s, dt) {
    var crushed = false;
    for (var i = 0; i < s.plats.length; i++) {
      var p = s.plats[i];
      var d = p.dir * C.PLAT_SPEED * dt;
      var nx = p.type === "H" ? p.x + d : p.x, ny = p.type === "V" ? p.y + d : p.y;
      if (platBlocked(s, p, nx, ny)) { p.dir = -p.dir; p.dx = 0; p.dy = 0; continue; }
      var riding = s.platIdx === i && s.onGround;
      p.dx = nx - p.x; p.dy = ny - p.y; p.x = nx; p.y = ny;
      if (riding) {
        if (p.dy) moveY(s, p.dy);
        if (p.dx) moveX(s, p.dx);
        if (overlapsPlayer(s, p)) crushed = true;
      } else if (overlapsPlayer(s, p)) {
        // pushed by a platform
        if (p.dx) { s.x = p.dx > 0 ? p.x + p.w : p.x - C.PW; }
        if (p.dy) { s.y = p.dy > 0 ? p.y + p.h : p.y - C.PH; }
        var hits = solidsIn(s, s.x, s.y, C.PW, C.PH, []);
        for (var k = 0; k < hits.length; k++) if (hits[k].p < 0) crushed = true;
      }
    }
    return crushed;
  }

  function rectHit(s, r) {
    // player's hitbox shrunk by 3 px each side for hazards
    var x = s.x + 3, y = s.y + 3, w = C.PW - 6, h = C.PH - 6;
    return x < r.x + r.w && x + w > r.x && y < r.y + r.h && y + h > r.y;
  }

  function approach(v, target, delta) {
    if (v < target) return Math.min(target, v + delta);
    return Math.max(target, v - delta);
  }

  function probe(s) {
    var hits, i;
    s.platIdx = -1;
    hits = solidsIn(s, s.x, s.y + 1, C.PW, C.PH, []);
    var ground = false;
    for (i = 0; i < hits.length; i++) if (hits[i].y >= s.y + C.PH - 1e-6) { ground = true; if (hits[i].p >= 0) s.platIdx = hits[i].p; }
    s.onGround = ground && s.vy >= 0;
    if (!s.onGround) s.platIdx = -1;
    s.wall = 0;
    if (!s.onGround) {
      if (solidsIn(s, s.x - 1, s.y, C.PW, C.PH, []).length) s.wall = -1;
      else if (solidsIn(s, s.x + 1, s.y, C.PW, C.PH, []).length) s.wall = 1;
    }
  }

  function step(s, input, dt) {
    var ev = [];
    if (s.done) return ev;
    s.frame++;
    var wasGround = s.onGround;
    var dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (dir) s.face = dir;

    var crushed = movePlatforms(s, dt);

    // timers
    s.buffer = input.jumpPressed ? C.BUFFER : Math.max(0, s.buffer - dt);
    s.coyote = s.onGround ? C.COYOTE : Math.max(0, s.coyote - dt);
    if (s.wall) { s.wallT = C.COYOTE; s.wallSide = s.wall; } else s.wallT = Math.max(0, s.wallT - dt);
    s.lock = Math.max(0, s.lock - dt);

    // jumping
    if (s.buffer > 0) {
      if (s.coyote > 0) {
        s.vy = -C.JUMP; s.coyote = 0; s.buffer = 0; s.onGround = false; s.platIdx = -1; ev.push("jump");
      } else if (s.wallT > 0) {
        s.vy = -C.WALL_JUMP_V; s.vx = -s.wallSide * C.WALL_JUMP_PUSH; s.lock = C.WALL_LOCK;
        s.buffer = 0; s.wallT = 0; s.wall = 0; s.face = -s.wallSide; ev.push("walljump");
      }
    }
    if (!input.jumpHeld && s.vy < -C.CUT) s.vy = -C.CUT;

    // horizontal control
    if (s.lock <= 0) s.vx = approach(s.vx, dir * C.RUN, (s.onGround ? C.ACC_GROUND : C.ACC_AIR) * dt);

    // gravity and wall slide
    if (!s.onGround) {
      s.vy = Math.min(C.MAX_FALL, s.vy + C.GRAVITY * dt);
      if (s.wall && s.vy > C.SLIDE && dir === s.wall) s.vy = C.SLIDE;
    }

    if (moveX(s, s.vx * dt)) s.vx = 0;
    var vyBefore = s.vy;
    if (moveY(s, s.vy * dt)) s.vy = 0;
    probe(s);
    if (s.onGround) { s.vy = 0; if (!wasGround && vyBefore > 200) ev.push("land"); }

    // hazards
    var dead = crushed;
    for (var i = 0; i < s.spikes.length && !dead; i++) if (rectHit(s, s.spikes[i])) dead = true;
    if (dead) {
      s.deaths++; reset(s); ev.push("died");
      return ev;
    }
    if (rectHit(s, s.exit)) { s.done = true; ev.push("exit"); }
    return ev;
  }

  var api = { createState: createState, step: step, constants: C };
  if (typeof module === "object" && module.exports) module.exports = api; else window.LedgePhysics = api;
})();
