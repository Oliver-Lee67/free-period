# Play your own HTML file: design

Date: 2026-12-08. Size: a small change to the Free Period site (see `2026-12-05-game-portal-design.md`).

## Intent

Some school laptops block scripts in HTML files opened straight from disk, so a downloaded HTML game shows a dead page. Opening the same file through Free Period runs it from the site's web address, where scripts are allowed. The visitor drops an HTML file onto a page and plays it right there. Nothing is kept: the file lives only while that page is open.

## Goals

- A **Play your own** button in the home page's top bar, next to **Save code**. It opens `own.html`.
- `own.html` starts as a drop area. You can drag an HTML file anywhere onto the page, or click **Choose file** if dragging isn't practical (tablet mode, keyboard).
- Once a file is chosen, the page switches to the same player layout as `play.html`. The title is the file name without `.html`. The buttons are Back (to the home page), **Open another file** (back to the drop area), Restart and Fullscreen. There's no favorite star, because nothing is saved.
- The game runs in a sealed-off frame, from a copy held in the page's memory. Restart reloads it from that copy.
- Going back, refreshing or closing the tab erases the file. Opening another file erases the previous one.
- Keyboard focus works as on `play.html`: the game gets focus on load and after any bar button, and arrows or Space never scroll the page.

```
┌──────────────────────────────────────────────┐
│ ←  Play your own                             │
├──────────────────────────────────────────────┤
│                                              │
│      ┌ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┐      │
│        Drop an HTML game file here           │
│      │          [ Choose file ]         │      │
│        Works with games that are one         │
│      │ single .html file. Nothing is     │      │
│        kept: leaving or refreshing this      │
│      │ page erases it.                  │      │
│      └ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┘      │
└──────────────────────────────────────────────┘
```

## How the file runs (my calls)

- The file's text becomes an in-memory Blob URL, loaded in an iframe with `sandbox="allow-scripts allow-pointer-lock allow-forms allow-modals"` and `allow="fullscreen; autoplay; gamepad"`. It has no same-origin access, no top navigation and no popups. The game gets its own sealed-off origin, so it can't read or change Free Period saves (`fp:` keys) or move the site to another page. A Blob URL instead of `srcdoc` because big single-file games (tens of MB) load better that way. The URL is revoked when the file is replaced or the page closes.
- **Storage stand-in.** In a sealed-off frame, `localStorage` and `sessionStorage` throw a SecurityError, which crashes many games at start. A small script is inserted before the file's own scripts and swaps both for in-memory versions, so high scores work while the page is open and vanish with it. This was checked in Chrome on the live site: the real one throws, and `Object.defineProperty(window, "localStorage", …)` replaces it. The script goes after any `<!DOCTYPE>` (inside `<head>` when there is one), so it never pushes a page into quirks mode.
- **Checks on the chosen file:**
  - Not `.html` / `.htm` and not `text/html` → "That isn't an HTML file", and the drop area stays.
  - An empty file → a message, and the drop area stays.
  - The page points at other local files (relative `src` / `href` to scripts, styles, images or sounds; not `http(s):`, `data:`, `blob:` or `#`) → it still plays, with a short note above the game: "This game seems to need other files (names…). Only single-file games work, so parts may be missing."
- Nothing is written to `localStorage`, `sessionStorage` or IndexedDB, nothing goes over the network, and the game is not added to Recently played or Favorites.

## Non-goals

- Games that come as a folder of files.
- Keeping a file after the page closes, sharing it, or adding it to the game list. The repo's **Add a game** steps in the README still cover that.

## Anti-goals

- The dropped file can touch Free Period's saves or take over the page.
- The file is uploaded or sent anywhere.
- Any feature that disguises or hides the site. This holds the line from the original design.

## Constraints

The original design's constraints still hold: static and build-free, relative paths, no external requests, classic `<script>` tags, the site's look (`css/site.css`), and pure logic tested with `node --test tests/*.test.js`. The pure parts (where the storage stand-in goes, the missing-files scan, the file-type check) live in a small UMD module so Node can test them.

## Approaches considered

1. **Keep it only while the page is open (picked).** The file sits in the page's memory, so any size works. An accidental refresh means dropping the file in again.
2. **Keep it until the tab closes** (tab storage). It would survive a refresh or a trip to the game list, but browsers cap that storage at about 5 MB. Many single-file games are bigger, and it's more to build. Not picked.

## README

A short **Play your own HTML file** section covers what it's for, that it handles single-file games only, and that nothing is kept.

## Left to the builder

Exact wording and styling of the drop area and notes, the module and file names beyond `own.html`, and the test cases for the pure functions.
