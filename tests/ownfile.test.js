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
