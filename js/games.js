/*
 * Game catalog. Each entry is an object in the GAMES array:
 *
 *   id          lowercase letters, digits and hyphens; unique; names the folder games/<id>/
 *   title       display name
 *   description one-line summary shown on the card
 *   category    one of: Action, Arcade, Puzzle, Platformer, 2 Player
 *   controls    short text shown on the player page, e.g. "Space / click: flip"
 *   thumb       optional; defaults to games/<id>/thumb.svg
 *   src         optional; defaults to games/<id>/index.html
 *   added       date string (YYYY-MM-DD); cards newer than 14 days get a "New" badge
 */
window.GAMES = [
  {
    id: "flipside",
    title: "Flipside",
    description: "Flip gravity to dodge spikes, gaps and blocks in a runner that never slows down.",
    category: "Arcade",
    controls: "Space / click / tap: flip gravity while on a surface. P: pause. M: mute.",
    added: "2026-12-05",
  },
  {
    id: "shatter",
    title: "Shatter",
    description: "Bounce the ball off your paddle to smash bricks, catch power-ups and clear ever-trickier layouts.",
    category: "Arcade",
    controls: "Mouse or Left/Right: move. Space / click: launch ball and fire laser. P: pause. M: mute.",
    added: "2026-12-05",
  },
  {
    id: "swarm",
    title: "Swarm",
    description: "Hold the arena against waves of chasers, dashers, splitters and shooters, upgrading between waves.",
    category: "Action",
    controls: "WASD: move. Mouse: aim, hold left button to fire. F: auto-fire. 1/2/3 or click: pick upgrade. P: pause. M: mute.",
    added: "2026-12-05",
  },
  {
    id: "flowline",
    title: "Flowline",
    description: "Rotate pipe tiles to carry water from the source to every outlet, on bigger grids each puzzle.",
    category: "Puzzle",
    controls: "Click / Space: rotate clockwise. Right-click / Z: counter-clockwise. Arrows / WASD: move cursor. P: pause. M: mute.",
    added: "2026-12-05",
  },
  {
    id: "sumo",
    title: "Sumo Rings",
    description: "Shove your rival off a shrinking platform in a momentum-heavy duel, against a friend or the computer.",
    category: "2 Player",
    controls: "P1: WASD move, Q dash. P2: Arrows move, / or Right Shift dash. 1/2: pick mode. P: pause. M: mute.",
    added: "2026-12-05",
  },
  {
    id: "ledge",
    title: "Ledge",
    description: "Run, jump and wall-jump through 12 spike-filled rooms in a race against your own best time.",
    category: "Platformer",
    controls: "Arrows / A D: run. Space / W / Up: jump (hold for height), wall-jump off walls. P: pause. M: mute.",
    added: "2026-12-05",
  },
  {
    id: "anime-battlegrounds",
    title: "Anime Battlegrounds",
    description: "Fight through seven realms in a 3D arena brawler with combos, blocks, dashes and awakened abilities.",
    category: "Action",
    controls: "WASD / arrows: move. Mouse: camera. Left click: attack. F: block. Q: dash. Space: jump. Left Shift: sprint. 1-4: abilities. G: awaken. R: unique move. Tab: lock on. Esc / P: pause (the full list is in the pause menu).",
    added: "2026-12-09",
  },
];
