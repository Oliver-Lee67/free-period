(function () {
  "use strict";

  var LV = window.LedgeLevels, PH = window.LedgePhysics;
  var TILE = 32, COLS = 30, ROWS = 17, W = COLS * TILE, H = ROWS * TILE; // 960 x 544
  var STEP = 1 / 60, RESTART_LOCK = 0.5;
  var KEY_BEST = "fp:ledge:best", KEY_MUTED = "fp:ledge:muted";
  var FONT = '"Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif';
  var COUNT = LV.levels.length;

  var canvas = document.getElementById("c");
  var ctx = canvas.getContext("2d");
  var cw = 0, ch = 0, dpr = 1, scale = 1, offX = 0, offY = 0;

  // ---------- storage ----------
  function load(key) { try { return window.localStorage.getItem(key); } catch (e) { return null; } }
  function save(key, v) { try { window.localStorage.setItem(key, v); } catch (e) { /* ignore */ } }
  function readBest() {
    var v = parseFloat(load(KEY_BEST));
    return isFinite(v) && v > 0 ? v : 0; // 0 = no best yet; seconds otherwise
  }
  var best = readBest();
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
    jump: function () { tone(300, 560, 0.12, "square", 0.06); },
    wall: function () { tone(380, 760, 0.12, "square", 0.07); },
    land: function () { tone(120, 70, 0.07, "triangle", 0.08); },
    die: function () { tone(260, 50, 0.3, "sawtooth", 0.12); },
    exit: function () { tone(523, 523, 0.09, "triangle", 0.1); tone(784, 784, 0.16, "triangle", 0.1, 0.09); },
    win: function () { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, f, 0.18, "triangle", 0.11, i * 0.12); }); },
    start: function () { tone(330, 660, 0.14, "triangle", 0.1); },
    pause: function () { tone(440, 330, 0.08, "triangle", 0.07); },
  };

  // ---------- game state ----------
  var mode = "title"; // title | play | paused | win
  var levelIdx = 0, sim = null;
  var runTime = 0, deaths = 0, levelDeaths = 0;
  var flash = 0, banner = 0, winT = 0, newBest = false, finalTime = 0;
  var particles = [], anim = 0;
  var keys = {}, jumpQueued = false;

  function loadLevel(i) {
    levelIdx = i; sim = PH.createState(LV.levels[i].rows);
    levelDeaths = 0; banner = 1.6; particles = []; jumpQueued = false;
  }
  function startRun() {
    runTime = 0; deaths = 0; flash = 0; newBest = false;
    loadLevel(0); mode = "play"; sfx.start();
  }
  function pause() { if (mode === "play") { mode = "paused"; keys = {}; sfx.pause(); } }
  function resume() { if (mode === "paused") { mode = "play"; last = 0; acc = 0; } }
  function togglePause() { if (mode === "play") pause(); else if (mode === "paused") resume(); }
  function setMuted(m) { muted = m; save(KEY_MUTED, m ? "1" : "0"); }

  function finishRun() {
    mode = "win"; winT = 0; finalTime = runTime;
    if (!best || runTime < best) { best = runTime; newBest = true; save(KEY_BEST, String(best)); }
    sfx.win();
  }

  function burst(x, y, n, col, spd) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, v = (0.3 + Math.random()) * spd;
      particles.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.4 + Math.random() * 0.3, max: 0.7, col: col });
    }
  }

  // ---------- input ----------
  function down(codes) { for (var i = 0; i < codes.length; i++) if (keys[codes[i]]) return true; return false; }
  var JUMP = ["Space", "ArrowUp", "KeyW"];
  function confirm() {
    audio();
    if (mode === "title") startRun();
    else if (mode === "paused") resume();
    else if (mode === "win" && winT >= RESTART_LOCK) startRun();
  }
  window.addEventListener("keydown", function (e) {
    var k = e.code;
    if (e.ctrlKey || e.metaKey || e.altKey) return;   // leave browser shortcuts alone
    if (k === "Space" || k === "ArrowUp" || k === "ArrowDown" || k === "ArrowLeft" || k === "ArrowRight" || k === "Enter") e.preventDefault();
    if (k === "KeyP" || k === "Escape") { if (!e.repeat) togglePause(); return; }
    if (k === "KeyM") { if (!e.repeat) setMuted(!muted); return; }
    if (e.repeat) { keys[k] = true; return; }   // auto-repeat restores a still-held key after pause/blur (no jump)
    if (k === "Enter") { confirm(); return; }
    if (JUMP.indexOf(k) >= 0 && mode !== "play") { confirm(); return; }
    audio();
    keys[k] = true;
    if (mode === "play" && JUMP.indexOf(k) >= 0) jumpQueued = true;
  });
  window.addEventListener("keyup", function (e) { keys[e.code] = false; });
  window.addEventListener("blur", function () { keys = {}; pause(); });
  document.addEventListener("visibilitychange", function () { if (document.hidden) pause(); });
  canvas.addEventListener("pointerdown", function (e) {
    e.preventDefault();
    try { window.focus(); canvas.focus(); } catch (err) { /* ignore */ }
    confirm();
  });
  canvas.addEventListener("contextmenu", function (e) { e.preventDefault(); });

  // ---------- update ----------
  function update() {
    anim += STEP;
    if (flash > 0) flash = Math.max(0, flash - STEP);
    if (banner > 0) banner = Math.max(0, banner - STEP);
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i]; p.life -= STEP;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.vy += 700 * STEP; p.x += p.vx * STEP; p.y += p.vy * STEP;
    }
    if (mode === "win") { winT += STEP; return; }
    if (mode !== "play") return;

    runTime += STEP;
    var input = {
      left: down(["ArrowLeft", "KeyA"]), right: down(["ArrowRight", "KeyD"]),
      jumpHeld: down(JUMP), jumpPressed: jumpQueued,
    };
    jumpQueued = false;
    var px = sim.x + 10, py = sim.y + 14;
    var ev = PH.step(sim, input, STEP);
    for (var j = 0; j < ev.length; j++) {
      var e = ev[j];
      if (e === "jump") { sfx.jump(); burst(sim.x + 10, sim.y + 28, 4, "#9fb4d6", 70); }
      else if (e === "walljump") { sfx.wall(); burst(sim.x + 10, sim.y + 14, 5, "#9fb4d6", 80); }
      else if (e === "land") { sfx.land(); burst(sim.x + 10, sim.y + 28, 3, "#7d90b3", 60); }
      else if (e === "died") { deaths++; levelDeaths++; flash = 0.3; sfx.die(); burst(px, py, 22, "#ff5c8a", 260); }
      else if (e === "exit") {
        sfx.exit();
        if (levelIdx + 1 >= COUNT) finishRun(); else loadLevel(levelIdx + 1);
      }
    }
  }

  // ---------- rendering ----------
  function fmt(t) {
    var cs = Math.round(t * 100);   // round to centiseconds first, then split
    var m = Math.floor(cs / 6000), s = (cs - m * 6000) / 100;
    return m + ":" + (s < 10 ? "0" : "") + s.toFixed(2);
  }
  function text(str, x, y, size, color, align, weight) {
    ctx.font = (weight || "600") + " " + size + "px " + FONT;
    ctx.textAlign = align || "left"; ctx.textBaseline = "middle"; ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }
  function spikePath(c, r, kind) {
    var x = c * TILE, y = r * TILE;
    ctx.beginPath();
    if (kind === "^") { ctx.moveTo(x + 2, y + 32); ctx.lineTo(x + 16, y + 10); ctx.lineTo(x + 30, y + 32); }
    else if (kind === "v") { ctx.moveTo(x + 2, y); ctx.lineTo(x + 16, y + 22); ctx.lineTo(x + 30, y); }
    else if (kind === "<") { ctx.moveTo(x + 32, y + 2); ctx.lineTo(x + 10, y + 16); ctx.lineTo(x + 32, y + 30); }
    else { ctx.moveTo(x, y + 2); ctx.lineTo(x + 22, y + 16); ctx.lineTo(x, y + 30); }
    ctx.closePath(); ctx.fill();
  }

  function drawWorld() {
    var rows = LV.levels[levelIdx].rows;
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#0d1426"); g.addColorStop(1, "#0a0f1c");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(120,150,210,0.05)"; ctx.lineWidth = 1; ctx.beginPath();
    for (var gx = 0; gx <= W; gx += TILE) { ctx.moveTo(gx + 0.5, 0); ctx.lineTo(gx + 0.5, H); }
    for (var gy = 0; gy <= H; gy += TILE) { ctx.moveTo(0, gy + 0.5); ctx.lineTo(W, gy + 0.5); }
    ctx.stroke();
    var r, c, chr, x, y;
    for (r = 0; r < ROWS; r++) for (c = 0; c < COLS; c++) {
      chr = rows[r].charAt(c); x = c * TILE; y = r * TILE;
      if (chr === "#") {
        ctx.fillStyle = "#26365c"; ctx.fillRect(x, y, TILE, TILE);
        ctx.fillStyle = "#314575"; ctx.fillRect(x, y, TILE, 3);
        ctx.fillStyle = "#1c2947"; ctx.fillRect(x, y + TILE - 3, TILE, 3);
      }
    }
    ctx.fillStyle = "#ff5c8a";
    for (r = 0; r < ROWS; r++) for (c = 0; c < COLS; c++) {
      chr = rows[r].charAt(c);
      if (chr === "^" || chr === "v" || chr === "<" || chr === ">") spikePath(c, r, chr);
    }
    // exit door
    var ex = sim.exit, pulse = 0.5 + 0.5 * Math.sin(anim * 4);
    ctx.fillStyle = "rgba(255,200,90," + (0.12 + 0.1 * pulse) + ")"; ctx.fillRect(ex.x - 6, ex.y - 6, ex.w + 12, ex.h + 6);
    ctx.fillStyle = "#ffc857"; ctx.fillRect(ex.x, ex.y + 2, ex.w, ex.h - 2);
    ctx.fillStyle = "#6b4a10"; ctx.fillRect(ex.x + 4, ex.y + 7, ex.w - 8, ex.h - 7);
    ctx.fillStyle = "#ffe9a8"; ctx.fillRect(ex.x + ex.w - 9, ex.y + 18, 3, 3);
    // platforms
    for (var i = 0; i < sim.plats.length; i++) {
      var p = sim.plats[i];
      ctx.fillStyle = "#1fb5a6"; ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.fillStyle = "#6af0de"; ctx.fillRect(p.x, p.y, p.w, 4);
      ctx.fillStyle = "#0d6f66"; ctx.fillRect(p.x + 6, p.y + 9, p.w - 12, 3);
    }
    // player
    var px = sim.x, py = sim.y;
    ctx.fillStyle = "#5fd0ff"; roundRect(px, py, 20, 28, 5); ctx.fill();
    ctx.fillStyle = "#c9f0ff"; roundRect(px, py, 20, 6, 4); ctx.fill();
    ctx.fillStyle = "#0a1626"; ctx.fillRect(px + (sim.face > 0 ? 11 : 4), py + 9, 5, 6);
    // particles
    for (var k = 0; k < particles.length; k++) {
      var pt = particles[k]; ctx.globalAlpha = Math.max(0, pt.life / pt.max); ctx.fillStyle = pt.col;
      ctx.fillRect(pt.x - 2, pt.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;
    if (flash > 0) { ctx.fillStyle = "rgba(255,70,110," + (flash / 0.3) * 0.35 + ")"; ctx.fillRect(0, 0, W, H); }
  }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function drawHud() {
    text("LEVEL " + (levelIdx + 1) + " / " + COUNT, 16, 16, 15, "#cfe0ff", "left", "700");
    text("DEATHS " + deaths, W / 2, 16, 15, "#ff8fae", "center", "700");
    text(fmt(runTime), W - 16, 16, 15, "#ffe08a", "right", "700");
    text(LV.levels[levelIdx].name, 16, H - 16, 13, "#7f93bd", "left", "600");
    text(muted ? "M: sound off" : "M: mute   P: pause", W - 16, H - 16, 12, "#6a7ca3", "right", "500");
    if (banner > 0) {
      ctx.globalAlpha = Math.min(1, banner / 0.4);
      text(LV.levels[levelIdx].name, W / 2, 72, 30, "#ffffff", "center", "800");
      ctx.globalAlpha = 1;
    }
  }

  function overlay(a) { ctx.fillStyle = "rgba(5,8,16," + a + ")"; ctx.fillRect(0, 0, W, H); }
  function drawTitle() {
    overlay(0.7);
    text("LEDGE", W / 2, 130, 84, "#5fd0ff", "center", "900");
    text("Race through 12 rooms. Mind the spikes.", W / 2, 195, 20, "#cfe0ff", "center", "500");
    var lines = ["Arrows / A D: run", "Space / W / Up: jump (hold for height)", "Press toward a wall in the air to slide, jump to wall-jump", "P / Esc: pause     M: mute"];
    for (var i = 0; i < lines.length; i++) text(lines[i], W / 2, 270 + i * 30, 18, "#a9bbdd", "center", "500");
    text(best ? "Best run: " + fmt(best) : "No best run yet", W / 2, 420, 22, "#ffe08a", "center", "700");
    if (Math.floor(anim * 2) % 2 === 0) text("Press Space, Enter or click to start", W / 2, 475, 22, "#ffffff", "center", "700");
  }
  function drawPaused() {
    overlay(0.65);
    text("PAUSED", W / 2, H / 2 - 20, 56, "#ffffff", "center", "800");
    text("P / Esc / Space / click to resume", W / 2, H / 2 + 35, 20, "#a9bbdd", "center", "500");
  }
  function drawWin() {
    overlay(0.75);
    text("ALL 12 LEVELS CLEARED", W / 2, 130, 44, "#5fd0ff", "center", "900");
    text("Time  " + fmt(finalTime), W / 2, 230, 38, "#ffe08a", "center", "800");
    text("Deaths  " + deaths, W / 2, 285, 28, "#ff8fae", "center", "700");
    text(newBest ? "New best run!" : "Best  " + fmt(best), W / 2, 340, 26, newBest ? "#8dffb0" : "#cfe0ff", "center", "700");
    if (winT >= RESTART_LOCK) text("Space, Enter or click to run it again", W / 2, 440, 22, "#ffffff", "center", "700");
  }

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#070a12"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, offX * dpr, offY * dpr);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    if (!sim) loadLevel(0);
    drawWorld();
    if (mode === "title") drawTitle();
    else { drawHud(); if (mode === "paused") drawPaused(); else if (mode === "win") drawWin(); }
    ctx.restore();
  }

  // ---------- sizing and loop ----------
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cw = window.innerWidth; ch = window.innerHeight;
    canvas.width = Math.max(1, Math.round(cw * dpr)); canvas.height = Math.max(1, Math.round(ch * dpr));
    scale = Math.min(cw / W, ch / H);
    offX = (cw - W * scale) / 2; offY = (ch - H * scale) / 2;
  }
  window.addEventListener("resize", resize);
  document.addEventListener("fullscreenchange", resize);

  var last = 0, acc = 0;
  function frame(ts) {
    if (last) {
      acc += Math.min(0.1, (ts - last) / 1000);
      var n = 0;
      while (acc >= STEP && n < 6) { update(); acc -= STEP; n++; }
      if (n === 6) acc = 0;
    }
    last = ts;
    render();
    window.requestAnimationFrame(frame);
  }

  resize();
  window.requestAnimationFrame(frame);
})();
