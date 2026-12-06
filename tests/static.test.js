"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const SCAN = ["index.html", "play.html", "css", "js", "games"];
const CATEGORIES = ["Action", "Arcade", "Puzzle", "Platformer", "2 Player"];

function walk(p, out) {
  if (!fs.existsSync(p)) return out;
  if (fs.statSync(p).isDirectory()) {
    for (const f of fs.readdirSync(p)) walk(path.join(p, f), out);
  } else if (/\.(html|css|js|svg|json)$/.test(p)) out.push(p);
  return out;
}
const files = SCAN.flatMap((p) => walk(path.join(root, p), []));

test("no external URLs and no absolute paths in site files", () => {
  const bad = [];
  for (const f of files) {
    const text = fs.readFileSync(f, "utf8").replace(/http:\/\/www\.w3\.org\/2000\/svg/g, "");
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
