// Pure catalog helpers shared by the portal and player pages (no DOM, no storage).
(function () {
  "use strict";
  var CATEGORIES = ["Action", "Arcade", "Puzzle", "Platformer", "2 Player"];
  var NEW_WINDOW_MS = 14 * 86400000;

  function normalize(game) {
    var g = {};
    Object.keys(game).forEach(function (k) { g[k] = game[k]; });
    if (!g.src) g.src = "games/" + g.id + "/index.html";
    if (!g.thumb) g.thumb = "games/" + g.id + "/thumb.svg";
    return g;
  }

  function filter(games, opts) {
    opts = opts || {};
    var q = String(opts.query || "").trim().toLowerCase();
    var cat = opts.category;
    return games.filter(function (g) {
      if (cat && cat !== "All" && g.category !== cat) return false;
      if (!q) return true;
      return [g.title, g.description, g.category].some(function (s) {
        return String(s || "").toLowerCase().indexOf(q) !== -1;
      });
    });
  }

  function isNew(game, nowMs) {
    var t = Date.parse(game.added);
    if (isNaN(t)) return false;
    return nowMs - t <= NEW_WINDOW_MS;
  }

  function find(games, id) {
    for (var i = 0; i < games.length; i++) if (games[i].id === id) return games[i];
    return null;
  }

  function pushRecent(list, id, max) {
    var n = max === undefined ? 6 : max;
    return [id].concat(list.filter(function (x) { return x !== id; })).slice(0, n);
  }

  function toggleFavorite(list, id) {
    return list.indexOf(id) === -1
      ? list.concat([id])
      : list.filter(function (x) { return x !== id; });
  }

  var api = {
    CATEGORIES: CATEGORIES,
    normalize: normalize,
    filter: filter,
    isNew: isNew,
    find: find,
    pushRecent: pushRecent,
    toggleFavorite: toggleFavorite,
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else window.FPCatalog = api;
})();
