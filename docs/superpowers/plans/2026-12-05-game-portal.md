# Free Period Game Portal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A static, zero-build games portal ("Free Period") with six original HTML5 games, save codes, and ready-to-go GitHub Pages and Codespaces setup.

**Architecture:** The repo root is the site root. Portal (`index.html`) and player (`play.html`) share small classic-script modules in `js/`; logic modules use a tiny UMD footer so Node's built-in test runner can test them without any install. Every game is a fully self-contained folder under `games/<id>/` with its own canvas engine.

**Tech Stack:** HTML, CSS, vanilla JavaScript (classic scripts, Canvas 2D, Web Audio). Tests: `node --test` (Node 18+, no packages). Local server: `python -m http.server`.

**Spec:** `docs/superpowers/specs/2026-12-05-game-portal-design.md`

## Global Constraints

- No build step, no `package.json`, no dependencies. Files are served exactly as committed.
- Zero requests to other domains: no web fonts, CDNs, external images or scripts. The only `http(s)://` allowed in site files is the SVG namespace `http://www.w3.org/2000/svg`.
- Every link and asset path is relative (no leading `/`, no `//`), so the site works at `https://<user>.github.io/<repo>/`.
- Classic `<script>` tags only; no ES module imports.
- All saved data lives in `localStorage` under keys starting with `fp:`. Portal: `fp:favorites`, `fp:recent`. Games: `fp:<id>:best`, `fp:<id>:muted`, other `fp:<id>:<name>`.
- Every `localStorage` access is wrapped in try/catch; storage failure never breaks the page or a game.
- Categories, exactly: `Action`, `Arcade`, `Puzzle`, `Platformer`, `2 Player`.
- "New" badge: `added` within 14 days of now.
- Recently played keeps the last 6 ids.
- Save code format: `"FP1:" + base64(UTF-8 JSON of {key: value})`.
- Games: canvas fills its window keeping aspect ratio; devicePixelRatio capped at 2; title screen; pause on P, Escape, and window blur; game-over/win screen; restart; mute on M remembered in `fp:<id>:muted`; sound via Web Audio only (no audio files). Games share no code with each other or the portal.
- Original content only: no names, characters, art, levels or look from existing games.
- Primary target: Chrome on a 1366x768 Chromebook; also Firefox, Edge, Safari.

## Review Focus

1. **Keys leaking out of the game iframe.** Space/arrow keys must never scroll the player page; clicking the game area must give it focus back after using the top bar. Test: Task 3 step "focus check".
2. **Served from a sub-path.** A fork on GitHub Pages lives at `/<repo>/`; everything must load there. Test: Task 1 static test (no absolute paths) + Task 10 sub-path run.
3. **Bad save codes.** Truncated, garbled, wrong-prefix codes, codes with non-`fp:` keys, or non-string values must be rejected or filtered with nothing written; emoji/accents must round-trip. Test: Task 1 savecode tests.
4. **Broken or blocked storage.** `localStorage` throwing (blocked storage, private mode) or `fp:favorites` holding garbage must not break the portal or a game. Test: Task 1 store tests + Task 2 portal check.
5. **Resize / fullscreen mid-game.** Toggling fullscreen or resizing while playing rescales the canvas crisply, and losing focus pauses rather than letting the player die. Test: each game task's browser check.

---

### Task 1: Repo scaffold, storage and save codes, static checks

**Files:**
- Create: `.gitignore`, `.nojekyll` (empty), `js/config.js`, `js/store.js`, `js/savecode.js`, `js/games.js`
- Test: `tests/store.test.js`, `tests/savecode.test.js`, `tests/static.test.js`, `tests/helpers.js`

**Interfaces:**
- Produces:
  - `window.FP_CONFIG = { name: "Free Period", tagline: string }` (`js/config.js`)
  - `FPStore` (`js/store.js`): `get(name: string, fallback: any): any` reads `localStorage["fp:"+name]` as JSON, returns `fallback` on missing, bad JSON or throw; `set(name: string, value: any): boolean`; `FPStore.withStorage(storage)` returns an instance bound to a given Storage-like object (for tests).
  - `FPSaveCode` (`js/savecode.js`): `collect(storage): Object<string,string>` (all keys starting `fp:`, raw string values); `encode(entries): string`; `decode(code: string): Object<string,string>` throws `Error` with a human-readable message; `apply(storage, entries): number` writes only `fp:` keys with string values, returns count written.
  - `window.GAMES = []` (`js/games.js`) with a comment block documenting the entry format from the spec table.
  - UMD footer used by every logic module: `if (typeof module === "object" && module.exports) module.exports = api; else window.<Name> = api;`
  - `tests/helpers.js`: `fakeStorage(initial?: object)` returning a Storage-like object (`length`, `key(i)`, `getItem`, `setItem`, `removeItem`); `throwingStorage()` whose methods all throw.

- [ ] **Step 1:** `git init -b main` in the repo root; add `.gitignore` (`.DS_Store`, `Thumbs.db`, `*.log`).
- [ ] **Step 2: Write failing tests**
  - `store.test.js`: `get` returns stored object; returns fallback for missing key, for `"{not json"`, and when storage throws; `set` returns `false` on a throwing storage and `true` otherwise; keys are written with the `fp:` prefix.
  - `savecode.test.js`: round-trip `{ "fp:favorites": "[\"swarm\"]", "fp:ledge:best": "61.2" }`; round-trip a value containing `"héllo 🎮"`; `encode` output starts with `"FP1:"`; `decode` throws on `""`, `"FP2:abc"`, `"FP1:%%%"`, truncated valid code (last 5 chars removed), and on JSON that is an array; `apply` ignores key `"theme"` and non-string values and returns the count of written keys; `collect` skips non-`fp:` keys.
  - `static.test.js`: walks `index.html`, `play.html`, `css/`, `js/`, `games/` (if present). Asserts: no `https?://` except `http://www.w3.org/2000/svg`; no `src="/`, `href="/`, `url(/`, `src="//`, `href="//`; and catalog validity: load `js/games.js` in `vm` with a `window` object, then for every entry: `id` matches `/^[a-z0-9-]+$/` and is unique; `category` is one of the five; `title`, `description`, `controls` are non-empty strings; `added` parses as a date; the file at `src` (default `games/<id>/index.html`) and `thumb` (default `games/<id>/thumb.svg`) exists.
- [ ] **Step 3:** Run `node --test tests/*.test.js` → store and savecode tests FAIL (modules missing).
- [ ] **Step 4:** Implement `js/config.js`, `js/store.js`, `js/savecode.js`, `js/games.js`, `.nojekyll`. UTF-8 base64: `TextEncoder` → bytes → `btoa` of binary string; reverse with `atob` + `TextDecoder("utf-8", { fatal: true })`.
- [ ] **Step 5:** Run `node --test tests/*.test.js` → all PASS.
- [ ] **Step 6:** Commit: `feat: scaffold repo with storage, save codes and static checks`.

### Task 2: Catalog logic and portal page

**Files:**
- Create: `js/catalog.js`, `js/portal.js`, `index.html`, `css/site.css`
- Test: `tests/catalog.test.js`

**Interfaces:**
- Consumes: `FP_CONFIG`, `FPStore`, `FPSaveCode`, `GAMES` (Task 1).
- Produces: `FPCatalog` (`js/catalog.js`):
  - `CATEGORIES: string[]` (the five, in spec order)
  - `normalize(game): game` filling `src = "games/"+id+"/index.html"`, `thumb = "games/"+id+"/thumb.svg"` when absent
  - `filter(games, { query?: string, category?: string }): game[]` — case-insensitive match of query against title, description, category; category `"All"`/undefined means no filter
  - `isNew(game, nowMs: number): boolean` — `added` within 14 days (14 × 86 400 000 ms)
  - `find(games, id): game | null`
  - `pushRecent(list: string[], id: string, max = 6): string[]` — moves id to front, dedupes, trims
  - `toggleFavorite(list: string[], id: string): string[]`
  - `css/site.css` classes the player page reuses: `.topbar`, `.btn`, `.icon-btn`, `.panel`.

- [ ] **Step 1: Write failing tests** in `catalog.test.js`: `normalize` defaults; `filter` by query `"PIPE"` finds a game whose description contains "pipe"; filter by category `"2 Player"`; `"All"` returns everything; `isNew` true at 13 days, false at 15 days; `pushRecent` dedupes and caps at 6 with newest first; `toggleFavorite` adds then removes; `find` returns null for unknown id.
- [ ] **Step 2:** Run `node --test tests/catalog.test.js` → FAIL.
- [ ] **Step 3:** Implement `js/catalog.js`.
- [ ] **Step 4:** Run `node --test tests/*.test.js` → PASS.
- [ ] **Step 5:** Build `index.html` + `css/site.css` + `js/portal.js` per spec "Portal": header (name from `FP_CONFIG`, search, Save code button), category chips, Recently played and Favorites rows (hidden when empty), card grid (links to `play.html?g=<id>`, thumbnail, title, description, "New" badge), empty state ("No games yet — see the README to add one") when `GAMES` is empty, `/` focuses search. Save-code panel: Copy (shows code in a readonly textarea and copies via `navigator.clipboard`, falling back to selecting the text) and Load (textarea + confirm "This replaces matching saved progress on this copy", shows `decode` error message on failure, reloads lists on success). Dark theme, one accent color, system font stack.
- [ ] **Step 6: Browser check.** `python -m http.server 8080`, open `http://localhost:8080/`. With a temporary entry in `GAMES` pointing at an existing file, confirm search, chips, New badge, favorites and recent rows render (set `fp:favorites`/`fp:recent` by hand in devtools). Set `localStorage["fp:favorites"] = "garbage"` → portal still renders, Favorites row hidden. Save code: copy, `localStorage.clear()`, load → values restored; load `"nope"` → error shown, storage unchanged. Console: zero errors. Remove the temporary entry.
- [ ] **Step 7:** Commit: `feat: portal page with search, categories, favorites and save codes`.

### Task 3: Player page

**Files:**
- Create: `play.html`, `js/player.js`

**Interfaces:**
- Consumes: `FP_CONFIG`, `FPStore`, `GAMES`, `FPCatalog.find/normalize/pushRecent/toggleFavorite`, `.topbar`/`.btn`/`.icon-btn` styles.

- [ ] **Step 1:** Build `play.html` + `js/player.js` per spec "Player": reads `?g=`; unknown id → "Game not found" with link to `index.html`; otherwise sets `document.title` to `<game title> · <site name>`, records recent, renders top bar (Back, title, favorite star reflecting `fp:favorites`, Restart = reload iframe, Fullscreen = `requestFullscreen` on the game container with webkit fallback), collapsible controls text, and an `<iframe src=game.src allow="fullscreen; autoplay; gamepad">` filling the remaining height.
- [ ] **Step 2:** Focus handling: focus the iframe on its `load`; after any top-bar button click, return focus to the iframe; the player page calls `preventDefault` on Space/arrow/PageUp/PageDown keydown so the page itself never scrolls.
- [ ] **Step 3: Focus check (browser).** Temporarily point a `GAMES` entry at a scratch `games/_probe/index.html` that logs keydown events on screen. Open `play.html?g=<id>`: pressing Space/arrows shows them in the probe and the page doesn't scroll; click Fullscreen, then press Space → probe still receives it. Open `play.html?g=nope` → not-found message. Remove the probe and temporary entry.
- [ ] **Step 4:** `node --test tests/*.test.js` → PASS. Commit: `feat: player page with fullscreen, restart, favorites and focus handling`.

### Tasks 4–9: Games

Shared requirements for every game task (from Global Constraints and the spec "Starter games" section): self-contained folder; `index.html` (full-window canvas, no margins, `<title>`), `game.js`, `thumb.svg` (original art, 16:10, ≤ 6 KB); title screen showing name, controls and best; P/Escape/blur pause with the advertised key "P"; game-over/win screen with score and best, any of Space/Enter/click restarts; `fp:<id>:best` and `fp:<id>:muted`; sound effects synthesized with Web Audio (oscillator + gain envelopes), audio context resumed on first input; fixed-timestep update (1/60 s) with rendering on `requestAnimationFrame`; canvas resized on `resize` and `fullscreenchange`, logical resolution fixed per game, scaled to fit with letterboxing. Add the game's entry to `js/games.js` with `added: "2026-12-05"`.

Each game task's browser check: serve locally; open `games/<id>/index.html` directly and via `play.html?g=<id>`; play to game over/win and restart; confirm best is saved across reload; toggle fullscreen and resize mid-game; switch tabs mid-game → paused on return; console has zero errors. Then `node --test tests/*.test.js` → PASS (catalog entry valid, files exist, no external URLs). Commit: `feat: add <title>`.

### Task 4: Flipside (`games/flipside/`)

Arcade. Logical 960×540. Player square runs at fixed x; floor and ceiling lanes; Space/click/tap flips gravity (only when touching a surface). Obstacles: spikes on floor/ceiling, gaps, and floating blocks, generated in chunks with guaranteed-passable spacing (minimum gap scales with speed). Speed ramps from 300 to 700 px/s over ~90 s. Score = distance in meters (px/50). Best = longest distance.

- [ ] Build, browser check, commit (per shared steps).

### Task 5: Shatter (`games/shatter/`)

Arcade. Logical 800×600. Paddle controlled by mouse x or ←/→; ball launches on Space/click. Bricks: normal (1 hit), tough (2 hits), steel (unbreakable, never required to clear). 10 hand-made layouts as text grids in `levels.js`, then generated layouts. Power-ups drop from 12% of broken bricks: wide paddle, multi-ball (+2), slow ball, laser (Space/click fires, 8 s). 3 lives. Best = highest score.

- [ ] Add `tests/shatter-levels.test.js`: `games/shatter/levels.js` (UMD) exports 10 layouts, each with the same width, at least one breakable brick, and only known characters.
- [ ] Build, browser check, commit.

### Task 6: Swarm (`games/swarm/`)

Action. Logical 1280×720 arena. WASD move, mouse aim, hold left button to fire; F toggles auto-fire (fires continuously toward the cursor). Enemy types: chaser, dasher (telegraphs then charges), splitter (splits into 2 small on death), shooter (keeps distance, fires slow bullets). Wave n spawns from arena edges with a 1.5 s warning marker. Between waves, pick 1 of 3 random upgrades (by click or 1/2/3): fire rate, damage, move speed, max HP +1 & heal, piercing, extra projectile. Player has 5 HP with brief invulnerability after hits. Best = most waves survived.

- [ ] Build, browser check (include: auto-fire with touchpad-style input, upgrade pick with keys and mouse), commit.

### Task 7: Flowline (`games/flowline/`)

Puzzle. Grid of pipe tiles (end, straight, corner, tee); click a tile to rotate 90° clockwise (right-click counter-clockwise); source tile emits water; filled tiles are tinted; solved when every outlet (end tile marked as outlet) is connected to the source. Generator: random spanning tree over the grid from the source (randomized DFS/Prim), tile types derived from each cell's connections, outlets = leaf cells, then each tile rotated randomly — guaranteeing solvability. Size schedule: puzzle 1–3: 4×4, 4–6: 5×5, 7–9: 6×6, 10–12: 7×7, 13–15: 8×8, 16+: 9×9. Move counter per puzzle. Saved: `fp:flowline:level` (current puzzle number) and `fp:flowline:best` (highest reached). Pause/game-over rules: no game over; "next puzzle" screen on solve.

- [ ] Add `tests/flowline.test.js` on `games/flowline/puzzle.js` (UMD, exports `generate(size, seed): Puzzle`, `rotate(puzzle, x, y, dir)`, `isSolved(puzzle): boolean`, `solvedCopy(puzzle)`): for sizes 4–9 and 20 seeds each, `solvedCopy` reports solved, every cell is connected, outlets equal leaf count; generated puzzle (scrambled) uses the same tile type per cell as the solution; same seed → same puzzle.
- [ ] Run the test → FAIL; implement `puzzle.js` → PASS.
- [ ] Build UI, browser check (solve a 4×4 by hand), commit.

### Task 8: Sumo Rings (`games/sumo/`)

2 Player. Logical 960×540. Circular platform that shrinks from radius 240 to 90 over 45 s per round. Two rings with momentum physics (acceleration, friction, elastic-ish collision with mass); a dash on Q (P1) / `/` (P2) with 1.5 s cooldown giving a short impulse. P1 = WASD, P2 = arrow keys. Leave the platform → lose the round; first to 3 rounds wins. Title screen chooses 1 Player (vs CPU: steers toward opponent's outward side, dashes when aligned, retreats from edge) or 2 Players. Best = longest 1-player win streak vs CPU (`fp:sumo:best`).

- [ ] Build, browser check (both modes; both players' keys held at once work), commit.

### Task 9: Ledge (`games/ledge/`)

Platformer. Tile size 32, levels 30×17 tiles (960×544 logical). Arrows/WASD move, Space/W/↑ jump; variable jump height; coyote time 0.1 s; jump buffer 0.1 s; wall-slide and wall-jump; spikes kill → instant respawn at level start; moving platforms carry the player; exit door ends the level. 12 levels in `levels.js` as text maps (legend in file: `#` wall, `^` spike, `S` start, `E` exit, `-` moving-platform path markers or equivalent). Total-time speedrun timer shown; deaths counter. Best = fastest full run (lower is better).

- [ ] Add `tests/ledge-levels.test.js` on `games/ledge/levels.js` (UMD): 12 levels, each exactly 17 rows of 30 chars, exactly one `S` and one `E`, only legend characters.
- [ ] Run → FAIL; write levels → PASS.
- [ ] Build, browser check (complete at least levels 1–3; wall-jump works), commit.

### Task 10: Hosting, README and end-to-end check

**Files:**
- Create: `.devcontainer/devcontainer.json`, `.devcontainer/share.sh`, `README.md`

- [ ] **Step 1:** `devcontainer.json`: image `mcr.microsoft.com/devcontainers/python:3`; `forwardPorts: [8080]`; `portsAttributes["8080"] = { label: "Free Period", onAutoForward: "openBrowser" }`; `postStartCommand` starts `python3 -m http.server 8080` detached (`nohup` + `setsid`, output to `/tmp/fp-server.log`) so it survives the command ending; no visibility change.
- [ ] **Step 2:** `share.sh`: runs `gh codespace ports visibility 8080:public -c "$CODESPACE_NAME"`; on success prints `https://${CODESPACE_NAME}-8080.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}/`; on failure prints the manual steps (Ports tab → right-click port 8080 → Port Visibility → Public). Prints the terms warning before acting. Commit with executable bit (`git update-index --chmod=+x`).
- [ ] **Step 3:** `README.md` per spec "README": fork; publish on GitHub Pages (Settings → Pages → Deploy from a branch → `main` / `/ (root)`) and share that link; open in Codespaces to edit/preview; "If GitHub Pages is blocked" with `bash .devcontainer/share.sh`, the terms warning and the sleep/hours caveat; save codes; adding a game (folder + `games.js` entry, format table); renaming (`js/config.js` + `<title>`s).
- [ ] **Step 4: End-to-end, sub-path.** From the repo's parent directory run `python -m http.server 8090` and open `http://localhost:8090/<repo-folder>/`. Portal loads with all 6 games; open each from the portal; favorites and recent work; save code round-trip; network log shows only `localhost` requests; console zero errors.
- [ ] **Step 5:** `node --test tests/*.test.js` → PASS. Commit: `docs: README and Codespaces setup`.
