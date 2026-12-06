# Game Portal — Design

Date: 2026-12-05
Status: reviewed, awaiting owner approval

## Intent

A games website students can open at school, where the network filter blocks
the usual game sites. It hosts its own HTML5 games, and the whole thing is
trivially copyable: fork the repo, open a Codespace or turn on GitHub Pages,
and a new copy is live. If one copy's address gets blocked, someone else's
copy is a different address.

The owner is starting with no games, so the site ships with a set of original
games, and makes adding more HTML5 games a drop-in job.

## Goals

- A portal page that lists games, with search and categories, and a player
  page that runs a game full-window.
- Six original, genuinely playable starter games (listed below).
- Runs, unchanged, from:
  - GitHub Pages (deploy from branch, no workflow needed): **the main way
    to share a link**,
  - a GitHub Codespace (server starts by itself when the codespace opens):
    for editing and previewing, and **ready as a fallback way to share** if
    Pages is blocked at a school (one command makes the link public),
  - any static host (Netlify, Cloudflare Pages, Replit static, etc.).
- Players can carry their progress to another copy with a **save code**.
- Copying a working instance = forking the repo. Nothing in the repo is tied to
  one owner, repo name or URL.
- Adding a game = drop a folder in `games/` and add one entry to a list.
- Plays well on a school Chromebook (1366x768, low-end CPU, keyboard +
  touchpad).

## Non-goals

- Accounts, shared/global leaderboards, chat, or any server-side code.
- Ads, analytics, tracking.
- Bundling copies of existing commercial games. Owners may add their own.
- Running from a downloaded file (`file://`). Many schools block scripts in
  local HTML files, so the site is always served from a web address.

## Anti-goals (failure even if it "works")

- Any install or build step (`npm install`, bundlers, compilers). The repo must
  be served as-is.
- Loading anything from another domain: no web fonts, CDNs, libraries or
  images from elsewhere. Every extra domain is one more thing a filter can
  block; the site's own address must be the only thing that needs to get
  through.
- Absolute paths. GitHub Pages serves forks at `/<repo-name>/`, so every link
  and asset path must be relative or the copy breaks.
- Games that are recreations of specific existing games (names, characters,
  art, levels or look).

## Constraints

- Plain HTML, CSS and JavaScript only (modern evergreen-browser JS; classic
  `<script>` tags, no ES module imports across folders, no frameworks).
- Chrome on ChromeOS is the primary target; must also work in Firefox, Edge and
  Safari.
- Canvas 2D for games; cap the rendering resolution (devicePixelRatio ≤ 2) so
  low-end Chromebooks keep 60 fps.
- All saved data (favorites, recently played, high scores) lives in the
  browser's `localStorage`. Nothing leaves the browser.

## Approaches considered

1. **Plain static website, served from a web address — chosen.** Just files.
   Codespaces serves them with a tiny built-in server; GitHub Pages and any
   static host serve them directly. Forking is the whole copy process.
   Trade-off: no server, so scores are per-browser, not shared.
2. **Small Node.js server app — rejected.** Would allow shared leaderboards and
   accounts, but needs a process running at all times: it cannot run on GitHub
   Pages, and every copy has to keep a server alive, which works against easy
   duplication.
3. **Single offline HTML file — ruled out.** Schools that block scripts in
   local HTML files would break it, and games need JavaScript.

## The site

Working name: **Free Period** (builder's/owner's call; the name lives in one
config value and the page `<title>`s so a fork can rename it in a minute).

Visual direction (my call): dark background, one bright accent color, rounded
cards with thumbnail art, system font stack (no web fonts). Responsive down to
phone width, but laid out for a 1366x768 laptop first.

### Repository layout

```
index.html            portal (game grid)
play.html             player page (one game, full window)
css/site.css          shared styles for portal + player
js/config.js          site name, tagline (one place to rename)
js/games.js           the game catalog (see below)
js/portal.js          portal behavior
js/player.js          player-page behavior
games/<id>/index.html each game, fully self-contained in its folder
games/<id>/thumb.svg  each game's card art
.devcontainer/devcontainer.json
.devcontainer/share.sh  makes the codespace link public (fallback sharing)
.nojekyll             so GitHub Pages serves every file untouched
README.md             how to copy, run, publish, add games, rename
docs/                 this design and the build plan
```

The repo root is the site root, so GitHub Pages "deploy from branch, root"
works with no workflow file.

### Game catalog (`js/games.js`)

A plain script that sets `window.GAMES` to an array. One entry per game:

| field         | meaning                                                     |
|---------------|-------------------------------------------------------------|
| `id`          | folder name, URL-safe, unique                               |
| `title`       | display name                                                |
| `description` | one line for the card                                       |
| `category`    | one of: Action, Arcade, Puzzle, Platformer, 2 Player        |
| `controls`    | short text shown on the player page, e.g. "Space / click: flip" |
| `thumb`       | optional; defaults to `games/<id>/thumb.svg`                |
| `src`         | optional; defaults to `games/<id>/index.html`               |
| `added`       | date string; cards newer than 14 days get a "New" badge     |

It's a `.js` file rather than JSON so it needs no fetch and is easy to
hand-edit with a comment showing the format. Adding a game: copy any HTML5
game folder into `games/`, add one entry.

### Portal (`index.html`)

- Header: site name, search box (filters by title, description, category as
  you type).
- Category chips: All, Action, Arcade, Puzzle, Platformer, 2 Player.
- "Recently played" row (last 6) and "Favorites" row, each hidden when empty.
- Grid of cards: thumbnail, title, one-line description, "New" badge where it
  applies. Clicking a card opens `play.html?g=<id>`.
- Keyboard usable: `/` focuses search, cards are links (Tab + Enter works).
- A "Save code" button in the header opens a small panel (see Save codes).

### Player (`play.html`)

- Thin top bar: back to portal, game title, favorite toggle (star), restart
  (reloads the iframe), fullscreen (Fullscreen API on the game area).
- The game runs in an `<iframe>` filling the rest of the window. The iframe is
  focused on load and when clicked, so keys go to the game, not the page.
- Controls text from the catalog shown under the bar (collapsible).
- Unknown `?g=` id → friendly "game not found" with a link back.
- Opening a game records it in "recently played".

### Saved data and save codes

Everything the site saves goes in `localStorage` under keys that start with
`fp:`:

- portal: `fp:favorites`, `fp:recent`;
- each game: `fp:<id>:best` for its best score/time, and any other
  `fp:<id>:<name>` it needs (e.g. `fp:<id>:muted`).

`localStorage` belongs to one web address, so moving to another copy of the
site would normally start a player from nothing. The save-code panel fixes
that:

- **Copy save code:** collects every `fp:` key and value, turns them into one
  line of text (JSON, base64-encoded with UTF-8 safety, prefixed `FP1:` so the
  format can change later), shows it in a text box and copies it to the
  clipboard.
- **Load save code:** paste a code, confirm ("This replaces matching saved
  progress on this copy"), and the values are written back. Keys in the code
  overwrite the same keys here; other keys are left alone. A bad or truncated
  code shows a clear error and changes nothing.

Nothing is sent anywhere; the code is just text the player copies and pastes.

## Starter games

All original: original names, art (drawn in code with shapes and color),
levels and tuning. Each one:

- lives entirely in `games/<id>/` and runs if that folder is opened on its own
  (no shared code, so any game can be copied to another site alone);
- uses a `<canvas>` that scales to fill its window, keeping aspect ratio;
- has a title screen, a pause (P or Escape, or automatically when the window
  loses focus), a game-over/win screen, and restart. In fullscreen the
  browser takes Escape to exit fullscreen, so P is the pause key the game
  shows;
- saves its best score/time to `localStorage` under the key `fp:<id>:best`
  (what "best" means per game is in the table);
- works with keyboard; mouse/touch where it fits the game;
- uses Web Audio for simple generated sound effects with a mute toggle (M),
  muted state remembered; no audio files.

| id         | title       | category   | in one line |
|------------|-------------|------------|-------------|
| `flipside` | Flipside    | Arcade     | Auto-runner on a floor and ceiling; tap to flip gravity and dodge spikes. Speed rises. One button (Space / click / tap). Best = longest distance. |
| `shatter`  | Shatter     | Arcade     | Paddle-and-ball block breaker with power-ups (wide paddle, multi-ball, slow ball, laser), 10 hand-made layouts then endless generated ones. Mouse or arrow keys. Best = highest score. |
| `swarm`    | Swarm       | Action     | Top-down arena survival. WASD to move, mouse to aim, hold click to fire; F toggles auto-fire so touchpad players only have to point. Waves of enemy types; after each wave, pick 1 of 3 upgrades. Best = most waves survived. |
| `flowline` | Flowline    | Puzzle     | Rotate pipe tiles so water from the source reaches every outlet. Generated puzzles that grow from 4x4 to 9x9; always solvable. Progress (current puzzle number) is saved, so you continue where you left off. Best = highest puzzle reached. |
| `sumo`     | Sumo Rings  | 2 Player   | Two rings on one keyboard (WASD vs arrows) shove each other on a platform that shrinks; first to 3 rounds. 1-player mode vs a simple computer opponent. Best = longest 1-player win streak against the computer. |
| `ledge`    | Ledge       | Platformer | Precision platformer: 12 single-screen levels (jump, wall-jump, spikes, moving platforms), instant respawn, total-time speedrun timer. Arrows/WASD + Space. Levels written as text maps in the game file. Best = fastest full run. |

## Hosting and copying

### GitHub Pages (main way to share)

Settings → Pages → Deploy from a branch → `main` / root. `.nojekyll` at the
root. Works at `https://<user>.github.io/<repo>/` because every path is
relative. This is the link the README tells people to share: it stays up
without anyone keeping anything running.

### Codespaces (editing and preview; fallback for sharing)

`.devcontainer/devcontainer.json`:

- a small image that already has Python 3 (no installs at startup);
- on start, runs `python3 -m http.server 8080` in the background, serving the
  repo root;
- forwards port 8080, labeled with the site name, opening it in the browser
  automatically;
- the port stays **private** by default (only the codespace owner can open
  it), which is the normal edit-and-preview use.

Ready as a fallback for sharing, for schools where GitHub Pages is blocked:

- `.devcontainer/share.sh` makes the port public with
  `gh codespace ports visibility 8080:public -c "$CODESPACE_NAME"` and prints
  the public link. If that fails (some organizations forbid public ports), it
  prints the manual steps (Ports tab → right-click → Port Visibility →
  Public).
- The README section "If GitHub Pages is blocked" explains this, and says
  plainly:
  - GitHub's Codespaces terms say a codespace shouldn't host a
    production-facing site or be used for things unrelated to developing or
    testing the project; misuse can lose you Codespaces access or get the repo
    disabled. Use it at your own risk.
  - The link only works while the owner's codespace is running; it sleeps
    after ~30 minutes idle (adjustable in GitHub settings) and uses the
    owner's free monthly hours.

### Other static hosts

Any host that serves a folder of files works with no settings beyond "publish
directory = repo root".

## README

Short, plain, for a student who has never used GitHub: how to fork, how to
publish on GitHub Pages and share that link, how to open in Codespaces to edit
and preview, "If GitHub Pages is blocked" (the Codespaces fallback with its
warnings, above), how save codes work, how to add a game (with the catalog
entry format), how to rename the site.

## Testing

- Serve the repo locally with `python -m http.server`, and also from a
  sub-path (e.g. a parent folder, opening `/<folder>/`) to prove relative paths
  hold up the way GitHub Pages serves a fork.
- Load the portal; search, filter, favorite, recently-played all work; no
  console errors.
- Save codes: copy a code, clear storage, load the code, and everything comes
  back; a garbled code is rejected and changes nothing.
- Open every game from the portal: it loads, takes keyboard focus, can be
  played to game over/win, restarts, saves its best score.
- Confirm the network log shows zero requests to any other domain.

## Left to the builder

- Exact colors, spacing and card styling within the visual direction above.
- Thumbnail artwork.
- Game feel, difficulty curves, enemy/upgrade/power-up details, level designs.
- How the server process is kept alive in the codespace (e.g. `nohup`/`setsid`
  in `postStartCommand`), as long as it starts on its own every time.

## Decisions

Decided by the owner:

- Plain static website (no server, no build step).
- Starting from zero: ship original starter games.
- Must be served from a web address (local HTML files have scripts blocked at
  some schools).
- GitHub Pages is the main way to share; Codespaces is prepared as a fallback.
- Save codes, so progress moves between copies.

Calls I made (open to change):

- The name "Free Period" and the dark, single-accent look.
- The six starter games and their categories.
- Game cards don't show best scores (keeps the cards clean; each game shows
  its own best).
- P is the advertised pause key (Escape is taken by fullscreen).
- Swarm's auto-fire toggle for touchpad players.
- Loading a save code overwrites matching keys rather than merging scores.
