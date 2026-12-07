(function () {
  "use strict";

  var W = 960, H = 540;
  var STEP = 1 / 60;
  var RESTART_LOCK = 0.5;
  var CX = 480, CY = 292;
  var R_START = 240, R_END = 90, SHRINK_TIME = 45;
  var RING_R = 22, ACCEL = 720, FRICTION = 2.0, MAX_SPEED = 350, OVER_DECAY = 3;
  var DASH_IMPULSE = 430, DASH_COOLDOWN = 1.5, REST = 0.9;
  var WIN_ROUNDS = 3, COUNTDOWN = 3, ROUND_END_TIME = 1.3, FALL_TIME = 0.45;
  var KEY_BEST = "fp:sumo:best", KEY_STREAK = "fp:sumo:streak", KEY_MUTED = "fp:sumo:muted";
  var FONT = '"Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif';
  var COLORS = [
    { main: "#35e0ff", dark: "#0e5c6b", name: "P1" },
    { main: "#ffa94d", dark: "#6b3d0e", name: "P2" },
  ];

  var canvas = document.getElementById("c");
  var ctx = canvas.getContext("2d");
  var cw = 0, ch = 0, dpr = 1, scale = 1, offX = 0, offY = 0;

  // ---------- storage ----------
  function load(key) { try { return window.localStorage.getItem(key); } catch (e) { return null; } }
  function save(key, v) { try { window.localStorage.setItem(key, String(v)); } catch (e) { /* ignore */ } }
  function loadCount(key) {
    var n = parseInt(load(key), 10);
    return (n > 0 && n < 100000) ? n : 0;
  }
  var best = loadCount(KEY_BEST);
  var streak = loadCount(KEY_STREAK);
  if (streak > best) best = streak;
  var muted = load(KEY_MUTED) === "1";

  // ---------- audio ----------
  var actx = null;
  function audio() {
    if (!actx) {
      try { var AC = window.AudioContext || window.webkitAudioContext; if (AC) actx = new AC(); } catch (e) { actx = null; }
    }
    if (actx && actx.state === "suspended") { try { actx.resume(); } catch (e) { /* ignore */ } }
    return actx;
  }
  function tone(freq, endFreq, dur, type, vol, delay) {
    if (muted) return;
    var a = audio(); if (!a) return;
    try {
      var t0 = a.currentTime + (delay || 0);
      var o = a.createOscillator(), g = a.createGain();
      o.type = type || "square";
      o.frequency.setValueAtTime(freq, t0);
      if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.1, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(a.destination);
      o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) { /* ignore */ }
  }
  var lastBump = 0;
  var sfx = {
    bump: function (s) { var n = performance.now(); if (n - lastBump < 80) return; lastBump = n; tone(180 + s * 0.2, 90, 0.09, "triangle", Math.min(0.2, 0.05 + s / 2500)); },
    dash: function () { tone(300, 900, 0.12, "sawtooth", 0.06); },
    beep: function () { tone(520, 520, 0.12, "square", 0.07); },
    go: function () { tone(780, 1040, 0.25, "square", 0.08); },
    fall: function () { tone(420, 70, 0.45, "sawtooth", 0.12); },
    round: function () { tone(523, 0, 0.1, "triangle", 0.1); tone(659, 0, 0.14, "triangle", 0.1, 0.1); },
    win: function () { tone(523, 0, 0.1, "triangle", 0.1); tone(659, 0, 0.1, "triangle", 0.1, 0.1); tone(784, 0, 0.1, "triangle", 0.1, 0.2); tone(1047, 0, 0.25, "triangle", 0.1, 0.3); },
    lose: function () { tone(330, 70, 0.5, "sawtooth", 0.13); },
    pause: function () { tone(440, 330, 0.08, "triangle", 0.08); },
    toggle: function () { tone(660, 880, 0.07, "triangle", 0.07); },
    select: function () { tone(600, 900, 0.08, "triangle", 0.08); },
  };

  // ---------- input ----------
  var KEYS = {
    KeyW: 1, KeyA: 1, KeyS: 1, KeyD: 1, KeyQ: 1,
    ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1, Slash: 1, ShiftRight: 1,
    Space: 1, Enter: 1, NumpadEnter: 1, Escape: 1, KeyP: 1, KeyM: 1, KeyT: 1,
    Digit1: 1, Digit2: 1, Numpad1: 1, Numpad2: 1,
  };
  var held = {};
  var dashQueued = [false, false];

  // ---------- state ----------
  var mode = 1;            // 1 or 2 players (last chosen / highlighted)
  var state = "title";     // title | countdown | play | roundEnd | matchEnd
  var paused = false;
  var scores = [0, 0];
  var roundNo = 1;
  var timer = 0;           // state timer (seconds)
  var playTime = 0;
  var radius = R_START;
  var rings = [];
  var banner = "";
  var matchWinner = -1;
  var matchStreakText = "";
  var lock = 0;
  var shake = 0;
  var sparks = [];
  var ai = { t: 0, ix: 0, iy: 0, seen: { x: 0, y: 0 }, wantDash: false };

  function makeRing(i) {
    var dir = i === 0 ? -1 : 1;
    return { x: CX + dir * 150, y: CY, vx: 0, vy: 0, fx: -dir, fy: 0, cd: 0, out: false, fall: 0, id: i };
  }
  function resetRound() {
    rings = [makeRing(0), makeRing(1)];
    radius = R_START; playTime = 0; sparks = [];
    dashQueued = [false, false];
    ai.t = 0.3; ai.ix = 0; ai.iy = 0; ai.wantDash = false;
  }
  function startMatch(m) {
    mode = m;
    scores = [0, 0]; roundNo = 1; matchWinner = -1;
    resetRound();
    state = "countdown"; timer = COUNTDOWN; paused = false;
    sfx.select();
  }
  function toTitle() { state = "title"; paused = false; }

  function streakLevel() { return Math.min(streak, 8); }

  // ---------- CPU ----------
  function cpuThink(me, opp) {
    var lvl = streakLevel();
    ai.t = Math.max(0.09, 0.24 - 0.016 * lvl);
    ai.seen.x = opp.x; ai.seen.y = opp.y;
    var ox = ai.seen.x - CX, oy = ai.seen.y - CY;
    var ol = Math.hypot(ox, oy) || 1;
    var nx = ox / ol, ny = oy / ol;               // outward direction at the opponent
    var mx = me.x - CX, my = me.y - CY;
    var md = Math.hypot(mx, my);
    var margin = 52 - 2 * lvl;
    var tx, ty, charging = false;
    // relation of me to the opponent along the outward line
    var rx = me.x - ai.seen.x, ry = me.y - ai.seen.y;
    var along = rx * nx + ry * ny;               // <0 : I'm on the inner side
    var lateral = Math.abs(rx * -ny + ry * nx);
    var dist = Math.hypot(rx, ry);
    if (along < 0 && lateral < 34) {
      tx = ai.seen.x + nx * 20; ty = ai.seen.y + ny * 20; charging = true;   // push outward
    } else {
      tx = ai.seen.x - nx * (RING_R * 2 + 14); ty = ai.seen.y - ny * (RING_R * 2 + 14); // get inside of them
    }
    var dx = tx - me.x, dy = ty - me.y;
    // swing wide around the opponent instead of bumping into them
    if (!charging && dist < 120) {
      var px = -ry, py = rx; var pl = Math.hypot(px, py) || 1;
      var side = ((tx - me.x) * px + (ty - me.y) * py) >= 0 ? 1 : -1;
      dx += side * px / pl * 80; dy += side * py / pl * 80;
    }
    var vOut = (me.vx * mx + me.vy * my) / (md || 1);
    var danger = md > radius - margin || (md > radius - margin - 40 && vOut > 140);
    if (danger) { dx = -mx; dy = -my; charging = false; }
    var dl = Math.hypot(dx, dy) || 1;
    var power = 0.85 + 0.15 * Math.min(1, lvl / 5);
    ai.ix = dx / dl * power; ai.iy = dy / dl * power;
    ai.wantDash = false;
    if (charging && !danger && me.cd <= 0 && dist < 130 + 6 * lvl && dist > 30) {
      var fwdx = ai.ix, fwdy = ai.iy;
      var endx = me.x + fwdx * 170 - CX, endy = me.y + fwdy * 170 - CY;
      var safe = Math.hypot(endx, endy) < radius + 40 || dist < 70;
      if (safe && Math.random() < 0.45 + 0.07 * lvl) ai.wantDash = true;
    }
  }

  // ---------- physics ----------
  function inputFor(i) {
    if (mode === 1 && i === 1) return { x: ai.ix, y: ai.iy };
    var l, r, u, d;
    if (i === 0) {
      l = held.KeyA; r = held.KeyD; u = held.KeyW; d = held.KeyS;
      if (mode === 1) { l = l || held.ArrowLeft; r = r || held.ArrowRight; u = u || held.ArrowUp; d = d || held.ArrowDown; }
    }
    else { l = held.ArrowLeft; r = held.ArrowRight; u = held.ArrowUp; d = held.ArrowDown; }
    var x = (r ? 1 : 0) - (l ? 1 : 0), y = (d ? 1 : 0) - (u ? 1 : 0);
    var n = Math.hypot(x, y);
    if (n > 0) { x /= n; y /= n; }
    return { x: x, y: y };
  }

  function moveRing(g, dt, inp) {
    if (g.out) {
      g.x += g.vx * dt; g.y += g.vy * dt; g.fall += dt;
      return;
    }
    var has = inp.x !== 0 || inp.y !== 0;
    if (has) { g.vx += inp.x * ACCEL * dt; g.vy += inp.y * ACCEL * dt; g.fx = inp.x; g.fy = inp.y; }
    var k = Math.exp(-FRICTION * dt);
    g.vx *= k; g.vy *= k;
    var sp = Math.hypot(g.vx, g.vy);
    if (sp > MAX_SPEED) {
      var s2 = MAX_SPEED + (sp - MAX_SPEED) * Math.exp(-OVER_DECAY * dt);
      g.vx *= s2 / sp; g.vy *= s2 / sp;
    }
    if (g.cd > 0) g.cd = Math.max(0, g.cd - dt);
    g.x += g.vx * dt; g.y += g.vy * dt;
  }

  function tryDash(g, inp) {
    if (g.out || g.cd > 0) return;
    var dx = inp.x, dy = inp.y;
    if (dx === 0 && dy === 0) { dx = g.fx; dy = g.fy; }
    var l = Math.hypot(dx, dy) || 1;
    g.vx += dx / l * DASH_IMPULSE; g.vy += dy / l * DASH_IMPULSE;
    g.cd = DASH_COOLDOWN;
    sfx.dash();
    for (var i = 0; i < 6; i++) sparks.push({ x: g.x, y: g.y, vx: -dx / l * 120 + (Math.random() - 0.5) * 80, vy: -dy / l * 120 + (Math.random() - 0.5) * 80, life: 0.3, max: 0.3, c: COLORS[g.id].main });
  }

  function collide(a, b) {
    var dx = b.x - a.x, dy = b.y - a.y;
    var d = Math.hypot(dx, dy), min = RING_R * 2;
    if (d >= min) return;
    var nx, ny;
    if (d < 0.001) { nx = 1; ny = 0; d = 0; } else { nx = dx / d; ny = dy / d; }
    var push = (min - d) / 2;
    a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
    var rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;   // closing speed along normal
    if (rel > 0) {
      var j = (1 + REST) * rel / 2;                         // equal masses
      a.vx -= j * nx; a.vy -= j * ny; b.vx += j * nx; b.vy += j * ny;
      sfx.bump(rel);
      shake = Math.min(6, shake + rel / 120);
      var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      for (var i = 0; i < 5; i++) sparks.push({ x: mx, y: my, vx: (Math.random() - 0.5) * 220, vy: (Math.random() - 0.5) * 220, life: 0.25, max: 0.25, c: "#ffffff" });
    }
  }

  function finishRound(loser) {   // loser: 0, 1 or -1 for draw
    state = "roundEnd"; timer = ROUND_END_TIME;
    if (loser === -1) {
      banner = "Draw - replaying the round";
      sfx.fall();
    } else {
      var w = 1 - loser;
      scores[w]++;
      banner = playerName(w) + " takes the round";
      sfx.fall();
      setTimeout(function () { if (state === "roundEnd") sfx.round(); }, 350);
    }
  }
  function playerName(i) {
    if (mode === 1) return i === 0 ? "You" : "CPU";
    return "Player " + (i + 1);
  }

  function endMatch(w) {
    state = "matchEnd"; lock = RESTART_LOCK; matchWinner = w;
    if (mode === 1) {
      if (w === 0) {
        streak++;
        if (streak > best) { best = streak; save(KEY_BEST, best); }
        save(KEY_STREAK, streak);
        matchStreakText = "Win streak: " + streak + "   Best: " + best;
        sfx.win();
      } else {
        var lost = streak;
        streak = 0; save(KEY_STREAK, 0);
        matchStreakText = (lost > 0 ? "Streak of " + lost + " ended.  " : "") + "Win streak: 0   Best: " + best;
        sfx.lose();
      }
    } else { matchStreakText = ""; sfx.win(); }
  }

  function update(dt) {
    for (var i = 0; i < sparks.length; i++) { var s = sparks[i]; s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt; }
    sparks = sparks.filter(function (s) { return s.life > 0; });
    shake = Math.max(0, shake - 30 * dt);
    if (lock > 0) lock = Math.max(0, lock - dt);

    if (state === "countdown") {
      var before = Math.ceil(timer);
      timer -= dt;
      var after = Math.ceil(timer);
      if (after !== before && after > 0) sfx.beep();
      if (timer <= 0) { state = "play"; sfx.go(); }
      return;
    }
    if (state !== "play" && state !== "roundEnd") return;

    if (state === "play") {
      playTime += dt;
      radius = R_START - (R_START - R_END) * Math.min(1, playTime / SHRINK_TIME);
      if (mode === 1) { ai.t -= dt; if (ai.t <= 0) cpuThink(rings[1], rings[0]); }
    } else {
      timer -= dt;
    }
    var inps = [inputFor(0), inputFor(1)];
    if (state === "play") {
      for (var p = 0; p < 2; p++) {
        var want = dashQueued[p] || (p === 1 && mode === 1 && ai.wantDash);
        if (want) { tryDash(rings[p], inps[p]); if (p === 1) ai.wantDash = false; }
        dashQueued[p] = false;
      }
    }
    // after the round is decided, nobody steers
    var none = { x: 0, y: 0 };
    moveRing(rings[0], dt, state === "play" ? inps[0] : none);
    moveRing(rings[1], dt, state === "play" ? inps[1] : none);
    if (!rings[0].out && !rings[1].out) collide(rings[0], rings[1]);

    if (state === "play") {
      var o = [false, false];
      for (var q = 0; q < 2; q++) {
        var g = rings[q];
        if (Math.hypot(g.x - CX, g.y - CY) > radius) o[q] = true;
      }
      if (o[0] || o[1]) {
        for (var z = 0; z < 2; z++) if (o[z]) { rings[z].out = true; rings[z].fall = 0; }
        finishRound(o[0] && o[1] ? -1 : (o[0] ? 0 : 1));
      }
    } else if (state === "roundEnd" && timer <= 0) {
      if (scores[0] >= WIN_ROUNDS) endMatch(0);
      else if (scores[1] >= WIN_ROUNDS) endMatch(1);
      else {
        if (banner.indexOf("Draw") !== 0) roundNo++;
        resetRound(); state = "countdown"; timer = COUNTDOWN;
      }
    }
  }

  // ---------- input handling ----------
  function setPaused(p) {
    if (p === paused) return;
    if (p && (state === "title" || state === "matchEnd")) return;
    paused = p; sfx.pause();
    if (p) { held = {}; }
  }
  function activate() {   // Space / Enter / click on title or end screen
    if (state === "title") startMatch(mode);
    else if (state === "matchEnd" && lock <= 0) startMatch(mode);
  }

  window.addEventListener("keydown", function (e) {
    var c = e.code;
    if (!KEYS[c]) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;   // leave browser shortcuts alone
    e.preventDefault();
    audio();
    if (e.repeat) {   // auto-repeat restores a still-held direction after pause/blur; no one-shot actions
      if (!paused && state !== "title" && state !== "matchEnd") held[c] = true;
      return;
    }
    if (c === "KeyM") { muted = !muted; save(KEY_MUTED, muted ? "1" : "0"); sfx.toggle(); return; }
    if (c === "KeyP" || c === "Escape") {
      if (state === "matchEnd") { if (c === "Escape" && lock <= 0) toTitle(); return; }
      if (state === "title") return;
      setPaused(!paused);
      return;
    }
    if (paused) { if (c === "KeyT") toTitle(); return; }
    if (state === "title") {
      if (c === "Digit1" || c === "Numpad1") startMatch(1);
      else if (c === "Digit2" || c === "Numpad2") startMatch(2);
      else if (c === "ArrowUp" || c === "ArrowDown" || c === "KeyW" || c === "KeyS") { mode = mode === 1 ? 2 : 1; sfx.toggle(); }
      else if (c === "Space" || c === "Enter" || c === "NumpadEnter") activate();
      return;
    }
    if (state === "matchEnd") {
      if (lock > 0) return;
      if (c === "Space" || c === "Enter" || c === "NumpadEnter") activate();
      else if (c === "KeyT") toTitle();
      return;
    }
    held[c] = true;
    if (c === "KeyQ") dashQueued[0] = true;
    if (c === "Slash" || c === "ShiftRight") dashQueued[mode === 2 ? 1 : 0] = true;
  });
  window.addEventListener("keyup", function (e) {
    if (KEYS[e.code]) { e.preventDefault(); held[e.code] = false; }
  });
  window.addEventListener("blur", function () {
    held = {};
    if (state !== "title" && state !== "matchEnd") setPaused(true);
  });
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { held = {}; if (state !== "title" && state !== "matchEnd") setPaused(true); }
  });

  function toLogical(e) {
    var r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left - offX * r.width / cw) / (scale * r.width / cw), y: (e.clientY - r.top - offY * r.height / ch) / (scale * r.height / ch) };
  }
  var optionRects = [{ m: 1, x: 250, y: 300, w: 220, h: 64 }, { m: 2, x: 490, y: 300, w: 220, h: 64 }];
  canvas.addEventListener("mousedown", function (e) {
    window.focus(); canvas.focus(); audio();
    var p = toLogical(e);
    if (paused) { setPaused(false); return; }
    if (state === "title") {
      for (var i = 0; i < optionRects.length; i++) {
        var o = optionRects[i];
        if (p.x >= o.x && p.x <= o.x + o.w && p.y >= o.y && p.y <= o.y + o.h) { startMatch(o.m); return; }
      }
    } else if (state === "matchEnd") activate();
  });
  canvas.addEventListener("mousemove", function (e) {
    if (state !== "title") return;
    var p = toLogical(e);
    for (var i = 0; i < optionRects.length; i++) {
      var o = optionRects[i];
      if (p.x >= o.x && p.x <= o.x + o.w && p.y >= o.y && p.y <= o.y + o.h) mode = o.m;
    }
  });

  // ---------- rendering ----------
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = window.innerWidth, h = window.innerHeight;
    canvas.width = Math.max(1, Math.round(w * dpr)); canvas.height = Math.max(1, Math.round(h * dpr));
    cw = canvas.width; ch = canvas.height;
    scale = Math.min(cw / W, ch / H);
    offX = (cw - W * scale) / 2; offY = (ch - H * scale) / 2;
  }
  window.addEventListener("resize", resize);
  document.addEventListener("fullscreenchange", resize);

  function text(str, x, y, size, color, align, weight) {
    ctx.font = (weight || "bold") + " " + size + "px " + FONT;
    ctx.fillStyle = color; ctx.textAlign = align || "center"; ctx.textBaseline = "middle";
    ctx.fillText(str, x, y);
  }

  function drawRing(g) {
    var col = COLORS[g.id];
    var sc = g.out ? Math.max(0, 1 - g.fall / FALL_TIME) : 1;
    if (sc <= 0) return;
    ctx.save();
    ctx.translate(g.x, g.y); ctx.scale(sc, sc);
    ctx.globalAlpha = g.out ? sc : 1;
    // body
    ctx.beginPath(); ctx.arc(0, 0, RING_R, 0, Math.PI * 2);
    ctx.fillStyle = col.main; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = "#ffffff"; ctx.globalAlpha *= 0.85; ctx.stroke();
    ctx.globalAlpha = g.out ? sc : 1;
    // shape marker: circle for P1, square for P2, plus a letter
    ctx.fillStyle = col.dark;
    if (g.id === 0) { ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill(); }
    else { ctx.fillRect(-12, -12, 24, 24); }
    text(String(g.id + 1), 0, 1, 17, col.main, "center");
    // facing notch
    var fl = Math.hypot(g.fx, g.fy) || 1;
    ctx.beginPath(); ctx.arc(g.fx / fl * (RING_R - 1), g.fy / fl * (RING_R - 1), 4, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff"; ctx.fill();
    ctx.restore();
    if (!g.out) {
      // dash cooldown meter
      var bw = 36, bx = g.x - bw / 2, by = g.y + RING_R + 7;
      ctx.fillStyle = "rgba(0,0,0,0.55)"; ctx.fillRect(bx - 1, by - 1, bw + 2, 7);
      var f = 1 - g.cd / DASH_COOLDOWN;
      ctx.fillStyle = f >= 1 ? "#ffffff" : col.main; ctx.fillRect(bx, by, bw * f, 5);
    }
  }

  function drawArena() {
    // void
    ctx.fillStyle = "#07080f"; ctx.fillRect(0, 0, W, H);
    var sx = 0, sy = 0;
    if (shake > 0.3) { sx = (Math.random() - 0.5) * shake; sy = (Math.random() - 0.5) * shake; }
    ctx.save(); ctx.translate(sx, sy);
    // faint outline of the final size
    ctx.beginPath(); ctx.arc(CX, CY, R_END, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(120,140,220,0.18)"; ctx.setLineDash([6, 8]); ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
    // platform
    var warn = state === "play" && radius <= R_END + 0.5;
    ctx.beginPath(); ctx.arc(CX, CY, radius, 0, Math.PI * 2);
    ctx.fillStyle = "#1c2346"; ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = warn ? "#ff8a9a" : "#5b6cc4"; ctx.stroke();
    ctx.beginPath(); ctx.arc(CX, CY, Math.max(10, radius - 22), 0, Math.PI * 2);
    ctx.lineWidth = 2; ctx.strokeStyle = "rgba(120,140,220,0.25)"; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(CX - 8, CY); ctx.lineTo(CX + 8, CY); ctx.moveTo(CX, CY - 8); ctx.lineTo(CX, CY + 8);
    ctx.stroke();
    // rings (fallen ones under)
    var order = rings.slice().sort(function (a, b) { return (b.out ? 1 : 0) - (a.out ? 1 : 0); });
    for (var i = 0; i < order.length; i++) drawRing(order[i]);
    for (var k = 0; k < sparks.length; k++) {
      var s = sparks[k]; ctx.globalAlpha = Math.max(0, s.life / s.max);
      ctx.fillStyle = s.c; ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawPips(i, x, align) {
    for (var r = 0; r < WIN_ROUNDS; r++) {
      var px = x + (align === "left" ? r * 26 : -r * 26);
      ctx.beginPath(); ctx.arc(px, 62, 9, 0, Math.PI * 2);
      if (r < scores[i]) { ctx.fillStyle = COLORS[i].main; ctx.fill(); }
      else { ctx.lineWidth = 2; ctx.strokeStyle = COLORS[i].main; ctx.stroke(); }
    }
  }

  function drawHud() {
    text(playerName(0), 24, 30, 20, COLORS[0].main, "left");
    text(playerName(1), W - 24, 30, 20, COLORS[1].main, "right");
    drawPips(0, 34, "left"); drawPips(1, W - 34, "right");
    text("Round " + roundNo, W / 2, 28, 18, "#c9d0f5", "center");
    text(scores[0] + " - " + scores[1], W / 2, 54, 20, "#ffffff", "center");
    // shrink bar
    var f = state === "play" || state === "roundEnd" ? Math.min(1, playTime / SHRINK_TIME) : 0;
    ctx.fillStyle = "rgba(255,255,255,0.1)"; ctx.fillRect(W / 2 - 80, 74, 160, 5);
    ctx.fillStyle = "#8f9cf0"; ctx.fillRect(W / 2 - 80, 74, 160 * (1 - f), 5);
    text(muted ? "Muted (M)" : "", W - 24, H - 16, 13, "#7d86b8", "right", "normal");
    text("P: pause", 24, H - 16, 13, "#7d86b8", "left", "normal");
  }

  function overlay(a) { ctx.fillStyle = "rgba(5,6,14," + a + ")"; ctx.fillRect(0, 0, W, H); }

  function drawTitle() {
    text("SUMO RINGS", W / 2, 90, 64, "#ffffff", "center");
    text("Shove your rival off the shrinking platform. First to " + WIN_ROUNDS + " rounds wins.", W / 2, 148, 20, "#c9d0f5", "center", "normal");
    var labels = ["1 Player  (key 1)", "2 Players  (key 2)"];
    for (var i = 0; i < 2; i++) {
      var o = optionRects[i], sel = mode === o.m;
      ctx.fillStyle = sel ? "#2a3470" : "#151a38"; ctx.fillRect(o.x, o.y, o.w, o.h);
      ctx.lineWidth = sel ? 4 : 2; ctx.strokeStyle = sel ? "#8f9cf0" : "#3a447f"; ctx.strokeRect(o.x, o.y, o.w, o.h);
      text(labels[i], o.x + o.w / 2, o.y + o.h / 2, 22, sel ? "#ffffff" : "#aab3e8", "center");
    }
    text("Click an option, press 1 / 2, or choose with Up/Down and press Enter", W / 2, 388, 15, "#8f9cf0", "center", "normal");
    text("P1:  W A S D move,  Q dash   (1 Player: arrow keys and / also work)", W / 2, 424, 18, COLORS[0].main, "center");
    text("P2:  Arrow keys move,  /  (or Right Shift) dash", W / 2, 452, 18, COLORS[1].main, "center");
    text("1 Player: you are P1 against the computer.   Dash recharges in 1.5 s.   M: mute", W / 2, 484, 15, "#8f9cf0", "center", "normal");
    text("Win streak vs computer: " + streak + "     Best streak: " + best, W / 2, 516, 18, "#ffe08a", "center");
  }

  function drawOverlays() {
    if (state === "countdown") {
      var n = Math.ceil(timer);
      var frac = timer - Math.floor(timer);
      text(String(n), W / 2, CY, 120 + frac * 40, "rgba(255,255,255," + (0.5 + frac * 0.5) + ")", "center");
    }
    if (state === "roundEnd") {
      ctx.fillStyle = "rgba(5,6,14,0.55)"; ctx.fillRect(0, CY - 44, W, 88);
      text(banner, W / 2, CY, 40, "#ffffff", "center");
    }
    if (paused) {
      overlay(0.7);
      text("PAUSED", W / 2, 210, 64, "#ffffff", "center");
      text("P / Escape / click: resume", W / 2, 280, 22, "#c9d0f5", "center", "normal");
      text("T: quit to title (match is abandoned)", W / 2, 318, 18, "#8f9cf0", "center", "normal");
      text("M: mute", W / 2, 350, 18, "#8f9cf0", "center", "normal");
    }
  }

  function drawMatchEnd() {
    overlay(0.72);
    var w = matchWinner;
    var title = mode === 1 ? (w === 0 ? "YOU WIN!" : "CPU WINS") : "PLAYER " + (w + 1) + " WINS!";
    text(title, W / 2, 170, 66, COLORS[w].main, "center");
    text("Rounds " + scores[0] + " - " + scores[1], W / 2, 235, 26, "#ffffff", "center");
    if (mode === 1) text(matchStreakText, W / 2, 285, 24, "#ffe08a", "center");
    if (lock > 0) {
      text("...", W / 2, 360, 24, "#8f9cf0", "center");
    } else {
      text("Space / Enter / click: rematch (" + (mode === 1 ? "1 Player" : "2 Players") + ")", W / 2, 360, 22, "#ffffff", "center");
      text("Escape or T: back to title", W / 2, 396, 18, "#8f9cf0", "center", "normal");
    }
  }

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, cw, ch);
    ctx.setTransform(scale, 0, 0, scale, offX, offY);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    if (state === "title") {
      ctx.fillStyle = "#07080f"; ctx.fillRect(0, 0, W, H);
      ctx.beginPath(); ctx.arc(CX, 330, 230, 0, Math.PI * 2); ctx.fillStyle = "#10152e"; ctx.fill();
      drawTitle();
      ctx.restore();
      return;
    }
    drawArena();
    drawHud();
    drawOverlays();
    if (state === "matchEnd") drawMatchEnd();
    ctx.restore();
  }

  // ---------- loop ----------
  var last = 0, acc = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!last) last = ts;
    var dt = Math.min(0.1, (ts - last) / 1000); last = ts;
    if (!paused) {
      acc += dt;
      while (acc >= STEP) { update(STEP); acc -= STEP; }
    } else acc = 0;
    render();
  }
  resize();
  canvas.focus();
  requestAnimationFrame(frame);
})();
