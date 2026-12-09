// Pure helpers for the "Play your own" page (no DOM, no storage).
(function () {
  "use strict";

  // Runs inside the sandboxed frame before the game's own scripts. Without
  // allow-same-origin the frame has an opaque origin, so touching localStorage,
  // sessionStorage or document.cookie throws; swap in in-memory stand-ins.
  var SHIM = "(function () {\n" +
    "  try {\n" +
    "    if (typeof self !== \"undefined\" && typeof self.origin === \"string\" && self.origin !== \"null\") {\n" +
    "      window.stop();\n" +
    "      document.documentElement.textContent = \"This game can only run inside Free Period's Play your own page.\";\n" +
    "      return;\n" +
    "    }\n" +
    "  } catch (e) { return; }\n" +
    "  function makeStore() {\n" +
    "    var data = {};\n" +
    "    var store = {\n" +
    "      getItem: function (k) { k = String(k); return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },\n" +
    "      setItem: function (k, v) { data[String(k)] = String(v); },\n" +
    "      removeItem: function (k) { delete data[String(k)]; },\n" +
    "      clear: function () { data = {}; },\n" +
    "      key: function (i) { var ks = Object.keys(data); return i >= 0 && i < ks.length ? ks[i] : null; }\n" +
    "    };\n" +
    "    Object.defineProperty(store, \"length\", { get: function () { return Object.keys(data).length; } });\n" +
    "    return store;\n" +
    "  }\n" +
    "  [\"localStorage\", \"sessionStorage\"].forEach(function (name) {\n" +
    "    try {\n" +
    "      var broken = false;\n" +
    "      try { window[name].getItem(\"__fp_probe__\"); } catch (e) { broken = true; }\n" +
    "      if (broken) Object.defineProperty(window, name, { value: makeStore(), configurable: true });\n" +
    "    } catch (e) {}\n" +
    "  });\n" +
    "  try {\n" +
    "    var broken = false;\n" +
    "    try { void document.cookie; } catch (e) { broken = true; }\n" +
    "    if (broken) {\n" +
    "      var jar = {};\n" +
    "      Object.defineProperty(document, \"cookie\", {\n" +
    "        configurable: true,\n" +
    "        get: function () { return Object.keys(jar).map(function (k) { return k + \"=\" + jar[k]; }).join(\"; \"); },\n" +
    "        set: function (s) {\n" +
    "          try {\n" +
    "            var pair = String(s).split(\";\")[0];\n" +
    "            var i = pair.indexOf(\"=\");\n" +
    "            if (i < 0) return;\n" +
    "            var k = pair.slice(0, i).trim();\n" +
    "            if (k) jar[k] = pair.slice(i + 1).trim();\n" +
    "          } catch (e) {}\n" +
    "        }\n" +
    "      });\n" +
    "    }\n" +
    "  } catch (e) {}\n" +
    "  try {\n" +
    "    var hasFiles = function (e) {\n" +
    "      var dt = e.dataTransfer;\n" +
    "      return !e.defaultPrevented && dt && dt.types && Array.prototype.indexOf.call(dt.types, \"Files\") >= 0;\n" +
    "    };\n" +
    "    window.addEventListener(\"dragover\", function (e) {\n" +
    "      try { if (hasFiles(e)) e.preventDefault(); } catch (x) {}\n" +
    "    });\n" +
    "    window.addEventListener(\"drop\", function (e) {\n" +
    "      try {\n" +
    "        if (!hasFiles(e)) return;\n" +
    "        e.preventDefault();\n" +
    "        if (e.dataTransfer.files && e.dataTransfer.files.length) {\n" +
    "          parent.postMessage({ type: \"fp-own-drop\", files: Array.prototype.slice.call(e.dataTransfer.files) }, \"*\");\n" +
    "        }\n" +
    "      } catch (x) {}\n" +
    "    });\n" +
    "  } catch (e) {}\n" +
    "})();";

  function isHtmlFile(name, type) {
    return /\.html?$/i.test(String(name || "")) || type === "text/html";
  }

  function titleFromName(name) {
    var t = String(name || "").replace(/\.html?$/i, "").trim();
    return t || "Your game";
  }

  function localRefs(html) {
    var text = String(html || "").replace(/<!--[\s\S]*?(?:-->|$)/g, "");
    var out = [];
    var tagRe = /<([a-z][a-z0-9-]*)\b([^>]*)>/gi;
    var tag;
    function add(v) {
      if (!v || /["'+]|\$\{/.test(v) || v.charAt(0) === "#" || v.indexOf("//") === 0 || /^[a-z][a-z0-9+.-]*:/i.test(v)) return;
      v = v.replace(/[?#][\s\S]*$/, "");
      if (v && out.indexOf(v) < 0) out.push(v);
    }
    function attr(attrs, name) {
      var m = new RegExp("(?:^|\\s)" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s\"'>]+))", "i").exec(attrs);
      return m ? (m[1] !== undefined ? m[1] : m[2] !== undefined ? m[2] : m[3]).trim() : null;
    }
    while ((tag = tagRe.exec(text))) {
      var src = attr(tag[2], "src");
      if (src !== null) add(src);
      if (tag[1].toLowerCase() === "link") {
        var rel = attr(tag[2], "rel");
        var href = attr(tag[2], "href");
        if (href !== null && rel !== null && /^(stylesheet|preload|modulepreload)$/i.test(rel)) add(href);
      }
    }
    return out;
  }

  function withStorageShim(html) {
    html = String(html);
    var script = "<script>" + SHIM + "</script>";
    var doctype = /^(?:[\s\uFEFF]|<!--[\s\S]*?-->|<\?[\s\S]*?\?>)*<!DOCTYPE[^>]*>/i.exec(html);
    var head = /<head\b[^>]*>/i.exec(html);
    var firstScript = /<script\b/i.exec(html);
    var at = 0;
    if (head && (!firstScript || head.index < firstScript.index)) at = head.index + head[0].length;
    else if (doctype) at = doctype[0].length;
    return html.slice(0, at) + script + html.slice(at);
  }

  // UTF-8 when the bytes are valid UTF-8, else the page's declared charset, else windows-1252.
  function decodeHtml(bytes) {
    var text;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch (e) {
      var head = "";
      for (var i = 0, n = Math.min(bytes.length, 1024); i < n; i++) head += String.fromCharCode(bytes[i]);
      var m = /<meta[^>]*?charset\s*=\s*["']?\s*([a-z0-9_:.-]+)/i.exec(head);
      var dec = null;
      if (m) { try { dec = new TextDecoder(m[1]); } catch (e2) { dec = null; } }
      text = (dec || new TextDecoder("windows-1252")).decode(bytes);
    }
    return text.charAt(0) === "\uFEFF" ? text.slice(1) : text;
  }

  var api = {
    SHIM: SHIM,
    isHtmlFile: isHtmlFile,
    titleFromName: titleFromName,
    localRefs: localRefs,
    withStorageShim: withStorageShim,
    decodeHtml: decodeHtml
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else window.FPOwnFile = api;
})();
