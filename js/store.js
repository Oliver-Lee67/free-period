// Safe localStorage wrapper. Every key is namespaced "fp:" and every access is
// guarded, so blocked or broken storage never throws into the page.
(function () {
  "use strict";
  var PREFIX = "fp:";

  function create(getStorage) {
    return {
      get: function (name, fallback) {
        try {
          var raw = getStorage().getItem(PREFIX + name);
          if (raw === null || raw === undefined) return fallback;
          return JSON.parse(raw);
        } catch (e) {
          return fallback;
        }
      },
      set: function (name, value) {
        try {
          getStorage().setItem(PREFIX + name, JSON.stringify(value));
          return true;
        } catch (e) {
          return false;
        }
      },
    };
  }

  // Default instance looks up localStorage on every call: merely touching it can throw.
  var api = create(function () { return localStorage; });
  api.withStorage = function (storage) {
    return create(function () { return storage; });
  };

  if (typeof module === "object" && module.exports) module.exports = api;
  else window.FPStore = api;
})();
