// Play your own: runs one dropped HTML file in a sealed-off iframe. Nothing is stored or uploaded.
(function () {
  "use strict";
  var cfg = window.FP_CONFIG || {};
  var siteName = cfg.name || "Games";
  var DEFAULT_TITLE = "Play your own";

  function $(id) { return document.getElementById(id); }

  var stage = $("stage");
  var wrap = $("frame-wrap");
  var drop = $("drop");
  var status = $("drop-status");
  var note = $("own-note");
  var titleEl = $("game-title");
  var gameButtons = [$("another"), $("restart"), $("fullscreen")];

  var url = "";
  var title = "";
  var frame = null;
  var readSeq = 0;   // bumped by every new file and by reset(), so a slow read never overrides a newer action

  function revoke() {
    if (url) { URL.revokeObjectURL(url); url = ""; }
  }

  function fullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }

  function focusGame() {
    try { if (frame) frame.focus(); } catch (e) { /* ignore */ }
  }

  // A rejected file never ends a game that is playing: the reason goes in the note instead.
  function showMessage(text) {
    if (url) { note.textContent = text; note.hidden = false; return; }
    status.textContent = text;
    drop.hidden = false;
  }

  function mountFrame() {
    if (frame && frame.parentNode) frame.parentNode.removeChild(frame);
    var f = document.createElement("iframe");
    f.setAttribute("sandbox", "allow-scripts allow-pointer-lock allow-forms allow-modals");
    f.setAttribute("allow", "fullscreen; autoplay; gamepad");
    f.title = title;
    f.addEventListener("load", function () {
      focusGame();
      try { if (f.contentWindow) f.contentWindow.focus(); } catch (e) { /* ignore */ }
    });
    f.src = url;
    wrap.appendChild(f);
    frame = f;
  }

  function missingNote(refs) {
    var shown = refs.slice(0, 3).join(", ");
    var more = refs.length > 3 ? " and " + (refs.length - 3) + " more" : "";
    return "This game seems to need other files (" + shown + more +
      "). Only single-file games work, so parts may be missing.";
  }

  function start(text, file) {
    revoke();
    url = URL.createObjectURL(new Blob([FPOwnFile.withStorageShim(text)], { type: "text/html;charset=utf-8" }));
    title = FPOwnFile.titleFromName(file.name);
    titleEl.textContent = title;
    document.title = title + " \u00b7 " + siteName;
    status.textContent = "";
    drop.hidden = true;
    wrap.hidden = false;
    gameButtons.forEach(function (b) { b.hidden = false; });
    var refs = FPOwnFile.localRefs(text);
    if (refs.length) { note.textContent = missingNote(refs); note.hidden = false; } else { note.hidden = true; }
    mountFrame();
  }

  // Of several files, play the first HTML one; if none is, the first, so its "isn't an HTML file" message shows.
  function pickFile(files) {
    var list = Array.prototype.slice.call(files || []);
    for (var i = 0; i < list.length; i++) {
      if (FPOwnFile.isHtmlFile(list[i].name, list[i].type)) return list[i];
    }
    return list[0] || null;
  }

  function showOpening() {
    if (url) { note.textContent = "Opening\u2026"; note.hidden = false; return; }
    status.textContent = "Opening\u2026";
  }

  function playFile(file) {
    var seq = ++readSeq;
    if (!FPOwnFile.isHtmlFile(file.name, file.type)) {
      showMessage("That isn't an HTML file. Pick a file ending in .html.");
      return;
    }
    showOpening();
    var reader = new FileReader();
    reader.onerror = function () { if (seq === readSeq) showMessage("Couldn't read that file."); };
    reader.onload = function () {
      if (seq !== readSeq) return;
      var text = FPOwnFile.decodeHtml(new Uint8Array(reader.result));
      if (!text.trim()) { showMessage("That file is empty."); return; }
      start(text, file);
    };
    reader.readAsArrayBuffer(file);
  }

  function reset() {
    readSeq++;
    revoke();
    if (frame && frame.parentNode) frame.parentNode.removeChild(frame);
    frame = null;
    wrap.hidden = true;
    gameButtons.forEach(function (b) { b.hidden = true; });
    note.hidden = true;
    titleEl.textContent = DEFAULT_TITLE;
    document.title = DEFAULT_TITLE + " \u00b7 " + siteName;
    status.textContent = "";
    drop.hidden = false;
  }

  document.title = DEFAULT_TITLE + " \u00b7 " + siteName;

  // Choosing a file
  var input = $("file-input");
  $("choose").addEventListener("click", function () { input.click(); });
  input.addEventListener("change", function () {
    var file = pickFile(input.files);   // before clearing: the list empties with the input
    input.value = "";   // so choosing the same file again fires change
    if (file) playFile(file);
  });

  // Dropping a file anywhere on the page (also while a game plays, so a drop never navigates away)
  document.addEventListener("dragover", function (e) {
    e.preventDefault();
    document.body.classList.add("dragging");
  });
  function stopDragging() { document.body.classList.remove("dragging"); }
  document.addEventListener("dragleave", stopDragging);
  document.addEventListener("dragend", stopDragging);
  document.addEventListener("drop", function (e) {
    e.preventDefault();
    stopDragging();
    var file = pickFile(e.dataTransfer && e.dataTransfer.files);
    if (file) playFile(file);
  });

  // A file dropped onto the playing game is forwarded by the stand-in script in the frame.
  // Only the current game frame is listened to, and only for this one message.
  window.addEventListener("message", function (e) {
    if (!frame || e.source !== frame.contentWindow) return;
    var d = e.data;
    if (!d || d.type !== "fp-own-drop" || !Array.isArray(d.files)) return;
    var files = d.files.filter(function (f) { return f instanceof File; });
    var file = pickFile(files);
    if (file) playFile(file);
  });

  $("another").addEventListener("click", function () { reset(); $("choose").focus(); });
  // A cross-origin sandboxed frame can't be reloaded in place, so Restart mounts a fresh one.
  $("restart").addEventListener("click", function () { if (url) mountFrame(); });
  window.addEventListener("pagehide", revoke);
  // A page restored from the back-forward cache has lost its game's URL: start clean.
  window.addEventListener("pageshow", function (e) { if (e.persisted) reset(); });

  // Fullscreen on the container so the game fills the screen
  $("fullscreen").addEventListener("click", function () {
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
  wrap.addEventListener("mousedown", function (e) { if (e.target === wrap) setTimeout(focusGame, 0); });

  // The page itself must never scroll from game keys.
  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;   // browser shortcuts pass through
    var t = e.target;   // let focused buttons, links and form controls handle Space/arrows themselves
    if (t && t.closest && t.closest("button, a, input, select, textarea, [contenteditable]")) return;
    var k = e.key;
    if (k === " " || k === "Spacebar" || k === "ArrowUp" || k === "ArrowDown" ||
        k === "ArrowLeft" || k === "ArrowRight" || k === "PageUp" || k === "PageDown") {
      e.preventDefault();
    }
  });
})();
