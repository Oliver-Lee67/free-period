(function () {
  "use strict";

  var CH = window.FlipsideChunks;
  var W = 960, H = 540;
  var FLOOR_Y = 500, CEIL_Y = 40; // top of floor slab, bottom of ceiling slab
  var P = CH.PLAYER, HALF = P / 2;
  var PX = 200; // player's fixed screen x (centre)
  var STEP = 1 / 60;
  var SPEED_MIN = 300, SPEED_MAX = 700, RAMP_SECONDS = 90;
  // Gravity tuned so crossing the lane (travel = lane height - player size) takes FLIP_TIME at any speed.
  var TRAVEL = FLOOR_Y - CEIL_Y - P;
  var GRAV = (2 * TRAVEL) / (CH.FLIP_TIME * CH.FLIP_TIME);
  var RESTART_LOCK = 0.5; // R4: ignore restart input this long after game over
  var DYING_TIME = 0.85;
  var FLIP_BUFFER = 0.08;
  var KEY_BEST = "fp:flipside:best", KEY_MUTED = "fp:flipside:muted";
  var FONT = '"Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif';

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
      g.gain.exponentialRampToValueAtTime(vol || 0.12, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(a.destination);
      o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) { /* ignore */ }
  }
  var sfx = {
    flip: function (up) { tone(up ? 330 : 520, up ? 620 : 260, 0.12, "square", 0.08); },
    start: function () { tone(330, 660, 0.14, "triangle", 0.12); tone(660, 990, 0.16, "triangle", 0.1, 0.1); },
    die: function () { tone(240, 40, 0.5, "sawtooth", 0.18); tone(90, 30, 0.45, "square", 0.14); },
    best: function () { tone(523, 523, 0.1, "triangle", 0.1); tone(659, 659, 0.1, "triangle", 0.1, 0.1); tone(784, 784, 0.2, "triangle", 0.1, 0.2); },
    pause: function () { tone(440, 330, 0.08, "triangle", 0.08); },
  };

  // ---------- game state ----------
  var state = "title"; // title | play | paused | dying | over
  var rng = Math.random;
  var gen, obstacles, t, dist, scroll, speed;
  var py, pvy, grav, grounded, flipBuf, rot, rotTarget;
  var particles = [], trail = [];
  var shake = 0, dyingT = 0, overT = 0, newBest = false, finalM = 0, deadCause = "";
  var titleScroll = 0;
  var stars = [];
  for (var i = 0; i < 70; i++) stars.push({ x: Math.random() * W, y: Math.random() * H, z: 0.1 + Math.random() * 0.5, s: 1 + Math.floor(Math.random() * 2) });

  function speedAt(time) { return SPEED_MIN + (SPEED_MAX - SPEED_MIN) * Math.min(1, time / RAMP_SECONDS); }

  function reset() {
    gen = CH.createGenerator(rng);
    obstacles = [];
    t = 0; dist = 0; scroll = 0; speed = SPEED_MIN;
    py = FLOOR_Y - HALF; pvy = 0; grav = 1; grounded = true; flipBuf = 0; rot = 0; rotTarget = 0;
    particles = []; trail = []; shake = 0; newBest = false;
    fill();
  }

  function fill() {
    // keep obstacles generated up to ~1.5 screens ahead of the right edge
    while (gen.lastEnd < scroll + W + 900) {
      var chunk = gen.next(speed);
      for (var i = 0; i < chunk.obstacles.length; i++) obstacles.push(chunk.obstacles[i]);
    }
    while (obstacles.length && obstacles[0].x + obstacles[0].w < scroll - 100) obstacles.shift();
  }

  function startRun() {
    reset();
    state = "play";
    sfx.start();
  }

  function metres() { return Math.floor(dist / 50); }

  // ---------- input ----------
  function primary() {
    audio();
    if (state === "title") startRun();
    else if (state === "play") flipBuf = FLIP_BUFFER;
    else if (state === "paused") resume();
    else if (state === "over") { if (overT >= RESTART_LOCK) startRun(); }
  }
  function confirmKey() { // Enter: start / resume / restart, never flips
    audio();
    if (state === "title") startRun();
    else if (state === "paused") resume();
    else if (state === "over" && overT >= RESTART_LOCK) startRun();
  }
  function pause() { if (state === "play") { state = "paused"; sfx.pause(); } }
  function resume() { if (state === "paused") { state = "play"; lastTime = 0; } }
  function togglePause() { if (state === "play") pause(); else if (state === "paused") resume(); }
  function setMuted(m) { muted = m; save(KEY_MUTED, m ? "1" : "0"); }

  window.addEventListener("keydown", function (e) {
    var k = e.code;
    if (k === "Space" || k === "ArrowUp" || k === "ArrowDown" || k === "Enter") e.preventDefault();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === "Space" || k === "ArrowUp" || k === "ArrowDown") { if (!e.repeat) primary(); }
    else if (k === "Enter") { if (!e.repeat) confirmKey(); }
    else if (k === "KeyP" || k === "Escape") { if (!e.repeat) togglePause(); }
    else if (k === "KeyM") { if (!e.repeat) setMuted(!muted); }
  });
  window.addEventListener("blur", pause);
  document.addEventListener("visibilitychange", function () { if (document.hidden) pause(); });
  canvas.addEventListener("pointerdown", function (e) {
    e.preventDefault();
    try { window.focus(); canvas.focus(); } catch (err) { /* ignore */ }
    primary();
  });
  canvas.addEventListener("contextmenu", function (e) { e.preventDefault(); });

  // ---------- simulation ----------
  function supported(side, cx) {
    for (var i = 0; i < obstacles.length; i++) {
      var o = obstacles[i];
      if (o.type === "gap" && o.side === side && cx > o.x && cx < o.x + o.w) return false;
    }
    return true;
  }

  function burst(x, y, n, color, power) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, s = (0.3 + Math.random()) * power;
      particles.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5 + Math.random() * 0.5, max: 1, size: 3 + Math.random() * 5, color: color });
    }
  }

  function die(cause) {
    state = "dying"; dyingT = 0; deadCause = cause;
    finalM = metres();
    shake = 14;
    burst(PX, py, 46, "#35e0ff", 420);
    burst(PX, py, 14, "#ffffff", 260);
    sfx.die();
    if (finalM > best) { best = finalM; save(KEY_BEST, String(best)); newBest = true; }
  }

  function hits(box, o, wx) {
    // box: {x0,x1,y0,y1} in world x; returns true on lethal overlap
    var top = o.side === "floor";
    if (o.type === "block") {
      var y0 = top ? FLOOR_Y - o.h : CEIL_Y, y1 = top ? FLOOR_Y : CEIL_Y + o.h;
      return box.x1 > o.x + 1 && box.x0 < o.x + o.w - 1 && box.y1 > y0 + 1 && box.y0 < y1 - 1;
    }
    if (o.type === "spike") {
      var h = CH.SPIKE_H - 10, sy0 = top ? FLOOR_Y - h : CEIL_Y, sy1 = top ? FLOOR_Y : CEIL_Y + h;
      return box.x1 > o.x + 9 && box.x0 < o.x + o.w - 9 && box.y1 > sy0 && box.y0 < sy1;
    }
    return false;
  }

  function step() {
    if (state === "title") { titleScroll += 120 * STEP; return; }
    if (state === "over") { overT += STEP; titleScroll += 40 * STEP; stepParticles(); return; }
    if (state === "dying") {
      dyingT += STEP;
      shake *= 0.9;
      stepParticles();
      if (dyingT >= DYING_TIME) { state = "over"; overT = 0; if (newBest) sfx.best(); }
      return;
    }
    if (state !== "play") return;

    t += STEP;
    speed = speedAt(t);
    var dx = speed * STEP;
    dist += dx; scroll += dx;
    fill();

    // flip (only while touching a surface)
    if (flipBuf > 0) {
      flipBuf -= STEP;
      if (grounded) {
        grav = -grav; grounded = false; flipBuf = 0; rotTarget += Math.PI / 2;
        sfx.flip(grav < 0);
        burst(PX - HALF, py + (grav > 0 ? -HALF : HALF), 6, "#9af0ff", 160);
      }
    }

    // vertical physics
    var prevBottom = py + HALF, prevTop = py - HALF;
    if (!grounded) {
      pvy += grav * GRAV * STEP;
      py += pvy * STEP;
      var wx = scroll + PX;
      if (grav > 0 && prevBottom <= FLOOR_Y + 0.001 && py + HALF >= FLOOR_Y && supported("floor", wx)) {
        py = FLOOR_Y - HALF; pvy = 0; grounded = true;
      } else if (grav < 0 && prevTop >= CEIL_Y - 0.001 && py - HALF <= CEIL_Y && supported("ceil", wx)) {
        py = CEIL_Y + HALF; pvy = 0; grounded = true;
      }
    } else {
      // standing: fall if the ground ends under our centre
      if (!supported(grav > 0 ? "floor" : "ceil", scroll + PX)) grounded = false;
    }
    rot += (rotTarget - rot) * Math.min(1, STEP * 14);

    if (py - HALF > H + 20 || py + HALF < -20) { die("gap"); return; }

    var box = { x0: scroll + PX - HALF, x1: scroll + PX + HALF, y0: py - HALF, y1: py + HALF };
    for (var i = 0; i < obstacles.length; i++) {
      var o = obstacles[i];
      if (o.x > box.x1 + 4) break;
      if (o.x + o.w < box.x0 - 4) continue;
      if (hits(box, o)) { die(o.type); return; }
    }

    if (Math.floor(t * 60) % 2 === 0) trail.push({ x: scroll + PX, y: py, life: 1 });
    for (var j = trail.length - 1; j >= 0; j--) { trail[j].life -= STEP * 4; if (trail[j].life <= 0) trail.splice(j, 1); }
    stepParticles();
  }

  function stepParticles() {
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life -= STEP;
      p.x += p.vx * STEP; p.y += p.vy * STEP;
      p.vx *= 0.97; p.vy *= 0.97;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  // ---------- rendering ----------
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cw = canvas.clientWidth || window.innerWidth; ch = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.max(1, Math.floor(cw * dpr)); canvas.height = Math.max(1, Math.floor(ch * dpr));
    scale = Math.min(canvas.width / W, canvas.height / H);
    offX = (canvas.width - W * scale) / 2; offY = (canvas.height - H * scale) / 2;
    if (gen) render(); // repaint immediately so a resize never shows a blank frame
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

  function drawWorld(sc) {
    // background
    ctx.fillStyle = "#0b0d1c"; ctx.fillRect(0, 0, W, H);
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i], sx = (((s.x - sc * s.z) % W) + W) % W;
      ctx.fillStyle = "rgba(255,255,255," + (0.25 + s.z) + ")"; ctx.fillRect(sx, s.y, s.s, s.s);
    }
    // faint vertical grid for a sense of speed
    ctx.strokeStyle = "rgba(53,224,255,0.06)"; ctx.lineWidth = 1;
    var gs = 120, g0 = -((sc * 0.6) % gs);
    ctx.beginPath();
    for (var gx = g0; gx < W; gx += gs) { ctx.moveTo(gx, CEIL_Y); ctx.lineTo(gx, FLOOR_Y); }
    ctx.stroke();
    // lane tint shows current gravity direction
    if (state === "play" || state === "dying" || state === "paused") {
      var gr = ctx.createLinearGradient(0, CEIL_Y, 0, FLOOR_Y);
      var a = 0.1;
      if (grav > 0) { gr.addColorStop(0, "rgba(53,224,255,0)"); gr.addColorStop(1, "rgba(53,224,255," + a + ")"); }
      else { gr.addColorStop(0, "rgba(255,79,163," + a + ")"); gr.addColorStop(1, "rgba(255,79,163,0)"); }
      ctx.fillStyle = gr; ctx.fillRect(0, CEIL_Y, W, FLOOR_Y - CEIL_Y);
    }
    // slabs
    ctx.fillStyle = "#1b2040"; ctx.fillRect(0, 0, W, CEIL_Y); ctx.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);
    var list = obstacles || [];
    // gaps (void)
    for (var k = 0; k < list.length; k++) {
      var o = list[k];
      if (o.type !== "gap") continue;
      var gx0 = o.x - sc;
      if (gx0 > W || gx0 + o.w < 0) continue;
      ctx.fillStyle = "#05060d";
      if (o.side === "floor") ctx.fillRect(gx0, FLOOR_Y, o.w, H - FLOOR_Y); else ctx.fillRect(gx0, 0, o.w, CEIL_Y);
      ctx.fillStyle = "#ff4fa3";
      if (o.side === "floor") { ctx.fillRect(gx0 - 3, FLOOR_Y, 3, 14); ctx.fillRect(gx0 + o.w, FLOOR_Y, 3, 14); }
      else { ctx.fillRect(gx0 - 3, CEIL_Y - 14, 3, 14); ctx.fillRect(gx0 + o.w, CEIL_Y - 14, 3, 14); }
    }
    // lane edges (skip gaps)
    ctx.fillStyle = "#35e0ff";
    edge(FLOOR_Y - 2, "floor", sc, list); edge(CEIL_Y, "ceil", sc, list);
    // spikes and blocks
    for (var m = 0; m < list.length; m++) {
      var q = list[m], qx = q.x - sc;
      if (qx > W || qx + q.w < 0) continue;
      var onFloor = q.side === "floor", base = onFloor ? FLOOR_Y : CEIL_Y, dir = onFloor ? -1 : 1;
      if (q.type === "spike") {
        ctx.fillStyle = "#ff4fa3"; ctx.beginPath();
        for (var n = 0; n < q.teeth; n++) {
          var tx = qx + n * CH.SPIKE_W;
          ctx.moveTo(tx, base); ctx.lineTo(tx + CH.SPIKE_W / 2, base + dir * q.h); ctx.lineTo(tx + CH.SPIKE_W, base);
        }
        ctx.fill();
      } else if (q.type === "block") {
        var by = onFloor ? FLOOR_Y - q.h : CEIL_Y;
        ctx.fillStyle = "#ffb347"; ctx.fillRect(qx, by, q.w, q.h);
        ctx.fillStyle = "rgba(0,0,0,0.22)"; ctx.fillRect(qx + 6, by + 6, q.w - 12, q.h - 12);
        ctx.fillStyle = "#ffd596"; ctx.fillRect(qx, onFloor ? by : by + q.h - 4, q.w, 4);
        ctx.fillStyle = "#e0801a"; ctx.fillRect(qx, by, 4, q.h);
      }
    }
  }

  function edge(y, side, sc, list) {
    var x = 0, segs = [];
    var gaps = list.filter(function (o) { return o.type === "gap" && o.side === side; }).map(function (o) { return [o.x - sc, o.x - sc + o.w]; });
    gaps.sort(function (a, b) { return a[0] - b[0]; });
    for (var i = 0; i < gaps.length; i++) { if (gaps[i][0] > x) segs.push([x, gaps[i][0]]); x = Math.max(x, gaps[i][1]); }
    if (x < W) segs.push([x, W]);
    for (var j = 0; j < segs.length; j++) ctx.fillRect(segs[j][0], y, segs[j][1] - segs[j][0], 2);
  }

  function drawPlayer() {
    if (state === "dying" || state === "over") return;
    for (var i = 0; i < trail.length; i++) {
      var tr = trail[i];
      ctx.fillStyle = "rgba(53,224,255," + (tr.life * 0.25) + ")";
      var sz = P * (0.4 + tr.life * 0.5);
      ctx.fillRect(tr.x - scroll - sz / 2, tr.y - sz / 2, sz, sz);
    }
    ctx.save();
    ctx.translate(PX, py); ctx.rotate(rot);
    ctx.shadowColor = "#35e0ff"; ctx.shadowBlur = 16;
    ctx.fillStyle = "#35e0ff"; rrect(-HALF, -HALF, P, P, 6); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#0b0d1c"; rrect(-HALF + 8, -HALF + 8, P - 16, P - 16, 3); ctx.fill();
    ctx.fillStyle = "#ffffff"; ctx.fillRect(-HALF + 12, -HALF + 12, 5, 5);
    ctx.restore();
  }

  function drawParticles() {
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2));
      ctx.fillStyle = p.color; ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  function hud() {
    var m = state === "dying" || state === "over" ? finalM : metres();
    text(m + " m", 24, 22, 20, "#ffffff", "left", "700");
    text("Best " + Math.max(best, m) + " m", W - 24, 22, 16, "#9aa3c7", "right");
    if (muted) text("MUTED", W / 2, 22, 13, "#9aa3c7", "center");
    // speed bar
    var f = (speed - SPEED_MIN) / (SPEED_MAX - SPEED_MIN);
    ctx.fillStyle = "rgba(255,255,255,0.12)"; ctx.fillRect(W / 2 - 60, H - 22, 120, 4);
    ctx.fillStyle = "#35e0ff"; ctx.fillRect(W / 2 - 60, H - 22, 120 * Math.max(0, Math.min(1, f)), 4);
  }

  function panel(h) {
    ctx.fillStyle = "rgba(7,8,15,0.72)"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(20,24,48,0.92)"; rrect(W / 2 - 250, H / 2 - h / 2, 500, h, 16); ctx.fill();
    ctx.strokeStyle = "#35e0ff"; ctx.lineWidth = 2; rrect(W / 2 - 250, H / 2 - h / 2, 500, h, 16); ctx.stroke();
  }

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#07080f"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, offX, offY);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    var sx = 0, sy = 0;
    if (shake > 0.3) { sx = (Math.random() - 0.5) * shake; sy = (Math.random() - 0.5) * shake; }
    ctx.translate(sx, sy);
    if (state === "title") {
      var saveObs = obstacles; obstacles = [];
      drawWorld(titleScroll);
      obstacles = saveObs;
    } else {
      drawWorld(scroll);
      drawPlayer();
      drawParticles();
      hud();
    }
    ctx.restore();
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    if (state === "title") {
      panel(300);
      text("FLIPSIDE", W / 2, H / 2 - 100, 56, "#35e0ff", "center", "800");
      text("Flip gravity. Never touch the wrong side.", W / 2, H / 2 - 50, 18, "#c9d0f0");
      text("Space / click / tap  -  flip (only while on a surface)", W / 2, H / 2 - 8, 17, "#ffffff");
      text("P / Esc  -  pause      M  -  mute" + (muted ? " (muted)" : ""), W / 2, H / 2 + 22, 15, "#9aa3c7");
      text("Best: " + best + " m", W / 2, H / 2 + 64, 22, "#ffb347", "center", "700");
      var pulse = 0.6 + 0.4 * Math.sin(performance.now() / 300);
      ctx.globalAlpha = pulse; text("Press Space, Enter or click to start", W / 2, H / 2 + 104, 18, "#ffffff"); ctx.globalAlpha = 1;
    } else if (state === "paused") {
      panel(170);
      text("PAUSED", W / 2, H / 2 - 40, 44, "#ffffff", "center", "800");
      text("Press P, Esc, Space or click to resume", W / 2, H / 2 + 20, 18, "#c9d0f0");
      text("M toggles sound", W / 2, H / 2 + 52, 15, "#9aa3c7");
    } else if (state === "over") {
      panel(290);
      var cause = deadCause === "gap" ? "You fell through a gap" : deadCause === "block" ? "You hit a block" : "You hit a spike";
      text("GAME OVER", W / 2, H / 2 - 100, 44, "#ff4fa3", "center", "800");
      text(cause, W / 2, H / 2 - 62, 15, "#9aa3c7");
      text(finalM + " m", W / 2, H / 2 - 12, 54, "#ffffff", "center", "800");
      text(newBest ? "New best!" : "Best: " + best + " m", W / 2, H / 2 + 38, 22, newBest ? "#ffb347" : "#c9d0f0", "center", "700");
      var ready = overT >= RESTART_LOCK;
      ctx.globalAlpha = ready ? 0.6 + 0.4 * Math.sin(performance.now() / 300) : 0.35;
      text("Press Space, Enter or click to retry", W / 2, H / 2 + 98, 18, "#ffffff"); ctx.globalAlpha = 1;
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

  // Test/inspection hook (read-only snapshot).
  window.__flipside = function () {
    return { state: state, dist: dist, metres: metres(), speed: speed, py: py, grav: grav, grounded: grounded, best: best, overT: overT, scroll: scroll, obstacles: obstacles, t: t };
  };

  reset();
  state = "title";
  resize();
  try { window.focus(); canvas.focus(); } catch (e) { /* ignore */ }
  window.requestAnimationFrame(frame);
})();
