"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const FPStore = require("../js/store.js");
const { fakeStorage, throwingStorage } = require("./helpers.js");

test("get returns a stored object", () => {
  const s = FPStore.withStorage(fakeStorage({ "fp:favorites": '["swarm"]' }));
  assert.deepEqual(s.get("favorites", []), ["swarm"]);
});

test("get returns fallback for a missing key", () => {
  const s = FPStore.withStorage(fakeStorage());
  assert.equal(s.get("nope", 7), 7);
});

test("get returns fallback for bad JSON", () => {
  const s = FPStore.withStorage(fakeStorage({ "fp:x": "{not json" }));
  assert.deepEqual(s.get("x", "fb"), "fb");
});

test("get returns fallback when storage throws", () => {
  const s = FPStore.withStorage(throwingStorage());
  assert.equal(s.get("x", "fb"), "fb");
});

test("set returns false on throwing storage, true otherwise", () => {
  assert.equal(FPStore.withStorage(throwingStorage()).set("x", 1), false);
  assert.equal(FPStore.withStorage(fakeStorage()).set("x", 1), true);
});

test("keys are written with the fp: prefix as JSON", () => {
  const st = fakeStorage();
  FPStore.withStorage(st).set("ledge:best", 61.2);
  assert.equal(st.getItem("fp:ledge:best"), "61.2");
  assert.equal(st.getItem("ledge:best"), null);
});

test("default export tolerates localStorage access throwing", () => {
  const desc = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() { throw new Error("blocked"); },
  });
  try {
    assert.equal(FPStore.get("x", "fb"), "fb");
    assert.equal(FPStore.set("x", 1), false);
  } finally {
    if (desc) Object.defineProperty(globalThis, "localStorage", desc);
    else delete globalThis.localStorage;
  }
});
