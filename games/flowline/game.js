(function () {
  "use strict";

  var FP = window.FlowlinePuzzle;
  var W = 800, H = 600;
  var STEP = 1 / 60;
  var GRID_TOP = 84, GRID_AREA = 496;     // grid is fitted into a GRID_AREA square
  var RESTART_LOCK = 0.5;
  var FILL_SPEED = 0.07;                  // seconds of fill delay per step away from the source
  var KEY_LEVEL = "fp:flowline:level", KEY_BEST = "fp:flowline:best", KEY_MUTED = "fp:flowline:muted";
  var FONT = '"Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif';
  var C_BG = "#070b16", C_TILE = "#121a33", C_EDGE = "#1f2b52", C_DRY = "#3d4d80", C_WET = "#35e0ff", C_OUT = "#7be07b";

  var canvas = document.getElementById("c");
  var ctx = canvas.getContext("2d");
  var cw = 0, ch = 0, dpr = 1, scale = 1, offX = 0, offY = 0;

  // ---------- storage ----------
  function load(key) { try { return window.localStorage.getItem(key); } catch (e) { return null; } }
  function save(key, v) { try { window.localStorage.setItem(key, v); } catch (e) { /* ignore */ } }
  function posInt(v) { var n = parseInt(v, 10); return isFinite(n) && n >= 1 ? n : 1; }
  var savedLevel = posInt(load(KEY_LEVEL));
  var best = Math.max(posInt(load(KEY_BEST)), savedLevel);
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
      o.type = type || "triangle";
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
    turn: function () { tone(260, 340, 0.05, "square", 0.05); },
    link: function () { tone(520, 780, 0.09, "sine", 0.09); },
    solve: function () { tone(523, 0, 0.12, "triangle", 0.1); tone(659, 0, 0.12, "triangle", 0.1, 0.12); tone(784, 0, 0.12, "triangle", 0.1, 0.24); tone(1047, 0, 0.3, "triangle", 0.1, 0.36); },
    start: function () { tone(330, 660, 0.12, "triangle", 0.1); },
    pause: function () { tone(440, 330, 0.08, "triangle", 0.08); },
  };

  // ---------- game state ----------
  var state = "title"; // title | play | fill | solved | paused
  var pausedFrom = "play";
  var level = 1, puzzle = null, moves = 0, size = 4, tile = 100, gx = 0, gy = 0;
  var wet = [], dist = [], maxDist = 0, anim = [];
  var fillT = 0, solvedT = 0, newBest = false;
  var curX = 0, curY = 0, hover = null;
  var titleT = 0;

  function sizeFor(n) { return n <= 3 ? 4 : n <= 6 ? 5 : n <= 9 ? 6 : n <= 12 ? 7 : n <= 15 ? 8 : 9; }

  function layout() {
    tile = Math.floor(GRID_AREA / size);
    gx = Math.round((W - tile * size) / 2);
    gy = GRID_TOP + Math.round((GRID_AREA - tile * size) / 2);
  }

  function refresh() { wet = FP.connected(puzzle); }

  // Steps from the source through matching openings (used for the fill wave).
  function computeDist() {
    var n = size, i, q = [], head = 0;
    dist = []; for (i = 0; i < n * n; i++) dist.push(-1);
    var s = puzzle.source.y * n + puzzle.source.x;
    dist[s] = 0; q.push(s); maxDist = 0;
    var D = [[1, 0, 2, 8], [0, 1, 4, 1], [-1, 0, 8, 2], [0, -1, 1, 4]]; // dx, dy, bit, opposite (E,S,W,N)
    while (head < q.length) {
      var cur = q[head++], cx = cur % n, cy = (cur - cx) / n;
      for (var d = 0; d < 4; d++) {
        var nx = cx + D[d][0], ny = cy + D[d][1];
        if (nx < 0 || ny < 0 || nx >= n || ny >= n || !(puzzle.cells[cur] & D[d][2])) continue;
        var ni = ny * n + nx;
        if (dist[ni] >= 0 || !(puzzle.cells[ni] & D[d][3])) continue;
        dist[ni] = dist[cur] + 1; if (dist[ni] > maxDist) maxDist = dist[ni];
        q.push(ni);
      }
    }
  }

  function startPuzzle(n) {
    level = n; size = sizeFor(n);
    puzzle = FP.generate(size, n * 7919 + 1);
    moves = 0; fillT = 0; solvedT = 0; newBest = false;
    anim = [];
    for (var i = 0; i < size * size; i++) { anim.push(0); }
    curX = puzzle.source.x; curY = puzzle.source.y;
    layout(); refresh();
    savedLevel = level;
    save(KEY_LEVEL, String(level));
    if (level > best) { best = level; save(KEY_BEST, String(best)); }
    state = "play";
  }

  function count(arr) { var c = 0; for (var i = 0; i < arr.length; i++) if (arr[i]) c++; return c; }

  function turn(x, y, dir) {
    if (state !== "play" || x < 0 || y < 0 || x >= size || y >= size) return;
    var before = count(wet);
    FP.rotate(puzzle, x, y, dir);
    anim[y * size + x] = -dir * Math.PI / 2;
    moves++;
    refresh();
    if (FP.isSolved(puzzle)) {
      computeDist(); fillT = 0; state = "fill"; sfx.solve();
      // save progress now, so leaving on the Solved screen resumes at the next puzzle
      savedLevel = level + 1; save(KEY_LEVEL, String(savedLevel));
      if (savedLevel > best) { best = savedLevel; save(KEY_BEST, String(best)); }
    } else if (count(wet) > before) sfx.link();
    else sfx.turn();
  }

  // ---------- input ----------
  function startFromTitle(fresh) {
    audio();
    if (fresh) { savedLevel = 1; save(KEY_LEVEL, "1"); }
    startPuzzle(fresh ? 1 : savedLevel);
    sfx.start();
  }
  function advance() {
    if (state === "solved" && solvedT >= RESTART_LOCK) { audio(); startPuzzle(level + 1); sfx.start(); }
  }
  function pause() { if (state === "play" || state === "fill") { pausedFrom = state; state = "paused"; sfx.pause(); } }
  function resume() { if (state === "paused") { state = pausedFrom; lastTime = 0; } }
  function setMuted(m) { muted = m; save(KEY_MUTED, m ? "1" : "0"); }
  function confirmKey(ccw) {
    audio();
    if (state === "title") startFromTitle(false);
    else if (state === "solved") advance();
    else if (state === "paused") resume();
    else if (state === "play") turn(curX, curY, ccw ? -1 : 1);
  }

  window.addEventListener("keydown", function (e) {
    var k = e.code;
    if (e.ctrlKey || e.metaKey || e.altKey) return;   // leave browser shortcuts alone
    if (k === "Space" || k === "ArrowLeft" || k === "ArrowRight" || k === "ArrowUp" || k === "ArrowDown" || k === "Enter") e.preventDefault();
    var dx = 0, dy = 0;
    if (k === "ArrowLeft" || k === "KeyA") dx = -1;
    else if (k === "ArrowRight" || k === "KeyD") dx = 1;
    else if (k === "ArrowUp" || k === "KeyW") dy = -1;
    else if (k === "ArrowDown" || k === "KeyS") dy = 1;
    if (dx || dy) {
      if (state === "play") { curX = Math.max(0, Math.min(size - 1, curX + dx)); curY = Math.max(0, Math.min(size - 1, curY + dy)); hover = null; }
      return;
    }
    if (e.repeat) return;
    if (k === "Space" || k === "Enter") confirmKey(e.shiftKey && k === "Space");
    else if (k === "KeyZ") { if (state === "play") turn(curX, curY, -1); }
    else if (k === "KeyN") { if (state === "title") startFromTitle(true); }
    else if (k === "KeyP" || k === "Escape") {
      if (state === "paused") resume(); else pause();
    }
    else if (k === "KeyM") setMuted(!muted);
  });
  window.addEventListener("blur", function () { pause(); });
  document.addEventListener("visibilitychange", function () { if (document.hidden) pause(); });

  function logical(e) {
    var r = canvas.getBoundingClientRect();
    var px = (e.clientX - r.left) * (canvas.width / (r.width || 1));
    var py = (e.clientY - r.top) * (canvas.height / (r.height || 1));
    return { x: (px - offX) / scale, y: (py - offY) / scale };
  }
  function cellAt(p) {
    var x = Math.floor((p.x - gx) / tile), y = Math.floor((p.y - gy) / tile);
    if (x < 0 || y < 0 || x >= size || y >= size) return null;
    return { x: x, y: y };
  }
  canvas.addEventListener("pointermove", function (e) {
    if (state !== "play") return;
    hover = cellAt(logical(e));
    if (hover) { curX = hover.x; curY = hover.y; }
  });
  canvas.addEventListener("pointerleave", function () { hover = null; });
  canvas.addEventListener("pointerdown", function (e) {
    e.preventDefault();
    try { window.focus(); canvas.focus(); } catch (err) { /* ignore */ }
    audio();
    var p = logical(e);
    if (state === "title") startFromTitle(false);
    else if (state === "solved") advance();
    else if (state === "paused") resume();
    else if (state === "play") {
      var c = cellAt(p);
      if (c) { curX = c.x; curY = c.y; turn(c.x, c.y, e.button === 2 ? -1 : 1); }
    }
  });
  canvas.addEventListener("contextmenu", function (e) { e.preventDefault(); });

  // ---------- simulation ----------
  function step() {
    titleT += STEP;
    var i;
    for (i = 0; i < anim.length; i++) {
      if (anim[i]) { anim[i] *= 0.72; if (Math.abs(anim[i]) < 0.01) anim[i] = 0; }
    }
    if (state === "fill") {
      fillT += STEP;
      if (fillT >= maxDist * FILL_SPEED + 0.6) {
        state = "solved"; solvedT = 0;
      }
    } else if (state === "solved") solvedT += STEP;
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

  function text(str, x, y, sz, color, align, weight) {
    ctx.font = (weight || "600") + " " + sz + "px " + FONT;
    ctx.textAlign = align || "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = color; ctx.fillText(str, x, y);
  }
  function rrect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // Pipe colour for a cell: wet (water reaches it), flash during the fill wave, or dry.
  function pipeColor(i) {
    if (state === "fill") {
      if (dist[i] < 0 || dist[i] * FILL_SPEED > fillT) return C_DRY;
      var f = Math.max(0, 1 - (fillT - dist[i] * FILL_SPEED) / 0.4);
      return f > 0.05 ? "#d6fbff" : C_WET;
    }
    if (state === "solved") return C_WET;
    return wet[i] ? C_WET : C_DRY;
  }

  function drawTile(x, y) {
    var i = y * size + x, m = puzzle.cells[i];
    var px = gx + x * tile, py = gy + y * tile, c = tile / 2, pw = Math.max(6, tile * 0.26);
    var isSrc = x === puzzle.source.x && y === puzzle.source.y;
    var col = pipeColor(i);
    ctx.fillStyle = C_TILE; rrect(px + 2, py + 2, tile - 4, tile - 4, Math.max(4, tile * 0.1)); ctx.fill();
    ctx.strokeStyle = C_EDGE; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.save();
    ctx.translate(px + c, py + c);
    ctx.rotate(anim[i]);
    ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = pw; ctx.lineCap = "butt";
    var half = c - 2;
    ctx.beginPath();
    if (m & 1) { ctx.moveTo(0, 0); ctx.lineTo(0, -half); }
    if (m & 2) { ctx.moveTo(0, 0); ctx.lineTo(half, 0); }
    if (m & 4) { ctx.moveTo(0, 0); ctx.lineTo(0, half); }
    if (m & 8) { ctx.moveTo(0, 0); ctx.lineTo(-half, 0); }
    ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, pw / 2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    if (isSrc) {
      ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(px + c, py + c, pw * 0.85, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = C_WET; ctx.beginPath(); ctx.arc(px + c, py + c, pw * 0.5, 0, Math.PI * 2); ctx.fill();
    } else if (puzzle.outlets[i]) {
      var on = col !== C_DRY;
      ctx.strokeStyle = on ? C_OUT : "#5d6c9a"; ctx.lineWidth = Math.max(3, tile * 0.07);
      ctx.beginPath(); ctx.arc(px + c, py + c, pw * 0.85, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = on ? C_OUT : "#2a3558"; ctx.beginPath(); ctx.arc(px + c, py + c, pw * 0.42, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawCursor() {
    if (state !== "play" && state !== "paused") return;
    var px = gx + curX * tile, py = gy + curY * tile;
    ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 3;
    rrect(px + 3, py + 3, tile - 6, tile - 6, Math.max(4, tile * 0.1)); ctx.stroke();
  }

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = C_BG; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, offX, offY);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    ctx.fillStyle = "#0b1122"; ctx.fillRect(0, 0, W, H);

    if (state === "title") { renderTitle(); ctx.restore(); return; }

    // HUD
    text("Puzzle " + level, 28, 34, 26, "#ffffff", "left", "700");
    text(size + " \u00d7 " + size, 28, 62, 14, "#7d8ab5", "left");
    text("Moves " + moves, W / 2, 34, 22, "#35e0ff", "center", "700");
    text("Best puzzle " + best, W - 28, 34, 16, "#9aa6cf", "right");
    text(muted ? "M: unmute" : "M: mute", W - 28, 62, 13, "#5d6c9a", "right");
    for (var y = 0; y < size; y++) for (var x = 0; x < size; x++) drawTile(x, y);
    drawCursor();

    if (state === "paused") {
      ctx.fillStyle = "rgba(5,8,18,0.78)"; ctx.fillRect(0, 0, W, H);
      text("Paused", W / 2, H / 2 - 20, 48, "#ffffff", "center", "800");
      text("Press P, Esc, Space or click to resume", W / 2, H / 2 + 28, 18, "#9aa6cf");
    } else if (state === "solved") {
      ctx.fillStyle = "rgba(5,8,18,0.72)"; ctx.fillRect(0, 0, W, H);
      text("Solved in " + moves + " move" + (moves === 1 ? "" : "s"), W / 2, H / 2 - 56, 42, "#7be07b", "center", "800");
      var nextSize = sizeFor(level + 1);
      text("Puzzle " + (level + 1) + " is " + nextSize + " \u00d7 " + nextSize, W / 2, H / 2 - 8, 18, "#9aa6cf");
      text("Best puzzle reached: " + best, W / 2, H / 2 + 22, 18, "#9aa6cf");
      if (solvedT >= RESTART_LOCK) {
        var a = 0.6 + 0.4 * Math.sin(solvedT * 5);
        text("Space / Enter / click: next puzzle", W / 2, H / 2 + 70, 22, "rgba(255,255,255," + a.toFixed(2) + ")", "center", "700");
      }
    }
    ctx.restore();
  }

  function renderTitle() {
    // decorative animated pipe
    var y0 = 150;
    ctx.strokeStyle = C_DRY; ctx.lineWidth = 22; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(150, y0); ctx.lineTo(300, y0); ctx.lineTo(300, y0 + 40); ctx.lineTo(500, y0 + 40); ctx.lineTo(500, y0); ctx.lineTo(650, y0); ctx.stroke();
    ctx.strokeStyle = C_WET;
    ctx.setLineDash([60, 400]); ctx.lineDashOffset = -((titleT * 120) % 460);
    ctx.stroke(); ctx.setLineDash([]); ctx.lineCap = "butt";
    text("FLOWLINE", W / 2, 80, 64, "#ffffff", "center", "800");
    text("Rotate the pipes so water reaches every green outlet.", W / 2, 250, 20, "#9aa6cf");
    var hasSave = savedLevel > 1;
    text(hasSave ? "Space / Enter / click: Continue (puzzle " + savedLevel + ")" : "Space / Enter / click: Start", W / 2, 310, 24, "#35e0ff", "center", "700");
    if (hasSave) text("N: restart from puzzle 1", W / 2, 346, 18, "#9aa6cf");
    text("Click / Space: rotate clockwise    Right-click / Z: counter-clockwise", W / 2, 410, 16, "#7d8ab5");
    text("Arrows / WASD: move cursor    P: pause    M: " + (muted ? "unmute" : "mute"), W / 2, 436, 16, "#7d8ab5");
    text("Best puzzle reached: " + best, W / 2, 500, 20, "#ffd166", "center", "700");
  }

  // ---------- main loop ----------
  var lastTime = 0, acc = 0;
  function frame(now) {
    if (lastTime) acc += Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;
    while (acc >= STEP) { if (state !== "paused") step(); else titleT += STEP; acc -= STEP; }
    render();
    window.requestAnimationFrame(frame);
  }

  size = 4; puzzle = null; layout();
  resize();
  window.requestAnimationFrame(frame);
})();
