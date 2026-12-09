# Play Your Own HTML File Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A "Play your own" page on the Free Period site where a visitor drops one HTML game file and plays it from the site's address, sealed off, with nothing kept after the page closes.

**Architecture:** A pure UMD module `js/ownfile.js` (`FPOwnFile`) handles the testable logic: file-type check, title, missing-file scan, and the storage stand-in insertion. A page `own.html` with controller `js/own.js` reads the file into memory, turns it into a Blob URL, and runs it in a sandboxed iframe inside the same stage/bar layout as `play.html`.

**Tech Stack:** Static HTML/CSS/classic JS, no build. Tests are `node --test tests/*.test.js` (Node built-in runner). Browser check in Chrome.

**Spec:** `docs/superpowers/specs/2026-12-08-play-your-own-design.md` (parent design: `docs/superpowers/specs/2026-12-05-game-portal-design.md`)

## Global Constraints

- No build step, no `package.json`, no dependencies. Files are served exactly as committed.
- Zero requests to other domains: no web fonts, CDNs, external images or scripts. The only `http(s)://` allowed in site files is the SVG namespace `http://www.w3.org/2000/svg`.
- Every link and asset path is relative (no leading `/`, no `//`), so the site works at `https://<user>.github.io/<repo>/`.
- Classic `<script>` tags only; no ES module imports.
- Primary target: Chrome on a 1366x768 Chromebook; also Firefox, Edge, Safari.
- The dropped file runs in an iframe with exactly `sandbox="allow-scripts allow-pointer-lock allow-forms allow-modals"` and `allow="fullscreen; autoplay; gamepad"`. No `allow-same-origin`, no `allow-top-navigation*`, no `allow-popups`.
- Nothing about the dropped file is written to `localStorage`, `sessionStorage`, IndexedDB or cookies, nothing is sent over the network, and it is never added to `fp:recent` or `fp:favorites`.
- The file lives only in the page's memory: Back, refresh, closing the tab or opening another file erases it, and the old Blob URL is revoked.
- No feature that disguises or hides the site.

## Review Focus

1. **Doctype / quirks mode.** A file starting `<!DOCTYPE html>` must still start with its doctype after the stand-in is inserted. A script placed before the doctype silently switches the game to quirks mode and breaks layouts. Test: Task 1 `withStorageShim` cases.
2. **Dropping a file outside the drop box.** A drop anywhere on the page, including on the top bar while a game is playing, must be caught. If it isn't, Chrome navigates the whole tab to the `file://` URL, which is the very thing the school blocks. Test: Task 2 browser check, step "drop outside the box".
3. **Games that touch storage at start.** A game whose first line reads `localStorage`, `sessionStorage` or `document.cookie` must not crash in the sandbox. Test: Task 1 shim-in-vm tests + Task 2 browser check with the storage fixture.
4. **Wrong or odd files.** A `.txt` or image file, an empty `.html`, a file named `GAME.HTM`, a file with no extension but type `text/html`, or several files dropped at once. Each gets a clear message or plays the first file, and never leaves a broken frame. Test: Task 1 `isHtmlFile` cases + Task 2 browser check.
5. **Keys leaking to the page.** Space and arrow keys must not scroll `own.html`, and focus returns to the game after any bar button, as on `play.html`. Test: Task 2 browser check, step "focus".

---

### Task 1: `FPOwnFile` logic module

**Files:**
- Create: `js/ownfile.js`
- Test: `tests/ownfile.test.js`

**Interfaces:**
- Produces (UMD: `module.exports` in Node, `window.FPOwnFile` in the browser, same footer as `js/catalog.js`):
  - `isHtmlFile(name: string, type: string) -> boolean`: true if `name` ends in `.html` or `.htm` (case-insensitive), or `type === "text/html"`.
  - `titleFromName(name: string) -> string`: the file name without a trailing `.html` / `.htm` (case-insensitive), trimmed; `"Your game"` if that leaves nothing.
  - `localRefs(html: string) -> string[]`: unique paths, in first-seen order, from `src="…"` on any tag and `href="…"` on `<link>` tags only, quoted with `"` or `'`. Ignore values that are empty, start with `#`, start with `//`, or start with a scheme (`/^[a-z][a-z0-9+.-]*:/i`, which covers `http:`, `https:`, `data:`, `blob:`, `javascript:`, `mailto:`). Strip `?…` and `#…` from what's returned. Ignore anything inside `<!-- … -->` comments. A path beginning with `/` counts as local.
  - `withStorageShim(html: string) -> string`: returns `html` with `<script>` + `SHIM` + `</script>` inserted: right after the first `<head …>` start tag (regex `/<head\b[^>]*>/i`, which must not match `<header>`); else right after a leading `<!DOCTYPE …>` (optional leading whitespace and BOM); else at the very start.
  - `SHIM: string`: the stand-in script body (no `<script>` tags, must not contain `</script`). When run in a window it, for each of `localStorage` and `sessionStorage`: if reading `window[name]` or calling its `getItem` throws, it replaces `window[name]` via `Object.defineProperty(window, name, { value: store, configurable: true })` with an in-memory store having `getItem`, `setItem` (stores `String(value)`), `removeItem`, `clear`, `key(i)` and a `length` getter. It does the same for `document.cookie` if reading it throws: a getter returns `"a=1; b=2"` from stored pairs, and a setter parses `name=value` up to the first `;` and ignores attributes. It leaves anything that already works untouched, and never throws itself (wrap each part in try/catch).

- [ ] **Step 1: Write the failing tests** in `tests/ownfile.test.js` (load with `require("../js/ownfile.js")`):
  - `isHtmlFile`: `("game.html","")`, `("GAME.HTM","")`, `("x","text/html")` → true; `("notes.txt","text/plain")`, `("pic.png","image/png")`, `("html","")`, `("game.html.txt","")` → false.
  - `titleFromName`: `"Space Dodge.html"` → `"Space Dodge"`, `"RUN.HTM"` → `"RUN"`, `".html"` → `"Your game"`, `"  my game .html"` → `"my game"`.
  - `localRefs`: given `<script src="game.js"></script><link rel="stylesheet" href="css/style.css?v=2"><img src='img/a.png#x'><img src="img/a.png"><script src="https://cdn.example.com/x.js"></script><img src="data:image/png;base64,AA"><a href="other.html">x</a><!-- <script src="old.js"></script> --><audio src="/snd/boom.mp3"></audio>`, it returns `["game.js","css/style.css","img/a.png","/snd/boom.mp3"]`. `localRefs("<p>hi</p>")` → `[]`.
  - `withStorageShim`:
    - `"<!DOCTYPE html><html><head><title>t</title></head>"`: the result starts with `"<!DOCTYPE html><html><head><script>"`, and the shim script ends before `<title>`.
    - `"<!doctype html>\n<p>no head</p>"`: the result starts with `"<!doctype html>"` and the shim follows it.
    - `"<header>x</header><p>"` (no doctype, no head): the result starts with `"<script>"`.
    - `"<HEAD lang=en>"`: the shim goes right after `<HEAD lang=en>`.
    - `SHIM` contains no `</script`.
  - Shim in a vm (`node:vm`). Build a context object whose `localStorage`, `sessionStorage` and `document.cookie` getters throw, set `window` to point at it, run `SHIM`:
    - `localStorage.setItem("hi", 5)` then `localStorage.getItem("hi") === "5"`, `localStorage.length === 1`, `localStorage.key(0) === "hi"`, `getItem("nope") === null`, and after `clear()`, `length === 0`.
    - `sessionStorage` works the same and is a separate store from `localStorage`.
    - `document.cookie = "a=1; path=/"; document.cookie = "b=2"` → `document.cookie === "a=1; b=2"`.
    - In a context where `localStorage` works (a fake store), running `SHIM` leaves that same object in place.

- [ ] **Step 2: Run to verify they fail**

Run: `node --test tests/ownfile.test.js`
Expected: FAIL (cannot find module `../js/ownfile.js`).

- [ ] **Step 3: Implement `js/ownfile.js`** with the interface above, in the same `(function () { "use strict"; … })()` + UMD footer style as `js/catalog.js`. Do not write a literal `https://` or `src="/` anywhere in the file (the static test scans `js/`).

- [ ] **Step 4: Run the whole suite**

Run: `node --test tests/*.test.js`
Expected: all pass (106 existing + the new ones).

- [ ] **Step 5: Commit**

```bash
git add js/ownfile.js tests/ownfile.test.js
git commit -m "feat: FPOwnFile helpers for playing your own HTML file"
```

---

### Task 2: The "Play your own" page, home button, README

**Files:**
- Create: `own.html`, `js/own.js`
- Modify: `index.html` (top bar), `css/site.css` (drop-area styles), `tests/static.test.js` (`SCAN` list), `README.md` (new section)

**Interfaces:**
- Consumes: `FPOwnFile.isHtmlFile`, `titleFromName`, `localRefs`, `withStorageShim` (Task 1). `js/config.js` for `FP_CONFIG.name` in `document.title`.
- Produces: page `own.html`, linked from the home page.

- [ ] **Step 1: Make the static checks cover the new page.** In `tests/static.test.js`, add `"own.html"` to `SCAN`. Add a test, `"own.html loads only scripts that exist"`, that reads every `<script src="…">` in `own.html` and asserts each file exists, and asserts the scripts include `js/ownfile.js` and `js/own.js`. Run `node --test tests/static.test.js`. Expected: FAIL (`own.html` missing).

- [ ] **Step 2: Build `own.html`.** Base it on `play.html` (`body.player-page`, `#stage.stage`, `header#bar.topbar.player-bar`):
  - Back link `index.html`, with `aria-label="Back to all games"`.
  - `h1#game-title.player-title`: "Play your own" until a file is open.
  - Buttons, hidden until a game is open: `#another` (`btn btn-small`, text "Open another file"), `#restart` (icon ↻, `aria-label="Restart game"`), `#fullscreen` (icon ⛶, `aria-label="Fullscreen"`). No favorite star and no Controls button.
  - `p#own-note.controls-text.muted` (hidden), for the missing-files note.
  - `section#drop.drop-zone` containing:
    - the heading "Drop an HTML game file here",
    - `button#choose.btn` "Choose file",
    - `input#file-input` (`type="file"`, `accept=".html,.htm,text/html"`, hidden),
    - the explainer "Works with games that are one single .html file. Nothing is kept: leaving or refreshing this page erases it.",
    - `p#drop-status.status` with `role="status"`.
  - `div#frame-wrap.frame-wrap` (hidden).
  - Scripts: `js/config.js`, `js/ownfile.js`, `js/own.js`.

  Add `.drop-zone` styles to `css/site.css`: a dashed `var(--line)` border and `var(--radius)`, centered, with `max-width` around 560px. A `.dragging` class on `<body>` highlights the border in `var(--accent)`. Make sure `[hidden]` still hides the zone.

- [ ] **Step 3: Write `js/own.js`** (IIFE, `"use strict"`):
  - **Reading.**
    - `#choose` clicks `#file-input`. A `change` event plays `files[0]`, then resets the input's value so the same file can be chosen again.
    - On `document`, handle `dragover` (`preventDefault`, add `body.dragging`), `dragleave`/`dragend` (remove it), and `drop` (`preventDefault`, remove it, play `dataTransfer.files[0]` if there is one). These run in both states, so a drop on the bar while playing replaces the game.
  - **`playFile(file)`:**
    - If `!FPOwnFile.isHtmlFile(file.name, file.type)`, show the drop area with "That isn't an HTML file. Pick a file ending in .html." and stop.
    - Read with `FileReader.readAsText(file)` (UTF-8). If reading fails, show "Couldn't read that file." If the text is empty or only whitespace, show "That file is empty."
    - Otherwise:
      - revoke any previous URL,
      - `url = URL.createObjectURL(new Blob([FPOwnFile.withStorageShim(text)], { type: "text/html;charset=utf-8" }))`,
      - set the title from `titleFromName` (also `document.title = title + " · " + siteName`),
      - hide `#drop`, show `#frame-wrap` and the three buttons, and mount a fresh iframe.
      - If `localRefs(text)` is non-empty, show `#own-note`: "This game seems to need other files (" + first 3 names joined with ", " + (" and N more" when there are more) + "). Only single-file games work, so parts may be missing." Otherwise hide it.
  - **`mountFrame()`:**
    - Remove the old iframe and create a new one with the exact `sandbox` and `allow` values from Global Constraints, `title` set to the game title, and `src = url`.
    - Restart calls `mountFrame()` again (a cross-origin frame can't be reloaded). The game's stand-in storage starts empty again. This is accepted: Restart is a fresh start.
  - **`#another`:** revoke the URL, remove the iframe, hide the buttons and note, reset the title, and show `#drop` with an empty status.
  - **`pagehide`:** revoke the URL.
  - **Focus, fullscreen and keys:** mirror `js/player.js`:
    - focus the iframe on load and after any `#bar` button click,
    - fullscreen on `#stage` with the `is-fullscreen` class and webkit fallbacks,
    - the document `keydown` handler that prevents Space, arrows, PageUp and PageDown scrolling, while letting modifier keys and focused buttons, links and form controls through.

    (Ruling: copy rather than refactor `player.js`, so the shipped player page stays untouched.)

- [ ] **Step 4: Home button.** In `index.html`'s `.topbar`, add `<a class="btn" href="own.html">Play your own</a>` right before `#save-toggle`. Check that the bar still wraps cleanly at 375px wide (it already has `flex-wrap` under 640px).

- [ ] **Step 5: README.** Add `## Play your own HTML file` after `## Save codes`. Cover:
  - what it's for, in one sentence (some school laptops block scripts in HTML files opened from disk, and opening them through the site runs them from its web address),
  - how to use it (the **Play your own** button, then drop or choose the file),
  - that it handles single-file games only,
  - that nothing is kept or uploaded, and the game can't see your Free Period saves,
  - that a game's own high scores last only until you leave, refresh or press Restart.

- [ ] **Step 6: Run the whole suite**

Run: `node --test tests/*.test.js`
Expected: all pass.

- [ ] **Step 7: Browser check (Chrome, served over http).** Run `python -m http.server 8080` from the repo root and open `http://localhost:8080/own.html`. Put test files in a scratch folder outside the repo (do not commit them):
  1. `storage.html`: `<!DOCTYPE html>` + a script that, on its first line, reads `localStorage.getItem("best")`, `sessionStorage`, and `document.cookie`, writes a counter, and draws `document.compatMode` plus the counter on the page.
  2. `needs-files.html`: `<script src="game.js">` + `<img src="img/a.png">`.
  3. `notes.txt`.
  4. An empty `empty.html`.

  Check each of these:
  - **storage.html** shows `CSS1Compat` and a working counter, with no console errors.
  - **needs-files.html** plays and shows the note naming `game.js, img/a.png`.
  - **notes.txt** gives the "isn't an HTML file" message. **empty.html** gives "That file is empty."
  - **Drop outside the box:** drop on the page margin and on the top bar while a game plays. The new file plays, and the tab never navigates to `file://`. (Use a synthetic `DataTransfer` drop via the browser's JS console if real dragging isn't available.)
  - **Focus:** after clicking Restart, Space and arrows reach the game, and the page doesn't scroll.
  - **Saves are untouched:** set `localStorage["fp:test"]="1"` on the page first. After playing files, it is unchanged, no new `fp:` keys exist, `fp:recent` doesn't contain the file, and Back leads to the home page.
  - **Home page:** the **Play your own** button opens `own.html`.
  - **Re-choose:** **Open another file**, then choosing the same file again plays it.

  Clean up: remove `fp:test`.

- [ ] **Step 8: Commit**

```bash
git add own.html js/own.js index.html css/site.css tests/static.test.js README.md
git commit -m "feat: Play your own page for single-file HTML games"
```
