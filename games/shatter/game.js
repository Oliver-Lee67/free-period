(function () {
  "use strict";

  var LV = window.ShatterLevels;
  var W = 800, H = 600;
  var STEP = 1 / 60;
  var TOP = 44;                       // bottom edge of the HUD strip = top wall
  var BW = 60, BH = 22, BX0 = 40, BY0 = 76;
  var PAD_Y = 556, PAD_H = 14, PAD_W = 100, PAD_WIDE = 168, PAD_SPEED = 560;
  var BALL_R = 7, MAX_BALLS = 8;
  var DROP_CHANCE = 0.12;
  var LASER_TIME = 8, WIDE_TIME = 12, SLOW_TIME = 10, SLOW_MUL = 0.65;
  var RESTART_LOCK = 0.5;
  var START_LIVES = 3;
  var KEY_BEST = "fp:shatter:best", KEY_MUTED = "fp:shatter:muted";
  var FONT = '"Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif';
  var ROW_COLORS = ["#ff5d73", "#ff8a4c", "#ffc247", "#7be07b", "#35e0ff", "#7a8cff", "#c78bff"];

  var canvas = document.getElementById("c");
  var ctx = canvas.getContext("2d");
  var cw = 0, ch = 0, dpr = 1, scale = 1, offX = 0, offY = 0;

  // ---------- storage ----------
  function load(key) { try { return window.localStorage.getItem(key); } catch (e) { return null; } }
  function save(key, v) { try { window.localStorage.setItem(key, v); } catch (e) { /* ignore */ } }
  var best = parseInt(load(KEY_BEST), 10) || 0;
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
      g.gain.exponentialRampToValueAtTime(vol || 0.1, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(a.destination);
      o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) { /* ignore */ }
  }
  var sfx = {
    paddle: function () { tone(220, 330, 0.07, "triangle", 0.12); },
    wall: function () { tone(160, 150, 0.04, "triangle", 0.06); },
    brick: function (row) { tone(420 + (row % 7) * 60, 0, 0.07, "square", 0.07); },
    tough: function () { tone(300, 260, 0.06, "square", 0.07); },
    steel: function () { tone(900, 700, 0.06, "sine", 0.08); },
    power: function () { tone(500, 1000, 0.14, "triangle", 0.1); tone(750, 1500, 0.14, "triangle", 0.08, 0.08); },
    laser: function () { tone(1100, 300, 0.1, "sawtooth", 0.05); },
    lose: function () { tone(300, 60, 0.4, "sawtooth", 0.14); },
    clear: function () { tone(523, 0, 0.1, "triangle", 0.1); tone(659, 0, 0.1, "triangle", 0.1, 0.1); tone(784, 0, 0.1, "triangle", 0.1, 0.2); tone(1047, 0, 0.22, "triangle", 0.1, 0.3); },
    over: function () { tone(330, 80, 0.6, "sawtooth", 0.14); tone(165, 50, 0.7, "square", 0.1, 0.1); },
    start: function () { tone(330, 660, 0.12, "triangle", 0.1); },
    pause: function () { tone(440, 330, 0.08, "triangle", 0.08); },
  };

  // ---------- game state ----------
  var state = "title"; // title | play | paused | clear | over
  var pausedFrom = "play";
  var level, score, lives, bricks, left, balls, powerups, bullets, particles, floaters;
  var padX, padW, padTarget;
  var tWide, tSlow, tLaser, fireCd, firing;
  var clearT, overT, newBest, shake;
  var keyL = false, keyR = false;
  var bgStars = [];
  for (var i = 0; i < 60; i++) bgStars.push({ x: Math.random() * W, y: Math.random() * H, s: 1 + Math.floor(Math.random() * 2), a: 0.1 + Math.random() * 0.3 });

  function levelSpeed(n) { return Math.min(640, 330 + (n - 1) * 20); }

  function buildLevel(n) {
    var grid = LV.layout(n);
    bricks = []; left = 0;
    for (var r = 0; r < grid.length; r++) {
      for (var c = 0; c < grid[r].length; c++) {
        var ch = grid[r].charAt(c);
        if (ch === ".") continue;
        var type = ch === "#" ? "steel" : ch === "2" ? "tough" : "normal";
        bricks.push({ x: BX0 + c * BW, y: BY0 + r * BH, row: r, type: type, hp: type === "tough" ? 2 : 1, alive: true });
        if (type !== "steel") left++;
      }
    }
  }

  function newBall(stuck) {
    return { x: padX, y: PAD_Y - BALL_R - 1, vx: 0, vy: 0, stuck: !!stuck, trail: [] };
  }

  function resetField() {
    balls = [newBall(true)];
    powerups = []; bullets = [];
    tWide = tSlow = tLaser = 0; fireCd = 0;
    padW = PAD_W;
  }

  function startGame() {
    level = 1; score = 0; lives = START_LIVES;
    particles = []; floaters = []; shake = 0; newBest = false; clearT = 0; overT = 0;
    padX = W / 2; padTarget = W / 2;
    buildLevel(level);
    resetField();
    state = "play";
    sfx.start();
  }

  function addScore(n) {
    score += n;
    if (score > best) { best = score; save(KEY_BEST, String(best)); newBest = true; }
  }

  // ---------- input ----------
  function launch() {
    var any = false;
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (b.stuck) {
        b.stuck = false;
        var a = (Math.random() - 0.5) * 0.5; // slight random angle from vertical
        if (Math.abs(a) < 0.15) a = a < 0 ? -0.15 : 0.15;
        var sp = levelSpeed(level);
        b.vx = Math.sin(a) * sp; b.vy = -Math.cos(a) * sp;
        any = true;
      }
    }
    return any;
  }

  function primary() {
    audio();
    if (state === "title") startGame();
    else if (state === "paused") resume();
    else if (state === "over") { if (overT >= RESTART_LOCK) startGame(); }
    else if (state === "play") { if (!launch()) firing = true; }
  }
  function confirmKey() {
    audio();
    if (state === "title") startGame();
    else if (state === "paused") resume();
    else if (state === "over" && overT >= RESTART_LOCK) startGame();
  }
  function pause() { if (state === "play" || state === "clear") { pausedFrom = state; state = "paused"; firing = false; sfx.pause(); } }
  function resume() { if (state === "paused") { state = pausedFrom; lastTime = 0; } }
  function togglePause() { if (state === "paused") resume(); else pause(); }
  function setMuted(m) { muted = m; save(KEY_MUTED, m ? "1" : "0"); }

  window.addEventListener("keydown", function (e) {
    var k = e.code;
    if (e.ctrlKey || e.metaKey || e.altKey) return;   // leave browser shortcuts alone
    if (k === "Space" || k === "ArrowLeft" || k === "ArrowRight" || k === "ArrowUp" || k === "ArrowDown" || k === "Enter") e.preventDefault();
    if (k === "ArrowLeft") keyL = true;
    else if (k === "ArrowRight") keyR = true;
    else if (k === "Space") { if (!e.repeat) primary(); }
    else if (k === "Enter") { if (!e.repeat) confirmKey(); }
    else if (k === "KeyP" || k === "Escape") { if (!e.repeat && state !== "title" && state !== "over") togglePause(); }
    else if (k === "KeyM") { if (!e.repeat) setMuted(!muted); }
  });
  window.addEventListener("keyup", function (e) {
    if (e.code === "ArrowLeft") keyL = false;
    else if (e.code === "ArrowRight") keyR = false;
    else if (e.code === "Space") firing = false;
  });
  window.addEventListener("blur", function () { keyL = keyR = false; firing = false; pause(); });
  document.addEventListener("visibilitychange", function () { if (document.hidden) pause(); });

  function logicalX(e) {
    var r = canvas.getBoundingClientRect();
    var px = (e.clientX - r.left) * (canvas.width / (r.width || 1));
    return (px - offX) / scale;
  }
  canvas.addEventListener("pointermove", function (e) { padTarget = logicalX(e); mouseMode = true; });
  canvas.addEventListener("pointerdown", function (e) {
    e.preventDefault();
    try { window.focus(); canvas.focus(); } catch (err) { /* ignore */ }
    padTarget = logicalX(e); mouseMode = true;
    primary();
  });
  canvas.addEventListener("pointerup", function () { firing = false; });
  canvas.addEventListener("pointercancel", function () { firing = false; });
  canvas.addEventListener("contextmenu", function (e) { e.preventDefault(); });
  var mouseMode = false;

  // ---------- simulation ----------
  function burst(x, y, n, color, power) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, s = (0.3 + Math.random()) * power;
      particles.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.35 + Math.random() * 0.4, size: 2 + Math.random() * 3, color: color });
    }
  }
  function floater(x, y, str, color) { floaters.push({ x: x, y: y, str: str, color: color, life: 0.9 }); }

  function brickColor(b) { return ROW_COLORS[b.row % ROW_COLORS.length]; }

  function damage(b, bx, by, bullet) {
    if (b.type === "steel") { sfx.steel(); burst(bx, by, 4, "#c8cfe8", 120); return; }
    b.hp--;
    if (b.hp > 0) { sfx.tough(); burst(bx, by, 5, "#ffffff", 140); return; }
    b.alive = false; left--;
    addScore(b.type === "tough" ? 25 : 10);
    sfx.brick(b.row);
    burst(b.x + BW / 2, b.y + BH / 2, 10, brickColor(b), 220);
    if (Math.random() < DROP_CHANCE) dropPower(b.x + BW / 2, b.y + BH / 2);
    if (left <= 0) levelCleared();
  }

  var KINDS = ["wide", "multi", "slow", "laser"];
  var KIND_INFO = {
    wide: { label: "W", color: "#35e0ff" },
    multi: { label: "x3", color: "#ffc247" },
    slow: { label: "S", color: "#7be07b" },
    laser: { label: "L", color: "#ff5d73" },
  };
  function dropPower(x, y) { powerups.push({ x: x, y: y, kind: KINDS[Math.floor(Math.random() * KINDS.length)] }); }

  function applyPower(kind) {
    addScore(50); sfx.power();
    floater(padX, PAD_Y - 24, "+50", "#ffffff");
    if (kind === "wide") tWide = WIDE_TIME;
    else if (kind === "slow") tSlow = SLOW_TIME;
    else if (kind === "laser") { tLaser = LASER_TIME; fireCd = 0; }
    else if (kind === "multi") {
      var src = balls.filter(function (b) { return !b.stuck; });
      if (!src.length) src = balls;
      var base = src[0], n = 0;
      for (var d = -1; d <= 1; d += 2) {
        if (balls.length >= MAX_BALLS) break;
        var a = Math.atan2(base.vy, base.vx) + d * 0.5;
        var sp = Math.hypot(base.vx, base.vy) || levelSpeed(level);
        balls.push({ x: base.x, y: base.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, stuck: base.stuck, trail: [] });
        n++;
      }
    }
  }

  function levelCleared() {
    state = "clear"; clearT = 0;
    var bonus = 100 * level;
    addScore(bonus);
    floater(W / 2, 300, "Level clear  +" + bonus, "#ffc247");
    sfx.clear();
  }

  function nextLevel() {
    level++;
    buildLevel(level);
    resetField();
    state = "play";
  }

  function loseLife() {
    lives--; shake = 8; sfx.lose();
    if (lives <= 0) {
      state = "over"; overT = 0; firing = false;
      if (newBest) save(KEY_BEST, String(best));
      sfx.over();
      return;
    }
    resetField();
  }

  // keep ball direction away from pure horizontal/vertical; constant speed
  function fixBall(b, speed) {
    var sp = Math.hypot(b.vx, b.vy) || 1;
    var nx = b.vx / sp, ny = b.vy / sp;
    var minX = 0.14, minY = 0.28;
    if (Math.abs(nx) < minX) { nx = (nx < 0 || (nx === 0 && Math.random() < 0.5)) ? -minX : minX; ny = (ny < 0 ? -1 : 1) * Math.sqrt(1 - nx * nx); }
    if (Math.abs(ny) < minY) { ny = (ny < 0 ? -minY : minY); nx = (nx < 0 ? -1 : 1) * Math.sqrt(1 - ny * ny); }
    b.vx = nx * speed; b.vy = ny * speed;
  }

  function stepBall(b, dt, speed) {
    var dist = speed * dt, n = Math.max(1, Math.ceil(dist / 3)), d = dist / n;
    var hitSomething = false;
    for (var s = 0; s < n; s++) {
      var sp = Math.hypot(b.vx, b.vy) || 1;
      b.x += b.vx / sp * d; b.y += b.vy / sp * d;
      // walls
      if (b.x < BALL_R) { b.x = BALL_R; b.vx = Math.abs(b.vx); hitSomething = true; sfx.wall(); }
      else if (b.x > W - BALL_R) { b.x = W - BALL_R; b.vx = -Math.abs(b.vx); hitSomething = true; sfx.wall(); }
      if (b.y < TOP + BALL_R) { b.y = TOP + BALL_R; b.vy = Math.abs(b.vy); hitSomething = true; sfx.wall(); }
      // paddle
      var pTop = PAD_Y;
      if (b.vy > 0 && b.y + BALL_R >= pTop && b.y - BALL_R < pTop + PAD_H && b.x > padX - padW / 2 - BALL_R && b.x < padX + padW / 2 + BALL_R) {
        var rel = Math.max(-1, Math.min(1, (b.x - padX) / (padW / 2)));
        var sgn = rel < -0.02 ? -1 : rel > 0.02 ? 1 : (b.vx < 0 ? -1 : 1);
        var ang = sgn * (12 + Math.abs(rel) * 50) * Math.PI / 180; // 12..62 degrees from vertical
        b.vx = Math.sin(ang) * speed; b.vy = -Math.cos(ang) * speed;
        b.y = pTop - BALL_R;
        sfx.paddle(); hitSomething = true;
      }
      // bricks: handle the deepest overlap per sub-step
      var bestB = null, bestPen = 0, bnx = 0, bny = 0;
      for (var i = 0; i < bricks.length; i++) {
        var br = bricks[i];
        if (!br.alive) continue;
        if (b.x + BALL_R < br.x || b.x - BALL_R > br.x + BW || b.y + BALL_R < br.y || b.y - BALL_R > br.y + BH) continue;
        var cx = Math.max(br.x, Math.min(b.x, br.x + BW)), cy = Math.max(br.y, Math.min(b.y, br.y + BH));
        var dx = b.x - cx, dy = b.y - cy, dd = Math.hypot(dx, dy);
        if (dd >= BALL_R) continue;
        var nx, ny, pen;
        if (dd > 0.0001) { nx = dx / dd; ny = dy / dd; pen = BALL_R - dd; }
        else { // centre inside the brick: push out along the nearest face
          var l = b.x - br.x, r = br.x + BW - b.x, t = b.y - br.y, bt = br.y + BH - b.y, m = Math.min(l, r, t, bt);
          nx = 0; ny = 0;
          if (m === l) nx = -1; else if (m === r) nx = 1; else if (m === t) ny = -1; else ny = 1;
          pen = BALL_R + m;
        }
        if (pen > bestPen) { bestPen = pen; bestB = br; bnx = nx; bny = ny; }
      }
      if (bestB) {
        b.x += bnx * bestPen; b.y += bny * bestPen;
        var dot = b.vx * bnx + b.vy * bny;
        if (dot < 0) { b.vx -= 2 * dot * bnx; b.vy -= 2 * dot * bny; }
        hitSomething = true;
        damage(bestB, b.x - bnx * BALL_R, b.y - bny * BALL_R);
        if (state !== "play") return false;
      }
      if (hitSomething) { fixBall(b, speed); hitSomething = false; }
    }
    return true;
  }

  function step() {
    if (state === "title") return;
    if (state === "over") { overT += STEP; stepFx(); return; }
    if (state === "paused") return;
    if (state === "clear") {
      clearT += STEP; stepFx();
      if (clearT >= 1.5) nextLevel();
      return;
    }

    // paddle
    var tw = tWide > 0 ? PAD_WIDE : PAD_W;
    padW += (tw - padW) * Math.min(1, STEP * 12);
    if (keyL || keyR) {
      padX += ((keyR ? 1 : 0) - (keyL ? 1 : 0)) * PAD_SPEED * STEP;
      padTarget = padX; mouseMode = false;
    } else if (mouseMode) padX = padTarget;
    padX = Math.max(padW / 2, Math.min(W - padW / 2, padX));
    if (tWide > 0) tWide -= STEP;
    if (tSlow > 0) tSlow -= STEP;
    if (tLaser > 0) tLaser -= STEP;

    // laser
    if (fireCd > 0) fireCd -= STEP;
    if (tLaser > 0 && firing && fireCd <= 0) {
      bullets.push({ x: padX - padW / 2 + 8, y: PAD_Y - 4 }, { x: padX + padW / 2 - 8, y: PAD_Y - 4 });
      fireCd = 0.28; sfx.laser();
    }
    for (var i = bullets.length - 1; i >= 0; i--) {
      var bu = bullets[i];
      bu.y -= 720 * STEP;
      var dead = bu.y < TOP;
      for (var k = 0; k < bricks.length && !dead; k++) {
        var br = bricks[k];
        if (br.alive && bu.x > br.x && bu.x < br.x + BW && bu.y > br.y && bu.y < br.y + BH) { dead = true; damage(br, bu.x, bu.y); if (state !== "play") return; }
      }
      if (dead) bullets.splice(i, 1);
    }

    // balls
    var sp = levelSpeed(level) * (tSlow > 0 ? SLOW_MUL : 1);
    for (var j = balls.length - 1; j >= 0; j--) {
      var b = balls[j];
      if (b.stuck) { b.x = padX; b.y = PAD_Y - BALL_R - 1; continue; }
      b.trail.push({ x: b.x, y: b.y }); if (b.trail.length > 6) b.trail.shift();
      if (!stepBall(b, STEP, sp)) return;
      if (b.y - BALL_R > H) balls.splice(j, 1);
    }
    if (!balls.length) { loseLife(); return; }

    // power-ups
    for (var p = powerups.length - 1; p >= 0; p--) {
      var pu = powerups[p];
      pu.y += 130 * STEP;
      if (pu.y > PAD_Y - 6 && pu.y < PAD_Y + PAD_H + 14 && Math.abs(pu.x - padX) < padW / 2 + 14) { applyPower(pu.kind); powerups.splice(p, 1); }
      else if (pu.y > H + 20) powerups.splice(p, 1);
    }
    stepFx();
  }

  function stepFx() {
    shake *= 0.9;
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life -= STEP; p.x += p.vx * STEP; p.y += p.vy * STEP; p.vx *= 0.96; p.vy = p.vy * 0.96 + 4;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (var j = floaters.length - 1; j >= 0; j--) {
      var f = floaters[j]; f.life -= STEP; f.y -= 30 * STEP;
      if (f.life <= 0) floaters.splice(j, 1);
    }
  }

  // ---------- rendering ----------
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cw = canvas.clientWidth || window.innerWidth; ch = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.max(1, Math.floor(cw * dpr)); canvas.height = Math.max(1, Math.floor(ch * dpr));
    scale = Math.min(canvas.width / W, canvas.height / H);
    offX = (canvas.width - W * scale) / 2; offY = (canvas.height - H * scale) / 2;
    render();
  }
  window.addEventListener("resize", resize);
  document.addEventListener("fullscreenchange", resize);

  function text(str, x, y, size, color, align, weight) {
    ctx.font = (weight || "600") + " " + size + "px " + FONT;
    ctx.textAlign = align || "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = color; ctx.fillText(str, x, y);
  }
  function rrect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function drawBrick(b) {
    var x = b.x + 1, y = b.y + 1, w = BW - 2, h = BH - 2;
    if (b.type === "steel") {
      ctx.fillStyle = "#6b7494"; rrect(x, y, w, h, 3); ctx.fill();
      ctx.fillStyle = "#9aa3c7"; ctx.fillRect(x + 2, y + 2, w - 4, 3);
      ctx.fillStyle = "#4a5170"; ctx.fillRect(x + 2, y + h - 5, w - 4, 3);
      ctx.fillStyle = "#c8cfe8"; ctx.fillRect(x + 6, y + h / 2 - 1, 4, 3); ctx.fillRect(x + w - 10, y + h / 2 - 1, 4, 3);
      return;
    }
    var col = brickColor(b);
    ctx.fillStyle = col; rrect(x, y, w, h, 3); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.28)"; ctx.fillRect(x + 2, y + 2, w - 4, 4);
    ctx.fillStyle = "rgba(0,0,0,0.22)"; ctx.fillRect(x + 2, y + h - 5, w - 4, 3);
    if (b.type === "tough") {
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2; rrect(x + 3, y + 3, w - 6, h - 6, 2); ctx.stroke();
      if (b.hp === 1) { // cracked
        ctx.strokeStyle = "rgba(0,0,0,0.65)"; ctx.lineWidth = 2; ctx.beginPath();
        ctx.moveTo(x + w * 0.35, y + 2); ctx.lineTo(x + w * 0.5, y + h * 0.5); ctx.lineTo(x + w * 0.42, y + h - 2);
        ctx.moveTo(x + w * 0.5, y + h * 0.5); ctx.lineTo(x + w * 0.7, y + h * 0.7); ctx.stroke();
      }
    }
  }

  function drawField() {
    ctx.fillStyle = "#0a0c1a"; ctx.fillRect(0, 0, W, H);
    for (var i = 0; i < bgStars.length; i++) { var s = bgStars[i]; ctx.fillStyle = "rgba(255,255,255," + s.a + ")"; ctx.fillRect(s.x, s.y, s.s, s.s); }
    // walls
    ctx.fillStyle = "#1b2040"; ctx.fillRect(0, 0, W, TOP);
    ctx.fillStyle = "#35e0ff"; ctx.fillRect(0, TOP - 2, W, 2);
    if (!bricks) return;
    for (var k = 0; k < bricks.length; k++) if (bricks[k].alive) drawBrick(bricks[k]);
  }

  function drawPaddle() {
    var x = padX - padW / 2;
    if (tLaser > 0) {
      ctx.fillStyle = "#ff5d73"; ctx.fillRect(x + 2, PAD_Y - 8, 8, 10); ctx.fillRect(x + padW - 10, PAD_Y - 8, 8, 10);
    }
    ctx.shadowColor = "#35e0ff"; ctx.shadowBlur = 12;
    ctx.fillStyle = "#35e0ff"; rrect(x, PAD_Y, padW, PAD_H, 7); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(255,255,255,0.55)"; ctx.fillRect(x + 8, PAD_Y + 2, padW - 16, 3);
  }

  function drawBalls() {
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      for (var t = 0; t < b.trail.length; t++) {
        ctx.fillStyle = "rgba(255,255,255," + (0.05 + t * 0.03) + ")";
        ctx.beginPath(); ctx.arc(b.trail[t].x, b.trail[t].y, BALL_R * (0.4 + t * 0.08), 0, 6.3); ctx.fill();
      }
      ctx.shadowColor = "#ffffff"; ctx.shadowBlur = 10;
      ctx.fillStyle = tSlow > 0 ? "#9af09a" : "#ffffff";
      ctx.beginPath(); ctx.arc(b.x, b.y, BALL_R, 0, 6.3); ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  function drawPowerups() {
    for (var i = 0; i < powerups.length; i++) {
      var p = powerups[i], info = KIND_INFO[p.kind];
      ctx.fillStyle = info.color; rrect(p.x - 18, p.y - 9, 36, 18, 9); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.8)"; ctx.lineWidth = 1.5; rrect(p.x - 18, p.y - 9, 36, 18, 9); ctx.stroke();
      text(info.label, p.x, p.y + 1, 13, "#0a0c1a", "center", "800");
    }
    ctx.fillStyle = "#ff9aa8";
    for (var j = 0; j < bullets.length; j++) ctx.fillRect(bullets[j].x - 1.5, bullets[j].y - 8, 3, 12);
  }

  function drawFx() {
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 3));
      ctx.fillStyle = p.color; ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    for (var j = 0; j < floaters.length; j++) {
      var f = floaters[j];
      ctx.globalAlpha = Math.min(1, f.life * 2);
      text(f.str, f.x, f.y, f.str.length > 6 ? 28 : 16, f.color, "center", "800");
    }
    ctx.globalAlpha = 1;
  }

  function hud() {
    text("Score " + score, 16, 22, 18, "#ffffff", "left", "700");
    text("Best " + Math.max(best, score), 190, 22, 14, "#9aa3c7", "left");
    text("Level " + level, W / 2 + 30, 22, 18, "#ffc247", "center", "700");
    for (var i = 0; i < lives; i++) {
      ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(W - 20 - i * 22, 22, 6, 0, 6.3); ctx.fill();
    }
    if (muted) text("MUTED", W - 100, 22, 12, "#9aa3c7", "right");
    // active power-up timers
    var bars = [["wide", tWide, WIDE_TIME], ["slow", tSlow, SLOW_TIME], ["laser", tLaser, LASER_TIME]], x = 16;
    for (var j = 0; j < bars.length; j++) {
      if (bars[j][1] > 0) {
        var info = KIND_INFO[bars[j][0]];
        ctx.fillStyle = "rgba(255,255,255,0.12)"; ctx.fillRect(x, H - 14, 70, 5);
        ctx.fillStyle = info.color; ctx.fillRect(x, H - 14, 70 * bars[j][1] / bars[j][2], 5);
        text(info.label === "x3" ? "" : info.label, x + 76, H - 11, 11, info.color, "left", "700");
        x += 100;
      }
    }
  }

  function panel(h) {
    ctx.fillStyle = "rgba(7,8,15,0.74)"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(20,24,48,0.94)"; rrect(W / 2 - 270, H / 2 - h / 2, 540, h, 16); ctx.fill();
    ctx.strokeStyle = "#35e0ff"; ctx.lineWidth = 2; rrect(W / 2 - 270, H / 2 - h / 2, 540, h, 16); ctx.stroke();
  }

  var cursorMode = "";
  function setCursor() {   // hide the pointer only during active play
    var want = state === "play" ? "none" : "default";
    if (want !== cursorMode) { cursorMode = want; canvas.style.cursor = want; }
  }

  function render() {
    setCursor();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#07080f"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, offX, offY);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    if (shake > 0.3) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    drawField();
    if (state !== "title") {
      drawPowerups(); drawPaddle(); drawBalls(); drawFx(); hud();
      if (state === "play" && balls[0] && balls[0].stuck) {
        var ready = 0.6 + 0.4 * Math.sin(performance.now() / 280);
        ctx.globalAlpha = ready; text(level === 1 && score === 0 ? "Click or press Space to launch" : "Space / click to launch", W / 2, 500, 17, "#ffffff"); ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    if (state === "title") {
      panel(380);
      text("SHATTER", W / 2, H / 2 - 140, 62, "#35e0ff", "center", "800");
      text("Break every brick. Steel stays.", W / 2, H / 2 - 88, 18, "#c9d0f0");
      text("Mouse or Left / Right  -  move paddle", W / 2, H / 2 - 44, 17, "#ffffff");
      text("Space or click  -  launch ball / fire laser", W / 2, H / 2 - 16, 17, "#ffffff");
      text("W wide   x3 multi-ball   S slow   L laser", W / 2, H / 2 + 18, 15, "#ffc247");
      text("P / Esc  -  pause      M  -  mute" + (muted ? " (muted)" : ""), W / 2, H / 2 + 50, 15, "#9aa3c7");
      text("Best: " + best, W / 2, H / 2 + 94, 24, "#ffc247", "center", "700");
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(performance.now() / 300);
      text("Press Space, Enter or click to start", W / 2, H / 2 + 142, 18, "#ffffff"); ctx.globalAlpha = 1;
    } else if (state === "paused") {
      panel(170);
      text("PAUSED", W / 2, H / 2 - 40, 44, "#ffffff", "center", "800");
      text("Press P, Esc, Space or click to resume", W / 2, H / 2 + 20, 18, "#c9d0f0");
      text("M toggles sound", W / 2, H / 2 + 52, 15, "#9aa3c7");
    } else if (state === "over") {
      panel(300);
      text("GAME OVER", W / 2, H / 2 - 104, 46, "#ff5d73", "center", "800");
      text("Reached level " + level, W / 2, H / 2 - 64, 16, "#9aa3c7");
      text("" + score, W / 2, H / 2 - 12, 58, "#ffffff", "center", "800");
      text(newBest ? "New best!" : "Best: " + best, W / 2, H / 2 + 42, 22, newBest ? "#ffc247" : "#c9d0f0", "center", "700");
      var rd = overT >= RESTART_LOCK;
      ctx.globalAlpha = rd ? 0.6 + 0.4 * Math.sin(performance.now() / 300) : 0.35;
      text("Press Space, Enter or click to retry", W / 2, H / 2 + 100, 18, "#ffffff"); ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  // ---------- main loop ----------
  var lastTime = 0, acc = 0;
  function frame(now) {
    if (lastTime) acc += Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;
    while (acc >= STEP) { step(); acc -= STEP; }
    render();
    window.requestAnimationFrame(frame);
  }

  level = 1; score = 0; lives = START_LIVES; particles = []; floaters = []; shake = 0; newBest = false; clearT = 0; overT = 0;
  padX = W / 2; padTarget = W / 2; padW = PAD_W;
  buildLevel(1); resetField();
  state = "title";
  resize();
  try { window.focus(); canvas.focus(); } catch (e) { /* ignore */ }
  window.requestAnimationFrame(frame);
})();
