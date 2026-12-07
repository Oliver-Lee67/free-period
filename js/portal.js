// Portal page: search, category chips, recent/favorites rows, card grid, save-code panel.
(function () {
  "use strict";
  var cfg = window.FP_CONFIG || {};
  var games = (window.GAMES || []).map(FPCatalog.normalize);
  var state = { query: "", category: "All" };

  function $(id) { return document.getElementById(id); }

  function storedIds(name) {
    var v = FPStore.get(name, []);
    if (!Array.isArray(v)) return [];
    return v.filter(function (id) { return typeof id === "string" && FPCatalog.find(games, id); });
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function card(g) {
    var a = el("a", "card");
    a.href = "play.html?g=" + encodeURIComponent(g.id);
    var img = el("img");
    img.alt = "";
    img.loading = "lazy";
    function missing() {   // missing thumbnail: show a plain placeholder with the first letter
      var ph = el("div", "thumb-missing", (g.title || g.id || "?").charAt(0).toUpperCase());
      ph.setAttribute("aria-hidden", "true");
      if (img.parentNode) img.parentNode.replaceChild(ph, img);
    }
    img.addEventListener("error", missing);
    img.src = g.thumb;
    a.appendChild(img);
    if (img.complete && img.naturalWidth === 0 && img.getAttribute("src")) missing();
    if (FPCatalog.isNew(g, Date.now())) a.appendChild(el("span", "badge", "New"));
    var body = el("div", "card-body");
    body.appendChild(el("div", "card-title", g.title));
    body.appendChild(el("div", "card-desc", g.description));
    body.appendChild(el("div", "card-cat", g.category));
    a.appendChild(body);
    return a;
  }

  function fill(container, list) {
    container.textContent = "";
    list.forEach(function (g) { container.appendChild(card(g)); });
  }

  function byIds(ids) {
    return ids.map(function (id) { return FPCatalog.find(games, id); });
  }

  function renderRows() {
    var recent = byIds(storedIds("recent"));
    var favs = byIds(storedIds("favorites"));
    fill($("recent-grid"), recent);
    fill($("fav-grid"), favs);
    $("recent-section").hidden = recent.length === 0;
    $("fav-section").hidden = favs.length === 0;
  }

  function renderGrid() {
    var list = FPCatalog.filter(games, state);
    fill($("grid"), list);
    var empty = $("empty");
    if (games.length === 0) {
      empty.textContent = "No games yet — see the README to add one";
      empty.hidden = false;
    } else if (list.length === 0) {
      empty.textContent = "No games match your search.";
      empty.hidden = false;
    } else {
      empty.hidden = true;
    }
  }

  function renderChips() {
    var nav = $("chips");
    nav.textContent = "";
    ["All"].concat(FPCatalog.CATEGORIES).forEach(function (c) {
      var b = el("button", "chip", c);
      b.type = "button";
      b.setAttribute("aria-pressed", String(c === state.category));
      b.addEventListener("click", function () {
        state.category = c;
        renderChips();
        renderGrid();
      });
      nav.appendChild(b);
    });
  }

  function setStatus(id, text, kind) {
    var s = $(id);
    s.textContent = text;
    s.className = "status" + (kind ? " " + kind : "");
  }

  var NO_STORAGE = "Saving isn't available in this browser.";

  function copyCode() {
    var code;
    try {
      code = FPSaveCode.encode(FPSaveCode.collect(localStorage));
    } catch (e) {
      setStatus("copy-status", NO_STORAGE, "error");
      return;
    }
    var out = $("save-out");
    out.value = code;
    out.focus();
    out.select();
    var done = function () { setStatus("copy-status", "Copied. Paste it on your other copy.", "ok"); };
    var fallback = function () { setStatus("copy-status", "Select the code above and copy it (Ctrl+C).", ""); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(done, fallback);
    } else {
      fallback();
    }
  }

  function loadCode() {
    var entries;
    try {
      entries = FPSaveCode.decode($("save-in").value);
    } catch (e) {
      setStatus("load-status", e.message, "error");
      return;
    }
    if (!window.confirm("This replaces matching saved progress on this copy. Continue?")) {
      setStatus("load-status", "Cancelled. Nothing changed.", "");
      return;
    }
    try {
      var n = FPSaveCode.apply(localStorage, entries);
      setStatus("load-status", "Loaded " + n + " saved item" + (n === 1 ? "" : "s") + ".", "ok");
    } catch (e) {
      setStatus("load-status", NO_STORAGE, "error");
      return;
    }
    renderRows();
  }

  function init() {
    var name = cfg.name || "Games";
    document.title = name;
    $("site-name").textContent = name;
    $("site-tagline").textContent = cfg.tagline || "";

    renderChips();
    renderRows();
    renderGrid();

    var search = $("search");
    search.addEventListener("input", function () {
      state.query = search.value;
      renderGrid();
    });

    var toggle = $("save-toggle");
    var panel = $("save-panel");
    toggle.addEventListener("click", function () {
      panel.hidden = !panel.hidden;
      toggle.setAttribute("aria-expanded", String(!panel.hidden));
    });
    $("save-copy").addEventListener("click", copyCode);
    $("save-load").addEventListener("click", loadCode);

    document.addEventListener("keydown", function (e) {
      var t = e.target;
      var typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
      if (e.key === "/" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        search.focus();
      } else if (e.key === "Escape" && !panel.hidden) {
        panel.hidden = true;
        toggle.setAttribute("aria-expanded", "false");
        toggle.focus();
      }
    });

    // Back/forward cache: refresh the rows when returning from a game.
    window.addEventListener("pageshow", renderRows);
  }

  init();
})();
