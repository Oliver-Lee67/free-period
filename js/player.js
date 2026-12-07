// Player page: loads one game into an iframe and keeps keyboard focus inside it.
(function () {
  "use strict";
  var cfg = window.FP_CONFIG || {};
  var siteName = cfg.name || "Games";
  var games = (window.GAMES || []).map(FPCatalog.normalize);

  function $(id) { return document.getElementById(id); }

  function idList(name) {
    var v = FPStore.get(name, []);
    return Array.isArray(v) ? v.filter(function (x) { return typeof x === "string"; }) : [];
  }

  function gameId() {
    var m = /[?&]g=([^&#]*)/.exec(location.search);
    if (!m) return "";
    try { return decodeURIComponent(m[1].replace(/\+/g, " ")); } catch (e) { return ""; }
  }

  function showNotFound() {
    document.title = "Game not found \u00b7 " + siteName;
    $("stage").hidden = true;
    $("not-found").hidden = false;
  }

  function fullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }

  function init() {
    var game = FPCatalog.find(games, gameId());
    if (!game) { showNotFound(); return; }

    document.title = game.title + " \u00b7 " + siteName;
    $("game-title").textContent = game.title;
    FPStore.set("recent", FPCatalog.pushRecent(idList("recent"), game.id));

    var stage = $("stage");
    var wrap = $("frame-wrap");
    var frame = document.createElement("iframe");
    frame.title = game.title;
    frame.setAttribute("allow", "fullscreen; autoplay; gamepad");
    frame.src = game.src;
    wrap.appendChild(frame);

    function focusGame() {
      try { frame.focus(); } catch (e) { /* ignore */ }
    }
    frame.addEventListener("load", function () {
      focusGame();
      try { if (frame.contentWindow) frame.contentWindow.focus(); } catch (e) { /* ignore */ }
    });
    // Clicking inside the iframe focuses it natively; this covers clicks on the empty page area.
    wrap.addEventListener("mousedown", function (e) { if (e.target === wrap) setTimeout(focusGame, 0); });

    // Controls text (collapsible)
    var controlsText = $("controls-text");
    var controlsBtn = $("controls-toggle");
    if (game.controls) {
      controlsText.textContent = game.controls;
    } else {
      controlsText.hidden = true;
      controlsBtn.hidden = true;
    }
    controlsBtn.addEventListener("click", function () {
      controlsText.hidden = !controlsText.hidden;
      controlsBtn.setAttribute("aria-expanded", String(!controlsText.hidden));
    });

    // Favorite
    var fav = $("fav");
    function renderFav() {
      var on = idList("favorites").indexOf(game.id) !== -1;
      fav.textContent = on ? "\u2605" : "\u2606";
      fav.setAttribute("aria-pressed", String(on));
      var label = on ? "Remove from favorites" : "Add to favorites";
      fav.setAttribute("aria-label", label);
      fav.title = label;
      fav.classList.toggle("on", on);
    }
    fav.addEventListener("click", function () {
      FPStore.set("favorites", FPCatalog.toggleFavorite(idList("favorites"), game.id));
      renderFav();
    });
    renderFav();

    // Restart = reload the iframe
    $("restart").addEventListener("click", function () {
      try {
        frame.contentWindow.location.reload();
      } catch (e) {
        frame.src = game.src;
      }
    });

    // Fullscreen on the container so the game fills the screen
    var fsBtn = $("fullscreen");
    fsBtn.addEventListener("click", function () {
      if (fullscreenElement()) {
        var exit = document.exitFullscreen || document.webkitExitFullscreen;
        if (exit) exit.call(document);
        return;
      }
      var req = stage.requestFullscreen || stage.webkitRequestFullscreen;
      if (!req) return;
      try {
        var p = req.call(stage);
        if (p && p.catch) p.catch(function () { /* refused: stay windowed */ });
      } catch (e) { /* refused */ }
    });
    function onFsChange() { stage.classList.toggle("is-fullscreen", !!fullscreenElement()); focusGame(); }
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("webkitfullscreenchange", onFsChange);

    // After any top-bar button, hand focus back to the game.
    $("bar").addEventListener("click", function (e) {
      if (e.target.closest && e.target.closest("button")) focusGame();
    });

    // The page itself must never scroll from game keys.
    document.addEventListener("keydown", function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;   // browser shortcuts (Alt+Left = Back) pass through
      var t = e.target;   // let focused buttons, links and form controls handle Space/arrows themselves
      if (t && t.closest && t.closest("button, a, input, select, textarea, [contenteditable]")) return;
      var k = e.key;
      if (k === " " || k === "Spacebar" || k === "ArrowUp" || k === "ArrowDown" ||
          k === "ArrowLeft" || k === "ArrowRight" || k === "PageUp" || k === "PageDown") {
        e.preventDefault();
      }
    });
  }

  init();
})();
