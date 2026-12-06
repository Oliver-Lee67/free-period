// Save codes: "FP1:" + base64(UTF-8 JSON of {key: value}) for every "fp:" key.
(function () {
  "use strict";
  var PREFIX = "fp:";
  var TAG = "FP1:";

  function toBase64(str) {
    var bytes = new TextEncoder().encode(str);
    var bin = "";
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function fromBase64(b64) {
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  }

  function collect(storage) {
    var out = {};
    for (var i = 0; i < storage.length; i++) {
      var k = storage.key(i);
      if (typeof k === "string" && k.indexOf(PREFIX) === 0) out[k] = storage.getItem(k);
    }
    return out;
  }

  function encode(entries) {
    return TAG + toBase64(JSON.stringify(entries));
  }

  function decode(code) {
    if (typeof code !== "string") throw new Error("That is not a save code.");
    code = code.trim();
    if (code.indexOf(TAG) !== 0) throw new Error("That does not look like a Free Period save code (it should start with FP1:).");
    var data;
    try {
      data = JSON.parse(fromBase64(code.slice(TAG.length)));
    } catch (e) {
      throw new Error("This save code is damaged or incomplete. Try copying it again.");
    }
    if (data === null || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("This save code does not contain valid save data.");
    }
    return data;
  }

  function apply(storage, entries) {
    var n = 0;
    Object.keys(entries).forEach(function (k) {
      if (k.indexOf(PREFIX) === 0 && typeof entries[k] === "string") {
        storage.setItem(k, entries[k]);
        n++;
      }
    });
    return n;
  }

  var api = { collect: collect, encode: encode, decode: decode, apply: apply };
  if (typeof module === "object" && module.exports) module.exports = api;
  else window.FPSaveCode = api;
})();
