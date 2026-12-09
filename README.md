# Free Period

A small website of quick games for the minutes between things. It is plain HTML, CSS and JavaScript: there is nothing to install and nothing to build. Your progress (best scores, favorites, recently played) is saved in your own browser, and nothing is sent anywhere.

The games:

- **Flipside** (Arcade): flip gravity to dodge spikes, gaps and blocks in a runner that never slows down.
- **Shatter** (Arcade): bounce the ball off your paddle to smash bricks, catch power-ups and clear ever-trickier layouts.
- **Swarm** (Action): hold the arena against waves of chasers, dashers, splitters and shooters, upgrading between waves.
- **Flowline** (Puzzle): rotate pipe tiles to carry water from the source to every outlet, on bigger grids each puzzle.
- **Sumo Rings** (2 Player): shove your rival off a shrinking platform in a momentum-heavy duel, against a friend or the computer.
- **Ledge** (Platformer): run, jump and wall-jump through 12 spike-filled rooms in a race against your own best time.

## Make your own copy

You need a free GitHub account. Then:

1. Open this repository on GitHub.
2. Click **Fork** (top right), then **Create fork**.

You now have your own copy under your account. Changes you make to it do not affect the original.

## Put it online with GitHub Pages

1. Open your copy on GitHub and click **Settings**.
2. Click **Pages** in the left menu.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
4. Under **Branch**, choose `main` and `/ (root)`, then click **Save**.
5. Wait a minute or so and reload the Pages settings. A link appears at the top.

Your site lives at:

```
https://<your-username>.github.io/<repo-name>/
```

Share that link. It keeps working without you doing anything, and it works on any computer or phone with a browser.

## Edit or preview in Codespaces

A codespace is a free editor and test computer that runs in your browser.

1. On your copy of the repository, click **Code**, then the **Codespaces** tab, then **Create codespace on main**.
2. Wait for it to start. The site opens by itself in a browser tab (it is served on port 8080).
3. Edit files in the editor, then reload the browser tab to see your change.

The preview is private: only you can open it. To share your game with other people, use GitHub Pages (above). Remember to commit and push your edits, or they will not show up on your GitHub Pages site.

## If GitHub Pages is blocked at your school

If your school blocks `github.io`, you can share the preview from your codespace instead. Read the warnings first.

1. Open your codespace (see above).
2. In the terminal, run:

   ```
   bash .devcontainer/share.sh
   ```

3. If it works, it prints a link ending in `-8080.` followed by a GitHub address. Share that link. If it fails, it prints the steps to do it by hand (Ports tab, right-click port 8080, Port Visibility, Public).

Friends who open the link may first see a GitHub warning page about accessing a development port; they need to click **Continue** to reach the site.

Warnings:

- GitHub's Codespaces terms say a codespace shouldn't host a production-facing site or be used for things unrelated to developing or testing the project. Misuse can lose you Codespaces access or get the repository disabled. Use this at your own risk.
- The link only works while your codespace is running. A codespace goes to sleep after about 30 minutes without activity (you can change this in your GitHub settings), and it uses your free monthly Codespaces hours.

## Save codes

Everything the site remembers lives in the browser you played in. A different computer, a different browser, or a different copy of the site (a new address) starts empty.

To carry your progress over:

1. On the portal, click **Save code**, then **Copy save code**.
2. Keep the code somewhere safe, such as a note to yourself.
3. In the new place, open the portal, click **Save code**, paste the code into **Load a save code**, and click **Load save code**.

A code that is damaged or doesn't belong to this site is refused and changes nothing.

## Play your own HTML file

Some school laptops block scripts in HTML files opened from disk; opening the same file through the site runs it from the site's web address.

1. On the portal, click **Play your own**.
2. Drop your `.html` file onto the page, or click **Choose file**. To switch games, drop another file onto the game that is playing, or click **Open another file**.

It handles single-file games only: a game that needs other files (scripts, images, sounds) next to it will be missing those parts. Nothing is kept or uploaded, and the game can't see your Free Period saves. A game's own high scores last only until you leave, refresh or press Restart.

## Add a game

1. Make a folder `games/<id>/`. The `<id>` is lowercase letters, digits and hyphens, for example `my-game`. Put your game's `index.html` in it, along with anything else it needs.
2. Add one entry to the list in `js/games.js`.
3. Add a `games/<id>/thumb.svg` picture for the card (or set `thumb` to another image path). Without one, the card shows a plain placeholder with the game's first letter.

Each entry looks like this:

| Field | Meaning |
| --- | --- |
| `id` | Unique name; also the folder name `games/<id>/`. |
| `title` | Name shown on the card. |
| `description` | One-line summary shown on the card. |
| `category` | One of `Action`, `Arcade`, `Puzzle`, `Platformer`, `2 Player`. |
| `controls` | Short text shown on the player page. |
| `thumb` | Optional. Defaults to `games/<id>/thumb.svg`. |
| `src` | Optional. Defaults to `games/<id>/index.html`. |
| `added` | Date as `YYYY-MM-DD`. Cards newer than 14 days get a "New" badge. |

Example:

```js
{
  id: "my-game",
  title: "My Game",
  description: "Dodge the falling blocks for as long as you can.",
  category: "Arcade",
  controls: "Arrows: move. P: pause. M: mute.",
  added: "2026-12-05",
},
```

Rules for games:

- The game must not load anything from other websites (no web fonts, CDN scripts, online images or sounds). Everything it uses must be in its own folder, and links must be relative.
- Only add games you made or are allowed to share.

## Rename the site

1. In `js/config.js`, change `name` (and `tagline` if you like).
2. In `index.html` and `play.html`, change the text inside `<title>...</title>` to match.

## Run it on your own computer

Any program that serves a folder of files will do. With Python installed, open a terminal in this folder and run this on Mac or Linux:

```
python3 -m http.server 8080
```

On Windows, use `python` instead of `python3`.

Then open <http://localhost:8080> in your browser. Opening `index.html` directly from the folder as a file may not work, and doesn't at some schools, so use a server.
