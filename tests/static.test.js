"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const SCAN = ["index.html", "play.html", "own.html", "css", "js", "games"];
const CATEGORIES = ["Action", "Arcade", "Puzzle", "Platformer", "2 Player"];

function walk(p, out) {
  if (!fs.existsSync(p)) return out;
  if (fs.statSync(p).isDirectory()) {
    for (const f of fs.readdirSync(p)) walk(path.join(p, f), out);
  } else if (/\.(html|css|js|svg|json)$/.test(p)) out.push(p);
  return out;
}
const files = SCAN.flatMap((p) => walk(path.join(root, p), []));

// Links that appear only as text in a message and are never fetched. Unity's WebGL loader
// (games/anime-battlegrounds/Build/WebGL.loader.js) names this Firefox bug in a warning.
const TEXT_ONLY_URLS = ["https://bugzilla.mozilla.org/show_bug.cgi?id=1670675"];

test("no external URLs and no absolute paths in site files", () => {
  const bad = [];
  for (const f of files) {
    let text = fs.readFileSync(f, "utf8").replace(/http:\/\/www\.w3\.org\/2000\/svg/g, "");
    for (const u of TEXT_ONLY_URLS) text = text.split(u).join("");
    const rel = path.relative(root, f);
    if (/https?:\/\//.test(text)) bad.push(rel + ": external URL");
    if (/(?:src|href)=["']\/|url\(\s*["']?\//.test(text)) bad.push(rel + ": absolute path");
  }
  assert.deepEqual(bad, []);
});

test("game catalog is valid", () => {
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(root, "js/games.js"), "utf8"), sandbox);
  const games = sandbox.window.GAMES;
  assert.ok(Array.isArray(games), "window.GAMES must be an array");
  const seen = new Set();
  for (const g of games) {
    assert.match(g.id, /^[a-z0-9-]+$/);
    assert.ok(!seen.has(g.id), "duplicate id " + g.id);
    seen.add(g.id);
    assert.ok(CATEGORIES.includes(g.category), g.id + ": bad category");
    for (const k of ["title", "description", "controls"]) {
      assert.ok(typeof g[k] === "string" && g[k].trim(), g.id + ": missing " + k);
    }
    assert.ok(!Number.isNaN(Date.parse(g.added)), g.id + ": bad added date");
    const src = g.src || `games/${g.id}/index.html`;
    const thumb = g.thumb || `games/${g.id}/thumb.svg`;
    assert.ok(fs.existsSync(path.join(root, src)), g.id + ": missing " + src);
    assert.ok(fs.existsSync(path.join(root, thumb)), g.id + ": missing " + thumb);
  }
});

// Heuristic guard against clip-region accumulation: ctx.clip() without save()/restore()
// makes every frame's clip stack on the previous one until the next resize, so frame cost
// grows over time. In every game file, (1) each .clip( must be immediately preceded (among
// save/restore calls) by a .save(, and (2) .restore( calls must be at least as many as
// .clip( calls (a render() with an early return needs a restore on both exits).
test("game files save before and restore after every clip()", () => {
  const bad = [];
  for (const f of files) {
    if (!/[\\/]games[\\/].*\.js$/.test(f)) continue;
    const text = fs.readFileSync(f, "utf8");
    const rel = path.relative(root, f);
    let last = "", clips = 0, restores = 0;
    for (const m of text.matchAll(/\.(save|restore|clip)\(/g)) {
      if (m[1] === "clip") { clips++; if (last !== "save") bad.push(rel + ": clip() not preceded by save()"); }
      else { last = m[1]; if (m[1] === "restore") restores++; }
    }
    if (restores < clips) bad.push(rel + ": " + clips + " clip(), " + restores + " restore()");
  }
  assert.deepEqual(bad, []);
});

// Unity WebGL builds can phone home (analytics) from inside their compressed engine files,
// which the URL scan above cannot read. Every Unity game page must limit connections to the site.
test("Unity game pages block outside connections", () => {
  const bad = [];
  for (const id of fs.readdirSync(path.join(root, "games"))) {
    const page = path.join(root, "games", id, "index.html");
    if (!fs.existsSync(page)) continue;
    const html = fs.readFileSync(page, "utf8");
    if (!html.includes("createUnityInstance")) continue;
    if (!html.includes(`<meta http-equiv="Content-Security-Policy" content="connect-src 'self' blob: data:">`)) {
      bad.push("games/" + id + "/index.html: missing connect-src CSP");
    }
  }
  assert.deepEqual(bad, []);
});

test("own.html loads only scripts that exist", () => {
  const html = fs.readFileSync(path.join(root, "own.html"), "utf8");
  const srcs = [...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(srcs.includes("js/ownfile.js"), "own.html must load js/ownfile.js");
  assert.ok(srcs.includes("js/own.js"), "own.html must load js/own.js");
  for (const s of srcs) assert.ok(fs.existsSync(path.join(root, s)), s + " is missing");
});

test("play your own keeps the exact sandbox and permissions", () => {
  const js = fs.readFileSync(path.join(root, "js", "own.js"), "utf8");
  assert.ok(js.includes('"allow-scripts allow-pointer-lock allow-forms allow-modals"'), "sandbox string changed");
  assert.ok(js.includes('"fullscreen; autoplay; gamepad"'), "allow string changed");
  for (const bad of ["allow-same-origin", "allow-top-navigation", "allow-popups"]) {
    assert.ok(!js.includes(bad), "js/own.js must not contain " + bad);
  }
});
