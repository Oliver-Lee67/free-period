(function () {
  "use strict";

  var W = 1280, H = 720;
  var STEP = 1 / 60;
  var RESTART_LOCK = 0.5, PICK_LOCK = 0.4;
  var PLAYER_R = 14, PLAYER_SPEED = 250, START_HP = 5, INVULN = 1.2;
  var BASE_COOLDOWN = 0.27, BULLET_SPEED = 780, BULLET_LIFE = 0.85, BULLET_R = 4;
  var WAVE_DELAY = 1.5, MARKER_TIME = 1.5, MAX_ALIVE = 60;
  var MAX_BULLETS = 160, MAX_EBULLETS = 64, MAX_PARTICLES = 260;
  var SCALE_PER_WAVE = 0.08;
  var KEY_BEST = "fp:swarm:best", KEY_MUTED = "fp:swarm:muted", KEY_AUTO = "fp:swarm:autofire";
  var FONT = '"Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif';

  var TYPES = {
    chaser:   { r: 13, hp: 2,   sp: 105, color: "#ff5d73", dark: "#8a2433" },
    dasher:   { r: 14, hp: 3,   sp: 72,  color: "#ffa94d", dark: "#8a5416" },
    splitter: { r: 21, hp: 5,   sp: 76,  color: "#c78bff", dark: "#5d3a8a" },
    mini:     { r: 10, hp: 1.5, sp: 150, color: "#d9a8ff", dark: "#5d3a8a" },
    shooter:  { r: 14, hp: 3,   sp: 88,  color: "#7be07b", dark: "#2c6a2c" },
  };

  var canvas = document.getElementById("c");
  var ctx = canvas.getContext("2d");
  var cw = 0, ch = 0, dpr = 1, scale = 1, offX = 0, offY = 0;

  // ---------- storage ----------
  function load(key) { try { return window.localStorage.getItem(key); } catch (e) { return null; } }
  function save(key, v) { try { window.localStorage.setItem(key, v); } catch (e) { /* ignore */ } }
  var best = parseInt(load(KEY_BEST), 10);
  if (!(best > 0) || best > 100000) best = 0;
  var muted = load(KEY_MUTED) === "1";
  var autoFire = load(KEY_AUTO) === "1";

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
  var lastShotSfx = 0, lastHitSfx = 0;
  var sfx = {
    shoot: function () { var n = performance.now(); if (n - lastShotSfx < 60) return; lastShotSfx = n; tone(720, 260, 0.06, "square", 0.035); },
    hit: function () { var n = performance.now(); if (n - lastHitSfx < 40) return; lastHitSfx = n; tone(200, 140, 0.04, "triangle", 0.06); },
    kill: function () { tone(330, 90, 0.12, "sawtooth", 0.07); },
    hurt: function () { tone(240, 50, 0.3, "sawtooth", 0.16); },
    spawn: function () { tone(500, 700, 0.05, "sine", 0.03); },
    telegraph: function () { tone(900, 900, 0.08, "square", 0.03); },
    eshoot: function () { tone(300, 200, 0.12, "triangle", 0.06); },
    clear: function () { tone(523, 0, 0.1, "triangle", 0.1); tone(659, 0, 0.1, "triangle", 0.1, 0.1); tone(784, 0, 0.1, "triangle", 0.1, 0.2); tone(1047, 0, 0.22, "triangle", 0.1, 0.3); },
    pick: function () { tone(600, 1200, 0.14, "triangle", 0.1); },
    over: function () { tone(330, 70, 0.5, "sawtooth", 0.14); tone(165, 45, 0.5, "square", 0.08, 0.08); },
    start: function () { tone(330, 660, 0.12, "triangle", 0.1); },
    pause: function () { tone(440, 330, 0.08, "triangle", 0.08); },
    toggle: function () { tone(660, 880, 0.07, "triangle", 0.07); },
  };

  // ---------- pools ----------
  function makePool(n, proto) {
    var a = [];
    for (var i = 0; i < n; i++) { var o = { on: false }; for (var k in proto) o[k] = proto[k]; a.push(o); }
    return a;
  }
  var bullets = makePool(MAX_BULLETS, { x: 0, y: 0, vx: 0, vy: 0, life: 0, dmg: 1, pierce: 0, hits: null });
  var ebullets = makePool(MAX_EBULLETS, { x: 0, y: 0, vx: 0, vy: 0, life: 0 });
  var particles = makePool(MAX_PARTICLES, { x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 2, color: "#fff" });
  function take(pool) { for (var i = 0; i < pool.length; i++) if (!pool[i].on) return pool[i]; return null; }
  function clearPool(pool) { for (var i = 0; i < pool.length; i++) pool[i].on = false; }
  for (var bi = 0; bi < bullets.length; bi++) bullets[bi].hits = [];

  // ---------- state ----------
  var state = "title"; // title | play | paused | upgrade | over
  var wave, wavesCleared, kills, newBest, overT, pickT, shake;
  var player, enemies, markers, queue, spawnT, waveActive, bannerT;
  var floaters = [];
  var ups, offers, hoverCard;
  var aimX = W * 0.75, aimY = H / 2;
  var mouseDown = false, keys = {};
  var fireCd = 0, invulnT = 0;
  var cursorMode = "";

  var UPGRADES = [
    { id: "rate",   name: "Rapid Fire",    desc: "Fire 20% faster.",                color: "#ffc247", apply: function () { ups.rate++; } },
    { id: "dmg",    name: "Heavy Rounds",  desc: "Bullets deal +50% damage.",        color: "#ff5d73", apply: function () { ups.dmg++; } },
    { id: "speed",  name: "Quick Feet",    desc: "Move 12% faster.",                 color: "#35e0ff", apply: function () { ups.speed++; } },
    { id: "hp",     name: "Extra Heart",   desc: "Max HP +1 and heal fully.",        color: "#7be07b", apply: function () { player.maxHp++; player.hp = player.maxHp; } },
    { id: "pierce", name: "Piercing",      desc: "Bullets pass through +1 enemy.",   color: "#c78bff", apply: function () { ups.pierce++; } },
    { id: "multi",  name: "Extra Shot",    desc: "Fire one more projectile.",        color: "#ffa94d", apply: function () { ups.multi++; } },
  ];

  function resetUps() { ups = { rate: 0, dmg: 0, speed: 0, pierce: 0, multi: 0 }; }
  function upCount(id) {
    if (id === "hp") return player ? player.maxHp - START_HP : 0;
    return ups[id === "multi" ? "multi" : id] || 0;
  }

  function startGame() {
    resetUps();
    player = { x: W / 2, y: H / 2, hp: START_HP, maxHp: START_HP };
    enemies = []; markers = []; queue = [];
    clearPool(bullets); clearPool(ebullets); clearPool(particles);
    floaters = [];
    wave = 0; wavesCleared = 0; kills = 0; newBest = false; shake = 0; invulnT = 0; fireCd = 0;
    waveActive = false; hoverCard = -1;
    state = "play";
    beginWave(1, 1.0);
    sfx.start();
  }

  // ---------- waves ----------
  function pickType(n) {
    var opts = [["chaser", 5]];
    if (n >= 2) opts.push(["dasher", 3]);
    if (n >= 3) opts.push(["splitter", 2]);
    if (n >= 4) opts.push(["shooter", 2]);
    var tot = 0, i;
    for (i = 0; i < opts.length; i++) tot += opts[i][1];
    var r = Math.random() * tot;
    for (i = 0; i < opts.length; i++) { r -= opts[i][1]; if (r < 0) return opts[i][0]; }
    return "chaser";
  }

  function beginWave(n, delay) {
    wave = n;
    var total = 4 + 3 * n;
    queue = [];
    for (var i = 0; i < total; i++) queue.push(pickType(n));
    // make sure a newly introduced type shows up straight away
    var intro = n === 2 ? "dasher" : n === 3 ? "splitter" : n === 4 ? "shooter" : null;
    if (intro) { queue[0] = intro; queue[1] = intro; }
    for (var j = queue.length - 1; j > 0; j--) { var k = Math.floor(Math.random() * (j + 1)); var t = queue[j]; queue[j] = queue[k]; queue[k] = t; }
    spawnT = delay; bannerT = delay; waveActive = true;
  }

  function spawnMarker(type) {
    var x = 0, y = 0;
    for (var tries = 0; tries < 12; tries++) {
      var edge = Math.floor(Math.random() * 4), m = 28;
      if (edge === 0) { x = Math.random() * W; y = m; }
      else if (edge === 1) { x = Math.random() * W; y = H - m; }
      else if (edge === 2) { x = m; y = Math.random() * H; }
      else { x = W - m; y = Math.random() * H; }
      x = Math.max(m, Math.min(W - m, x)); y = Math.max(m, Math.min(H - m, y));
      if (Math.hypot(x - player.x, y - player.y) > 220) break;
    }
    markers.push({ x: x, y: y, type: type, t: MARKER_TIME });
  }

  function makeEnemy(type, x, y) {
    var d = TYPES[type];
    var hpMul = 1 + SCALE_PER_WAVE * (wave - 1);
    var spMul = Math.min(1.8, 1 + SCALE_PER_WAVE * (wave - 1));
    var e = { type: type, x: x, y: y, r: d.r, hp: d.hp * hpMul, maxHp: d.hp * hpMul, sp: d.sp * spMul, flash: 0, grace: 0.35,
      mode: "walk", mt: 1 + Math.random(), dx: 0, dy: 0, cd: 1.2 + Math.random() * 1.5, dir: Math.random() < 0.5 ? -1 : 1, ang: 0 };
    enemies.push(e);
    return e;
  }

  function remaining() { return queue.length + markers.length + enemies.length; }

  function finishWave() {
    waveActive = false;
    wavesCleared = wave;
    if (wavesCleared > best) { best = wavesCleared; newBest = true; save(KEY_BEST, String(best)); }
    clearPool(bullets); clearPool(ebullets);
    offers = []; var pool = UPGRADES.slice();
    for (var i = 0; i < 3; i++) offers.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    state = "upgrade"; pickT = 0; hoverCard = -1; mouseDown = false;
    sfx.clear();
  }

  function pickUpgrade(i) {
    if (state !== "upgrade" || pickT < PICK_LOCK || i < 0 || i >= offers.length) return;
    offers[i].apply();
    sfx.pick();
    state = "play";
    beginWave(wave + 1, WAVE_DELAY);
  }

  // ---------- fx ----------
  function burst(x, y, n, color, power) {
    for (var i = 0; i < n; i++) {
      var p = take(particles); if (!p) return;
      var a = Math.random() * Math.PI * 2, s = (0.3 + Math.random()) * power;
      p.on = true; p.x = x; p.y = y; p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s;
      p.max = p.life = 0.3 + Math.random() * 0.35; p.size = 2 + Math.random() * 3; p.color = color;
    }
  }
  function floater(x, y, str, color) { if (floaters.length < 8) floaters.push({ x: x, y: y, str: str, color: color, life: 0.9 }); }

  // ---------- input ----------
  function pause() { if (state === "play") { state = "paused"; mouseDown = false; sfx.pause(); } }
  function resume() { if (state === "paused") { state = "play"; lastTime = 0; } }
  function setMuted(m) { muted = m; save(KEY_MUTED, m ? "1" : "0"); }
  function setAuto(a) { autoFire = a; save(KEY_AUTO, a ? "1" : "0"); sfx.toggle(); }

  function confirmKey() {
    audio();
    if (state === "title") startGame();
    else if (state === "paused") resume();
    else if (state === "over" && overT >= RESTART_LOCK) startGame();
  }

  window.addEventListener("keydown", function (e) {
    var k = e.code;
    if (e.ctrlKey || e.metaKey || e.altKey) return;   // leave browser shortcuts alone
    if (k === "Space" || k === "ArrowLeft" || k === "ArrowRight" || k === "ArrowUp" || k === "ArrowDown" || k === "Enter") e.preventDefault();
    keys[k] = true;
    if (k === "Space" || k === "Enter") { if (!e.repeat) confirmKey(); }
    else if (k === "KeyP" || k === "Escape") { if (!e.repeat) { if (state === "play") pause(); else if (state === "paused") resume(); } }
    else if (k === "KeyM") { if (!e.repeat) setMuted(!muted); }
    else if (k === "KeyF") { if (!e.repeat) setAuto(!autoFire); }
    else if (state === "upgrade" && !e.repeat) {
      if (k === "Digit1" || k === "Numpad1") pickUpgrade(0);
      else if (k === "Digit2" || k === "Numpad2") pickUpgrade(1);
      else if (k === "Digit3" || k === "Numpad3") pickUpgrade(2);
    }
  });
  window.addEventListener("keyup", function (e) { keys[e.code] = false; });
  window.addEventListener("blur", function () { keys = {}; mouseDown = false; pause(); });
  document.addEventListener("visibilitychange", function () { if (document.hidden) pause(); });

  function logical(e) {
    var r = canvas.getBoundingClientRect();
    var px = (e.clientX - r.left) * (canvas.width / (r.width || 1));
    var py = (e.clientY - r.top) * (canvas.height / (r.height || 1));
    return { x: Math.max(0, Math.min(W, (px - offX) / scale)), y: Math.max(0, Math.min(H, (py - offY) / scale)) };
  }
  function cardRect(i) { return { x: 115 + i * 360, y: 250, w: 330, h: 270 }; }
  function cardAt(p) {
    for (var i = 0; i < 3; i++) { var c = cardRect(i); if (p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h) return i; }
    return -1;
  }
  canvas.addEventListener("pointermove", function (e) {
    var p = logical(e); aimX = p.x; aimY = p.y;
    if (state === "upgrade") hoverCard = cardAt(p);
  });
  canvas.addEventListener("pointerdown", function (e) {
    e.preventDefault();
    try { window.focus(); canvas.focus(); } catch (err) { /* ignore */ }
    audio();
    var p = logical(e); aimX = p.x; aimY = p.y;
    if (state === "title") { startGame(); return; }
    if (state === "paused") { resume(); return; }
    if (state === "over") { if (overT >= RESTART_LOCK) startGame(); return; }
    if (state === "upgrade") { pickUpgrade(cardAt(p)); return; }
    if (e.button === 0 || e.pointerType !== "mouse") mouseDown = true;
  });
  function release() { mouseDown = false; }
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);
  canvas.addEventListener("contextmenu", function (e) { e.preventDefault(); });

  // ---------- simulation ----------
  function fireRate() { return Math.pow(1.2, ups.rate); }
  function bulletDmg() { return 1 + 0.5 * ups.dmg; }
  function moveSpeed() { return PLAYER_SPEED * Math.pow(1.12, ups.speed); }

  function shoot() {
    var base = Math.atan2(aimY - player.y, aimX - player.x);
    var n = 1 + ups.multi, spread = 0.13, any = false;
    for (var i = 0; i < n; i++) {
      var b = take(bullets); if (!b) break;
      var a = base + (i - (n - 1) / 2) * spread;
      b.on = true; b.x = player.x + Math.cos(a) * 4; b.y = player.y + Math.sin(a) * 4;
      b.vx = Math.cos(a) * BULLET_SPEED; b.vy = Math.sin(a) * BULLET_SPEED;
      b.life = BULLET_LIFE; b.dmg = bulletDmg(); b.pierce = ups.pierce; b.hits.length = 0;
      any = true;
    }
    if (any) sfx.shoot();
  }

  function enemyShoot(e, dx, dy, d) {
    var b = take(ebullets); if (!b) return;
    b.on = true; b.x = e.x; b.y = e.y; b.vx = dx / d * 200; b.vy = dy / d * 200; b.life = 6;
    sfx.eshoot();
  }

  function hurtPlayer() {
    if (invulnT > 0) return;
    player.hp--; invulnT = INVULN; shake = 10; sfx.hurt();
    burst(player.x, player.y, 14, "#ff5d73", 220);
    if (player.hp <= 0) {
      state = "over"; overT = 0; mouseDown = false;
      burst(player.x, player.y, 40, "#35e0ff", 320);
      sfx.over();
    }
  }

  function killEnemy(e) {
    e.dead = true; kills++;
    var d = TYPES[e.type];
    burst(e.x, e.y, e.type === "splitter" ? 18 : 10, d.color, 230);
    sfx.kill();
    if (e.type === "splitter") {
      for (var s = -1; s <= 1; s += 2) {
        var c = makeEnemy("mini", e.x + s * 12, e.y + s * 6);
        c.grace = 0.25;
      }
    }
  }

  function updateEnemy(e) {
    var dx = player.x - e.x, dy = player.y - e.y, d = Math.hypot(dx, dy) || 1;
    var ux = dx / d, uy = dy / d;
    if (e.grace > 0) e.grace -= STEP;
    if (e.flash > 0) e.flash -= STEP;
    var t = e.type;
    if (t === "dasher") {
      e.mt -= STEP;
      if (e.mode === "walk") {
        e.x += ux * e.sp * STEP; e.y += uy * e.sp * STEP;
        if (e.mt <= 0 && d < 650) { e.mode = "tele"; e.mt = 0.7; e.dx = ux; e.dy = uy; sfx.telegraph(); }
      } else if (e.mode === "tele") {
        if (e.mt > 0.25) { e.dx = ux; e.dy = uy; } // keeps tracking, then locks
        if (e.mt <= 0) { e.mode = "dash"; e.mt = 0.5; }
      } else { // dash
        var sp = 520 * Math.min(1.4, 1 + SCALE_PER_WAVE * (wave - 1) * 0.5);
        e.x += e.dx * sp * STEP; e.y += e.dy * sp * STEP;
        if (e.mt <= 0) { e.mode = "walk"; e.mt = 1.6 + Math.random(); }
      }
    } else if (t === "shooter") {
      if (d > 400) { e.x += ux * e.sp * STEP; e.y += uy * e.sp * STEP; }
      else if (d < 280) { e.x -= ux * e.sp * STEP; e.y -= uy * e.sp * STEP; }
      else { e.x += -uy * e.dir * e.sp * 0.6 * STEP; e.y += ux * e.dir * e.sp * 0.6 * STEP; }
      e.mt -= STEP; if (e.mt <= 0) { e.dir = -e.dir; e.mt = 1.5 + Math.random() * 1.5; }
      e.cd -= STEP;
      if (e.cd <= 0 && e.grace <= 0) { e.cd = 2.2 + Math.random() * 0.8; enemyShoot(e, dx, dy, d); }
    } else {
      e.x += ux * e.sp * STEP; e.y += uy * e.sp * STEP;
    }
    e.ang = Math.atan2(uy, ux);
  }

  function step() {
    if (state === "over") { overT += STEP; stepFx(); return; }
    if (state === "upgrade") { pickT += STEP; stepFx(); return; }
    if (state !== "play") return;
    var i, j, e;

    // player
    var mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    var my = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
    if (mx || my) { var l = Math.hypot(mx, my), sp = moveSpeed(); player.x += mx / l * sp * STEP; player.y += my / l * sp * STEP; }
    player.x = Math.max(PLAYER_R, Math.min(W - PLAYER_R, player.x));
    player.y = Math.max(PLAYER_R, Math.min(H - PLAYER_R, player.y));
    if (invulnT > 0) invulnT -= STEP;
    if (fireCd > 0) fireCd -= STEP;
    if ((mouseDown || autoFire) && fireCd <= 0) { shoot(); fireCd = BASE_COOLDOWN / fireRate(); }

    // spawning
    if (bannerT > 0) bannerT -= STEP;
    if (queue.length) {
      spawnT -= STEP;
      if (spawnT <= 0 && enemies.length + markers.length < MAX_ALIVE) {
        spawnMarker(queue.pop());
        spawnT = Math.max(0.12, 0.45 - 0.015 * wave);
      }
    }
    for (i = markers.length - 1; i >= 0; i--) {
      var m = markers[i]; m.t -= STEP;
      if (m.t <= 0) { makeEnemy(m.type, m.x, m.y); markers.splice(i, 1); sfx.spawn(); }
    }

    // enemies
    for (i = 0; i < enemies.length; i++) updateEnemy(enemies[i]);
    for (i = 0; i < enemies.length; i++) {
      var a = enemies[i];
      for (j = i + 1; j < enemies.length; j++) {
        var b = enemies[j], ddx = b.x - a.x, ddy = b.y - a.y, min = (a.r + b.r) * 0.9;
        if (ddx > min || ddx < -min || ddy > min || ddy < -min) continue;
        var dd = Math.hypot(ddx, ddy);
        if (dd < min && dd > 0.001) { var push = (min - dd) * 0.25 / dd; a.x -= ddx * push; a.y -= ddy * push; b.x += ddx * push; b.y += ddy * push; }
      }
      a.x = Math.max(a.r, Math.min(W - a.r, a.x)); a.y = Math.max(a.r, Math.min(H - a.r, a.y));
    }

    // player bullets
    for (i = 0; i < bullets.length; i++) {
      var bl = bullets[i]; if (!bl.on) continue;
      bl.x += bl.vx * STEP; bl.y += bl.vy * STEP; bl.life -= STEP;
      if (bl.life <= 0 || bl.x < 0 || bl.x > W || bl.y < 0 || bl.y > H) { bl.on = false; continue; }
      for (j = 0; j < enemies.length; j++) {
        e = enemies[j];
        if (e.dead || bl.hits.indexOf(e) >= 0) continue;
        var ex = e.x - bl.x, ey = e.y - bl.y, rr = e.r + BULLET_R;
        if (ex * ex + ey * ey > rr * rr) continue;
        e.hp -= bl.dmg; e.flash = 0.08; sfx.hit();
        burst(bl.x, bl.y, 2, "#ffffff", 120);
        if (e.hp <= 0) killEnemy(e);
        if (bl.pierce > 0) { bl.pierce--; bl.hits.push(e); } else { bl.on = false; break; }
      }
    }
    for (i = enemies.length - 1; i >= 0; i--) if (enemies[i].dead) enemies.splice(i, 1);

    // enemy bullets
    for (i = 0; i < ebullets.length; i++) {
      var eb = ebullets[i]; if (!eb.on) continue;
      eb.x += eb.vx * STEP; eb.y += eb.vy * STEP; eb.life -= STEP;
      if (eb.life <= 0 || eb.x < -10 || eb.x > W + 10 || eb.y < -10 || eb.y > H + 10) { eb.on = false; continue; }
      var bx = eb.x - player.x, by = eb.y - player.y, br = PLAYER_R + 6;
      if (bx * bx + by * by < br * br) { eb.on = false; hurtPlayer(); if (state !== "play") return; }
    }

    // contact
    for (i = 0; i < enemies.length; i++) {
      e = enemies[i];
      if (e.grace > 0) continue;
      var cx = e.x - player.x, cy = e.y - player.y, cr = e.r + PLAYER_R - 2;
      if (cx * cx + cy * cy < cr * cr) { hurtPlayer(); if (state !== "play") return; }
    }

    stepFx();
    if (waveActive && remaining() === 0) finishWave();
  }

  function stepFx() {
    var i;
    for (i = 0; i < particles.length; i++) {
      var p = particles[i]; if (!p.on) continue;
      p.life -= STEP; if (p.life <= 0) { p.on = false; continue; }
      p.x += p.vx * STEP; p.y += p.vy * STEP; p.vx *= 0.94; p.vy *= 0.94;
    }
    for (i = floaters.length - 1; i >= 0; i--) { floaters[i].life -= STEP; floaters[i].y -= 30 * STEP; if (floaters[i].life <= 0) floaters.splice(i, 1); }
    if (shake > 0) shake *= 0.9;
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
  function circle(x, y, r, fill) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); }

  function drawArena() {
    ctx.fillStyle = "#0b0e1c"; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(120,140,220,0.07)"; ctx.lineWidth = 1;
    ctx.beginPath();
    for (var x = 80; x < W; x += 80) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (var y = 80; y < H; y += 80) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();
    ctx.strokeStyle = "#3a4688"; ctx.lineWidth = 6; ctx.strokeRect(3, 3, W - 6, H - 6);
  }

  function drawMarker(m) {
    var d = TYPES[m.type], f = m.t / MARKER_TIME, pulse = 0.5 + 0.5 * Math.sin(m.t * 18);
    ctx.strokeStyle = d.color; ctx.lineWidth = 3; ctx.globalAlpha = 0.45 + 0.4 * pulse;
    ctx.beginPath(); ctx.arc(m.x, m.y, d.r + 6 + 22 * f, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 0.25 + 0.4 * (1 - f);
    circle(m.x, m.y, d.r * (1 - f * 0.4), d.color);
    ctx.globalAlpha = 1;
  }

  function drawEnemy(e) {
    var d = TYPES[e.type], fill = e.flash > 0 ? "#ffffff" : d.color, r = e.r;
    if (e.type === "dasher") {
      if (e.mode === "tele") {
        ctx.strokeStyle = "rgba(255,169,77," + (0.3 + 0.5 * Math.abs(Math.sin(e.mt * 30))) + ")"; ctx.lineWidth = 3; ctx.setLineDash([10, 8]);
        ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + e.dx * 380, e.y + e.dy * 380); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.mode === "walk" ? e.ang : Math.atan2(e.dy, e.dx));
      ctx.fillStyle = e.mode === "dash" ? "#fff2c8" : fill;
      ctx.beginPath(); ctx.moveTo(r + 4, 0); ctx.lineTo(-r * 0.8, r); ctx.lineTo(-r * 0.4, 0); ctx.lineTo(-r * 0.8, -r); ctx.closePath(); ctx.fill();
      ctx.restore();
      return;
    }
    if (e.type === "shooter") {
      ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.ang);
      ctx.fillStyle = fill; rrect(-r, -r, r * 2, r * 2, 4); ctx.fill();
      ctx.fillStyle = d.dark; ctx.fillRect(r - 2, -3, 9, 6);
      ctx.restore();
      return;
    }
    circle(e.x, e.y, r, fill);
    circle(e.x, e.y, r * 0.5, e.flash > 0 ? "#ffffff" : d.dark);
    if (e.type === "splitter") { ctx.strokeStyle = "#f0dcff"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(e.x - r * 0.7, e.y); ctx.lineTo(e.x + r * 0.7, e.y); ctx.stroke(); }
  }

  function drawPlayer() {
    if (invulnT > 0 && Math.floor(invulnT * 14) % 2 === 0) ctx.globalAlpha = 0.35;
    var a = Math.atan2(aimY - player.y, aimX - player.x);
    ctx.save(); ctx.translate(player.x, player.y); ctx.rotate(a);
    ctx.fillStyle = "#bff6ff"; ctx.fillRect(6, -4, 17, 8);
    ctx.restore();
    circle(player.x, player.y, PLAYER_R, "#35e0ff");
    circle(player.x, player.y, PLAYER_R * 0.5, "#0b3a47");
    ctx.globalAlpha = 1;
  }

  function drawWorld() {
    var i;
    for (i = 0; i < markers.length; i++) drawMarker(markers[i]);
    for (i = 0; i < enemies.length; i++) drawEnemy(enemies[i]);
    for (i = 0; i < ebullets.length; i++) { var eb = ebullets[i]; if (eb.on) { circle(eb.x, eb.y, 6, "#ff7a45"); circle(eb.x, eb.y, 3, "#fff2c8"); } }
    ctx.fillStyle = "#ffe08a";
    for (i = 0; i < bullets.length; i++) { var b = bullets[i]; if (!b.on) continue; ctx.beginPath(); ctx.arc(b.x, b.y, BULLET_R, 0, Math.PI * 2); ctx.fill(); }
    if (state !== "over") drawPlayer();
    for (i = 0; i < particles.length; i++) {
      var p = particles[i]; if (!p.on) continue;
      ctx.globalAlpha = Math.max(0, p.life / p.max); ctx.fillStyle = p.color; ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    for (i = 0; i < floaters.length; i++) { var f = floaters[i]; ctx.globalAlpha = Math.min(1, f.life * 2); text(f.str, f.x, f.y, 18, f.color, "center", "700"); }
    ctx.globalAlpha = 1;
    if (state === "play" || state === "paused") { // aim reticle
      ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(aimX, aimY, 9, 0, Math.PI * 2); ctx.moveTo(aimX - 15, aimY); ctx.lineTo(aimX - 5, aimY); ctx.moveTo(aimX + 5, aimY); ctx.lineTo(aimX + 15, aimY);
      ctx.moveTo(aimX, aimY - 15); ctx.lineTo(aimX, aimY - 5); ctx.moveTo(aimX, aimY + 5); ctx.lineTo(aimX, aimY + 15); ctx.stroke();
    }
  }

  function hud() {
    ctx.fillStyle = "rgba(7,8,15,0.55)"; ctx.fillRect(0, 0, W, 44);
    text("WAVE " + wave, 22, 23, 24, "#ffffff", "left", "800");
    text(remaining() + " left", 150, 24, 15, "#9aa3c7", "left");
    // HP pips
    var n = player.maxHp, x0 = W / 2 - (n * 26) / 2;
    text("HP", x0 - 14, 23, 14, "#9aa3c7", "right", "700");
    for (var i = 0; i < n; i++) {
      ctx.fillStyle = i < player.hp ? "#ff5d73" : "rgba(255,93,115,0.18)";
      rrect(x0 + i * 26, 11, 20, 22, 5); ctx.fill();
    }
    text("BEST " + best, W - 22, 23, 20, "#ffc247", "right", "700");
    var x = W - 150;
    if (autoFire) { ctx.fillStyle = "#35e0ff"; rrect(x - 66, 11, 62, 22, 6); ctx.fill(); text("AUTO", x - 35, 23, 14, "#07202a", "center", "800"); }
    if (muted) text("MUTED", x - (autoFire ? 80 : 4), 23, 13, "#9aa3c7", "right");
  }

  function panel(h) {
    ctx.fillStyle = "rgba(7,8,15,0.74)"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(20,24,48,0.94)"; rrect(W / 2 - 300, H / 2 - h / 2, 600, h, 16); ctx.fill();
    ctx.strokeStyle = "#35e0ff"; ctx.lineWidth = 2; rrect(W / 2 - 300, H / 2 - h / 2, 600, h, 16); ctx.stroke();
  }

  function drawUpgrade() {
    ctx.fillStyle = "rgba(7,8,15,0.8)"; ctx.fillRect(0, 0, W, H);
    text("WAVE " + wavesCleared + " CLEARED", W / 2, 120, 48, "#ffffff", "center", "800");
    text(newBest ? "New best!" : "Best: " + best + " waves", W / 2, 170, 20, newBest ? "#ffc247" : "#9aa3c7", "center", "700");
    text("Choose an upgrade  (click or press 1 / 2 / 3)", W / 2, 215, 20, "#c9d0f0");
    for (var i = 0; i < offers.length; i++) {
      var o = offers[i], c = cardRect(i), hot = hoverCard === i && pickT >= PICK_LOCK;
      ctx.fillStyle = hot ? "rgba(40,48,92,0.98)" : "rgba(20,24,48,0.96)"; rrect(c.x, c.y, c.w, c.h, 16); ctx.fill();
      ctx.strokeStyle = o.color; ctx.lineWidth = hot ? 4 : 2; rrect(c.x, c.y, c.w, c.h, 16); ctx.stroke();
      circle(c.x + 44, c.y + 44, 22, o.color); text("" + (i + 1), c.x + 44, c.y + 45, 24, "#07080f", "center", "800");
      text(o.name, c.x + c.w / 2, c.y + 110, 30, "#ffffff", "center", "800");
      text(o.desc, c.x + c.w / 2, c.y + 160, 18, "#c9d0f0");
      var have = upCount(o.id);
      text(have > 0 ? "Owned x" + have : "New", c.x + c.w / 2, c.y + 225, 16, have > 0 ? o.color : "#9aa3c7", "center", "700");
    }
    if (pickT < PICK_LOCK) { ctx.fillStyle = "rgba(7,8,15,0.35)"; ctx.fillRect(0, 240, W, 290); }
  }

  function setCursor() {
    var want = state === "play" ? "none" : "default";
    if (state === "upgrade" && hoverCard >= 0) want = "pointer";
    if (want !== cursorMode) { cursorMode = want; canvas.style.cursor = want; }
  }

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#07080f"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, offX, offY);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    if (shake > 0.3) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    drawArena();
    if (state !== "title") {
      drawWorld(); hud();
      if (state === "play" && bannerT > 0) {
        ctx.globalAlpha = Math.min(1, bannerT * 1.5);
        text("WAVE " + wave, W / 2, H / 2 - 120, 64, "#ffffff", "center", "800");
        text(wave === 1 ? "Move: WASD    Aim: mouse    Shoot: hold click" : "Get ready...", W / 2, H / 2 - 66, 20, "#c9d0f0");
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    if (state === "title") {
      panel(440);
      text("SWARM", W / 2, H / 2 - 170, 70, "#35e0ff", "center", "800");
      text("Survive wave after wave. Pick an upgrade between waves.", W / 2, H / 2 - 112, 18, "#c9d0f0");
      text("WASD  -  move        Mouse  -  aim", W / 2, H / 2 - 66, 18, "#ffffff");
      text("Hold left button  -  fire        F  -  auto-fire " + (autoFire ? "(ON)" : "(off)"), W / 2, H / 2 - 36, 18, "#ffffff");
      text("P / Esc  -  pause      M  -  mute" + (muted ? " (muted)" : ""), W / 2, H / 2 - 6, 16, "#9aa3c7");
      text("Best: " + best + (best === 1 ? " wave" : " waves"), W / 2, H / 2 + 52, 28, "#ffc247", "center", "700");
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(performance.now() / 300);
      text("Press Space, Enter or click to start", W / 2, H / 2 + 130, 20, "#ffffff"); ctx.globalAlpha = 1;
    } else if (state === "paused") {
      panel(190);
      text("PAUSED", W / 2, H / 2 - 40, 48, "#ffffff", "center", "800");
      text("Press P, Esc, Space or click to resume", W / 2, H / 2 + 22, 18, "#c9d0f0");
      text("M toggles sound   F toggles auto-fire", W / 2, H / 2 + 56, 15, "#9aa3c7");
    } else if (state === "upgrade") {
      drawUpgrade();
    } else if (state === "over") {
      panel(330);
      text("OVERRUN", W / 2, H / 2 - 120, 50, "#ff5d73", "center", "800");
      text("Waves survived", W / 2, H / 2 - 68, 18, "#9aa3c7");
      text("" + wavesCleared, W / 2, H / 2 - 12, 66, "#ffffff", "center", "800");
      text(newBest ? "New best!" : "Best: " + best, W / 2, H / 2 + 48, 24, newBest ? "#ffc247" : "#c9d0f0", "center", "700");
      text("Died on wave " + wave + "  -  " + kills + " enemies destroyed", W / 2, H / 2 + 82, 15, "#9aa3c7");
      ctx.globalAlpha = overT >= RESTART_LOCK ? 0.6 + 0.4 * Math.sin(performance.now() / 300) : 0.35;
      text("Press Space, Enter or click to retry", W / 2, H / 2 + 128, 19, "#ffffff"); ctx.globalAlpha = 1;
    }
    ctx.restore();
    setCursor();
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

  resetUps();
  player = { x: W / 2, y: H / 2, hp: START_HP, maxHp: START_HP };
  enemies = []; markers = []; queue = []; wave = 1; wavesCleared = 0; kills = 0; newBest = false; overT = 0; pickT = 0; shake = 0;
  waveActive = false; bannerT = 0; spawnT = 0; offers = []; hoverCard = -1;
  state = "title";
  resize();
  try { window.focus(); canvas.focus(); } catch (e) { /* ignore */ }
  window.requestAnimationFrame(frame);
})();
