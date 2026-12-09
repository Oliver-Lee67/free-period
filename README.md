# Free Period

A small website of quick games for the minutes between things. It is plain HTML, CSS and JavaScript: there is nothing to install and nothing to build. Your progress (best scores, favorites, recently played) is saved in your own browser, and nothing is sent anywhere.

[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/Oliver-Lee67/free-period?quickstart=1)

Click the button to play in a codespace, with nothing to set up. See [Play in a codespace](#play-in-a-codespace) for the details.

The games:

- **Flipside** (Arcade): flip gravity to dodge spikes, gaps and blocks in a runner that never slows down.
- **Shatter** (Arcade): bounce the ball off your paddle to smash bricks, catch power-ups and clear ever-trickier layouts.
- **Swarm** (Action): hold the arena against waves of chasers, dashers, splitters and shooters, upgrading between waves.
- **Flowline** (Puzzle): rotate pipe tiles to carry water from the source to every outlet, on bigger grids each puzzle.
- **Sumo Rings** (2 Player): shove your rival off a shrinking platform in a momentum-heavy duel, against a friend or the computer.
- **Ledge** (Platformer): run, jump and wall-jump through 12 spike-filled rooms in a race against your own best time.
- **Anime Battlegrounds** (Action): fight through seven realms in a 3D arena brawler with combos, blocks, dashes and awakened abilities. It is a Unity game of about 17 MB, so the first load takes a little longer. It keeps its own save slots in the browser; use its Export button to back them up, because the site's save codes don't include them.

## Make your own copy

You need a free GitHub account. Then:

1. Open this repository on GitHub.
2. Click **Fork** (top right), then **Create fork**.

You now have your own copy under your account. Changes you make to it do not affect the original.

On your copy, the **Open in GitHub Codespaces** button at the top of this file still points to the original. To fix that, edit this file and change `Oliver-Lee67/free-period` in the button's link to `<your-username>/<repo-name>`.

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

## Play in a codespace

Use this when GitHub Pages is blocked at your school. A codespace is a small computer in GitHub's cloud that runs the site for you, and you open it in your browser. You need a free GitHub account, signed in.

**The first time:**

1. Click the **Open in GitHub Codespaces** button at the top of this page (or go to `https://codespaces.new/Oliver-Lee67/free-period?quickstart=1`).
2. Click **Create new codespace**.
3. Wait for it to start. The first start takes a minute or two.
4. The site opens by itself in a new tab. If nothing opens (some browsers block pop-ups), click the **Ports** tab at the bottom of the editor, then the globe icon next to port 8080.
5. Bookmark the site's tab. Its address ends in `-8080.app.github.dev/`.

If the site shows an error page saying **502**, the site is still starting. Wait a few seconds and reload.

**Coming back later:**

1. Click the same button.
2. Click **Resume this codespace**. This brings back the same codespace, so it keeps your bookmark working.
3. Your bookmark works again once the codespace is running. If it shows the **502** error, wait a few seconds and reload.

Each time the codespace opens, it gets the newest version of the site from GitHub, so new games show up by themselves.

Things to know:

- **Only you can see it.** The site in your codespace is private to your GitHub account. Each friend can click the button with their own account to get their own codespace.
- **It sleeps when idle.** A codespace goes to sleep after about 30 minutes without activity. You can change this at `github.com/settings/codespaces`. Use the button and **Resume** to wake it up.
- **It uses free hours.** Free GitHub accounts get a monthly allowance of Codespaces hours, and a running codespace uses them. Codespaces you no longer need can be deleted at `github.com/codespaces`.
- **It may be blocked too.** If your school blocks `app.github.dev`, this won't work either.
- **Saves are tied to the address.** Your saves belong to that codespace's address. A new codespace has a new address, so it starts empty. Use a [save code](#save-codes) to move your progress.
- **Older codespaces don't update themselves.** If yours was made before 9 December 2026, set it up once: in its terminal, run `git pull`, then press F1 and run **Codespaces: Rebuild Container**.

## Edit or preview in Codespaces

You can also use a codespace to change the site.

1. On your copy of the repository, click **Code**, then the **Codespaces** tab, then **Create codespace on main**.
2. Wait for it to start. The site opens by itself in a browser tab (it is served on port 8080).
3. Edit files in the editor, then reload the browser tab to see your change.

Remember to commit and push your edits, or they won't show up on your GitHub Pages site or in new codespaces.

Each time the codespace opens, it gets the newest version from GitHub. It never overwrites your own work: if you have commits that aren't on GitHub yet, or edits that clash with the update, it skips the update and says so in the terminal.

## Share your codespace's link (last resort)

The safest way to share is to send friends this repository. They can each click **Open in GitHub Codespaces** with their own account. If that isn't possible, you can make your own codespace's site public. Read the warnings first.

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
