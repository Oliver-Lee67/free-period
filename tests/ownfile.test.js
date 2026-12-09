const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const O = require("../js/ownfile.js");

test("isHtmlFile", () => {
  assert.equal(O.isHtmlFile("game.html", ""), true);
  assert.equal(O.isHtmlFile("GAME.HTM", ""), true);
  assert.equal(O.isHtmlFile("x", "text/html"), true);
  assert.equal(O.isHtmlFile("notes.txt", "text/plain"), false);
  assert.equal(O.isHtmlFile("pic.png", "image/png"), false);
  assert.equal(O.isHtmlFile("html", ""), false);
  assert.equal(O.isHtmlFile("game.html.txt", ""), false);
});

test("titleFromName", () => {
  assert.equal(O.titleFromName("Space Dodge.html"), "Space Dodge");
  assert.equal(O.titleFromName("RUN.HTM"), "RUN");
  assert.equal(O.titleFromName(".html"), "Your game");
  assert.equal(O.titleFromName("  my game .html"), "my game");
});

test("localRefs", () => {
  const html =
    '<script src="game.js"></script><link rel="stylesheet" href="css/style.css?v=2">' +
    "<img src='img/a.png#x'><img src=\"img/a.png\">" +
    '<script src="https://cdn.example.com/x.js"></script>' +
    '<img src="data:image/png;base64,AA"><a href="other.html">x</a>' +
    '<!-- <script src="old.js"></script> --><audio src="/snd/boom.mp3"></audio>';
  assert.deepEqual(O.localRefs(html), ["game.js", "css/style.css", "img/a.png", "/snd/boom.mp3"]);
  assert.deepEqual(O.localRefs("<p>hi</p>"), []);
});

test("withStorageShim placement", () => {
  const a = O.withStorageShim("<!DOCTYPE html><html><head><title>t</title></head>");
  assert.ok(a.startsWith("<!DOCTYPE html><html><head><script>"));
  assert.ok(a.indexOf("</script>") < a.indexOf("<title>"));
  assert.ok(a.indexOf("</script><title>") > 0);

  const b = O.withStorageShim("<!doctype html>\n<p>no head</p>");
  assert.ok(b.startsWith("<!doctype html><script>"));
  assert.ok(b.endsWith("</script>\n<p>no head</p>"));

  const c = O.withStorageShim("<header>x</header><p>");
  assert.ok(c.startsWith("<script>"));
  assert.ok(c.endsWith("</script><header>x</header><p>"));

  const d = O.withStorageShim("<HEAD lang=en>");
  assert.ok(d.startsWith("<HEAD lang=en><script>"));

  assert.ok(!O.SHIM.includes("</script"));
});

function makeCtx(opts) {
  opts = opts || {};
  const ctx = {};
  const doc = {};
  const boom = () => { throw new Error("SecurityError"); };
  if (!opts.workingStorage) {
    Object.defineProperty(ctx, "localStorage", { get: boom, configurable: true });
    Object.defineProperty(ctx, "sessionStorage", { get: boom, configurable: true });
  } else {
    ctx.localStorage = opts.workingStorage;
    ctx.sessionStorage = { getItem() { return null; } };
  }
  Object.defineProperty(doc, "cookie", { get: boom, set: boom, configurable: true });
  ctx.document = doc;
  ctx.window = ctx;
  ctx.self = ctx;
  ctx.origin = opts.origin || "null";
  ctx.listeners = {};
  ctx.addEventListener = (type, fn) => { (ctx.listeners[type] = ctx.listeners[type] || []).push(fn); };
  ctx.posted = [];
  ctx.parent = { postMessage: (m, t) => ctx.posted.push([m, t]) };
  vm.createContext(ctx);
  return ctx;
}

test("shim: localStorage and sessionStorage stand-ins", () => {
  const ctx = makeCtx();
  vm.runInContext(O.SHIM, ctx);
  const run = (s) => vm.runInContext(s, ctx);
  run('localStorage.setItem("hi", 5)');
  assert.equal(run('localStorage.getItem("hi")'), "5");
  assert.equal(run("localStorage.length"), 1);
  assert.equal(run("localStorage.key(0)"), "hi");
  assert.equal(run('localStorage.getItem("nope")'), null);
  assert.equal(run("sessionStorage.length"), 0);
  run('sessionStorage.setItem("s", "x")');
  assert.equal(run("sessionStorage.length"), 1);
  assert.equal(run('localStorage.getItem("s")'), null);
  run('localStorage.removeItem("hi")');
  assert.equal(run("localStorage.length"), 0);
  run('localStorage.setItem("a", 1)');
  run("localStorage.clear()");
  assert.equal(run("localStorage.length"), 0);
});

test("shim: document.cookie stand-in", () => {
  const ctx = makeCtx();
  vm.runInContext(O.SHIM, ctx);
  vm.runInContext('document.cookie = "a=1; path=/"; document.cookie = "b=2"', ctx);
  assert.equal(vm.runInContext("document.cookie", ctx), "a=1; b=2");
});

test("shim: leaves working storage untouched", () => {
  const fake = { getItem() { return null; }, marker: 1 };
  const ctx = makeCtx({ workingStorage: fake });
  vm.runInContext(O.SHIM, ctx);
  assert.equal(vm.runInContext("window.localStorage", ctx), fake);
});

test("localRefs catches unquoted attribute values", () => {
  const html = "<script src=game.js></script><link rel=stylesheet href=css/a.css><img src=" + "https:" + "//x.example/a.png>";
  assert.deepEqual(O.localRefs(html), ["game.js", "css/a.css"]);
});

test("withStorageShim: doctype after comment or processing instruction", () => {
  const r = O.withStorageShim("<!-- hi --><!DOCTYPE html><p>x</p>");
  assert.ok(r.startsWith("<!-- hi --><!DOCTYPE html><script>"));
  const x = O.withStorageShim('<?xml version="1.0"?><!DOCTYPE html><p>x</p>');
  assert.ok(x.startsWith('<?xml version="1.0"?><!DOCTYPE html><script>'));
});

test("withStorageShim: <head inside a script string is not a head", () => {
  const src = "<script>var s='<head>';</script>";
  const r = O.withStorageShim(src);
  assert.ok(r.startsWith("<script>" + O.SHIM + "</script>"));
  assert.ok(r.endsWith(src));
  const d = O.withStorageShim("<!DOCTYPE html>" + src);
  assert.ok(d.startsWith("<!DOCTYPE html><script>" + O.SHIM));
  assert.ok(d.endsWith(src));
});

test("shim: drop of files is forwarded to the parent", () => {
  const ctx = makeCtx();
  vm.runInContext(O.SHIM, ctx);
  assert.ok(ctx.listeners.drop && ctx.listeners.dragover);
  const f = { name: "b.html" };
  let prevented = 0;
  const ev = (type, over) => Object.assign({ type, dataTransfer: { types: ["Files"], files: [f] }, defaultPrevented: false, preventDefault() { prevented++; } }, over);
  ctx.listeners.dragover.forEach((fn) => fn(ev("dragover")));
  assert.equal(prevented, 1);
  assert.equal(ctx.posted.length, 0);
  ctx.listeners.drop.forEach((fn) => fn(ev("drop")));
  assert.equal(prevented, 2);
  assert.equal(ctx.posted.length, 1);
  assert.equal(ctx.posted[0][0].type, "fp-own-drop");
  assert.deepEqual(Array.from(ctx.posted[0][0].files), [f]);
  assert.equal(ctx.posted[0][1], "*");
});

test("shim: ignores drops the game already handled or that carry no files", () => {
  const ctx = makeCtx();
  vm.runInContext(O.SHIM, ctx);
  let prevented = 0;
  const base = { preventDefault() { prevented++; } };
  const f = {};
  ["dragover", "drop"].forEach((t) => {
    ctx.listeners[t].forEach((fn) => {
      fn(Object.assign({ type: t, dataTransfer: { types: ["Files"], files: [f] }, defaultPrevented: true }, base));
      fn(Object.assign({ type: t, dataTransfer: { types: ["text/plain"], files: [] }, defaultPrevented: false }, base));
      fn(Object.assign({ type: t, defaultPrevented: false }, base));
    });
  });
  assert.equal(prevented, 0);
  assert.equal(ctx.posted.length, 0);
});

test("shim: a non-null origin stops the page and installs nothing", () => {
  const ctx = makeCtx({ origin: "site-origin" });
  let stopped = 0;
  ctx.stop = () => { stopped++; };
  ctx.document.documentElement = { textContent: "" };
  vm.runInContext(O.SHIM, ctx);
  assert.equal(stopped, 1);
  assert.match(ctx.document.documentElement.textContent, /only run inside Free Period/);
  assert.equal(Object.keys(ctx.listeners).length, 0);
  assert.throws(() => vm.runInContext("localStorage.getItem('a')", ctx));
});

test("localRefs: only real file links, no false alarms", () => {
  assert.deepEqual(O.localRefs('<link rel=icon href=favicon.ico><link rel="manifest" href="m.json">'), []);
  assert.deepEqual(O.localRefs('<link rel="stylesheet" href="a.css">'), ["a.css"]);
  assert.deepEqual(O.localRefs('<link href="p.js" rel="modulepreload">'), ["p.js"]);
  assert.deepEqual(O.localRefs("<script>el.innerHTML = '<img src=\"' + url + '\">'</script>"), []);
  assert.deepEqual(O.localRefs('<img src="${p}">'), []);
  assert.deepEqual(O.localRefs("<!-- never closed <img src=a.png>"), []);
});

test("decodeHtml", () => {
  const enc = new TextEncoder();
  assert.equal(O.decodeHtml(enc.encode("café")), "café");
  assert.equal(O.decodeHtml(new Uint8Array([0x63, 0x61, 0x66, 0xe9])), "café");
  assert.equal(O.decodeHtml(new Uint8Array([0xef, 0xbb, 0xbf, 0x68, 0x69])), "hi");
  const meta = Buffer.concat([Buffer.from('<meta charset="iso-8859-2">'), Buffer.from([0xb1])]);
  assert.equal(O.decodeHtml(new Uint8Array(meta)), '<meta charset="iso-8859-2">ą');
  const bad = Buffer.concat([Buffer.from('<meta charset="nonsense-x">'), Buffer.from([0xe9])]);
  assert.equal(O.decodeHtml(new Uint8Array(bad)), '<meta charset="nonsense-x">é');
});
