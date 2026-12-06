"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const FPSaveCode = require("../js/savecode.js");
const { fakeStorage } = require("./helpers.js");

test("round-trips entries", () => {
  const e = { "fp:favorites": '["swarm"]', "fp:ledge:best": "61.2" };
  assert.deepEqual(FPSaveCode.decode(FPSaveCode.encode(e)), e);
});

test("round-trips accents and emoji", () => {
  const e = { "fp:note": "héllo 🎮" };
  assert.deepEqual(FPSaveCode.decode(FPSaveCode.encode(e)), e);
});

test("encode output starts with FP1:", () => {
  assert.ok(FPSaveCode.encode({ "fp:a": "1" }).startsWith("FP1:"));
});

test("decode rejects bad codes", () => {
  const good = FPSaveCode.encode({ "fp:favorites": '["swarm"]', "fp:ledge:best": "61.2" });
  const arr = "FP1:" + Buffer.from("[1,2]").toString("base64");
  for (const bad of ["", "FP2:abc", "FP1:%%%", good.slice(0, -5), arr]) {
    assert.throws(() => FPSaveCode.decode(bad), Error, JSON.stringify(bad));
  }
  assert.throws(() => FPSaveCode.decode(null), Error);
});

test("apply ignores non-fp keys and non-string values, returns count", () => {
  const st = fakeStorage();
  const n = FPSaveCode.apply(st, { "fp:a": "1", theme: "dark", "fp:b": 2, "fp:c": "3" });
  assert.equal(n, 2);
  assert.equal(st.getItem("fp:a"), "1");
  assert.equal(st.getItem("fp:c"), "3");
  assert.equal(st.getItem("theme"), null);
  assert.equal(st.getItem("fp:b"), null);
});

test("collect skips non-fp keys", () => {
  const st = fakeStorage({ "fp:a": "1", other: "x", "fp:b": "2" });
  assert.deepEqual(FPSaveCode.collect(st), { "fp:a": "1", "fp:b": "2" });
});
