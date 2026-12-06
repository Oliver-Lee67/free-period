"use strict";

function fakeStorage(initial) {
  const data = new Map(Object.entries(initial || {}));
  return {
    get length() { return data.size; },
    key(i) { const k = Array.from(data.keys())[i]; return k === undefined ? null : k; },
    getItem(k) { return data.has(k) ? data.get(k) : null; },
    setItem(k, v) { data.set(String(k), String(v)); },
    removeItem(k) { data.delete(k); },
  };
}

function throwingStorage() {
  const boom = () => { throw new Error("storage blocked"); };
  return {
    get length() { return boom(); },
    key: boom,
    getItem: boom,
    setItem: boom,
    removeItem: boom,
  };
}

module.exports = { fakeStorage, throwingStorage };
