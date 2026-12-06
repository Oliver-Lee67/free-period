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
];
