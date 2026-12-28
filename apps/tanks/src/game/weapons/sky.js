/** Sky weapons: a marker shell lands, and a strike falls (or flies) in from above a moment later. */
import {weapon, launch, blast, groundAt} from "./kit.js";

const SKY_Y = -40;                 // strikes start this far above the top of the world
const FAR = 1e9;                   // a "ghost" time so long that a gull never touches ground

// Stonefall
const STONES = 5;
const STONE_FIRST = 0.5;           // seconds after landing: first stone
const STONE_EVERY = 0.18;
const STONE_AREA = 150;            // px: width of the strip the stones fall over
const STONE_SPEED = 520;           // px/s
const STONE_BLAST = blast(36, 34, {kind: "rock", shake: 9});

// Thunder Flag
const FLAG_DIM = 0.55;             // how dark the sky goes before the bolt (0-1)
const FLAG_DELAY = 1;              // seconds from landing to the bolt
const FLAG_BLAST_R = 62;
const FLAG_BLAST_DMG = 66;
const FLAG_SWAY = 50;              // the bolt starts up to this many px to the side
const FLAG_COLOR = "#e8f4ff";

// Gull Raid
const GULLS = 3;
const GULL_SPEED = 330;            // px/s
const GULL_LANE_GAP = 34;          // px between the heights the gulls fly at
const GULL_TOP = 50;               // px: height of the highest gull
const GULL_RUN_IN = 650;           // px before the target a gull enters the world
const GULL_DROP_SPREAD = 90;       // px: the bombs fall within this distance either side of the target
const GULL_DROPS = 2;              // bombs per gull
const GULL_BOMB = blast(28, 30);

/** Command. Drops one stone from the sky onto (x, ground), falling at a slant. */
function dropStone(g, x, owner, weaponId) {
  const slant = g.rng.range(-0.25, 0.25), len = Math.hypot(slant, 1);
  g.spawn({
    x: x - slant * (groundAt(g, x) - SKY_Y), y: SKY_Y, vx: slant / len * STONE_SPEED, vy: STONE_SPEED / len, fixed: true, owner, weapon: weaponId,
    look: "stone", color: "#4a3a34", halo: "#ff7a2a", r: 6, trail: "ember", blast: STONE_BLAST,
  });
}

/** Command. Five stones over 150 px, one after another. */
function stonefall(g, x, owner, weaponId) {
  const slots = g.rng.shuffle([...Array(STONES).keys()]);
  slots.forEach((slot, i) => {
    const ox = (slot / (STONES - 1) - 0.5) * STONE_AREA;
    g.later(STONE_FIRST + i * STONE_EVERY, (game) => dropStone(game, x + ox, owner, weaponId));
  });
  g.emit({t: "sfx", name: "rumble", x, y: groundAt(g, x)});
}

/** Command. A bolt from the top of the world: darkens the sky, then strikes (a wide blast and a bolt that forks to tanks nearby). */
function thunderFlag(g, x, owner, weaponId) {
  g.emit({t: "dim", amount: FLAG_DIM});
  g.emit({t: "sfx", name: "rumble", x, y: groundAt(g, x)});
  g.later(FLAG_DELAY, (game) => {
    const y = groundAt(game, x);
    game.addBeam({x1: x + game.rng.range(-FLAG_SWAY, FLAG_SWAY), y1: 0, x2: x, y2: y, color: FLAG_COLOR, width: 7, life: 0.45, kind: "bolt"});
    game.explode(x, y, {r: FLAG_BLAST_R, dmg: FLAG_BLAST_DMG, owner, weapon: weaponId, kind: "zap", color: FLAG_COLOR, shake: 16, punch: 0.6, style: "shock"});
    game.emit({t: "sfx", name: "thunder", x, y});
  });
}

/** Command. Sends `GULLS` gulls across from one side at different heights; each drops bombs on its way over the target. */
function gullRaid(g, x, owner, weaponId) {
  const dir = g.rng.chance(0.5) ? 1 : -1, crossTime = GULL_RUN_IN * 2 / GULL_SPEED;
  for (let i = 0; i < GULLS; i++) {
    const drops = Array.from({length: GULL_DROPS}, () => x + g.rng.range(-GULL_DROP_SPREAD, GULL_DROP_SPREAD)).sort((a, b) => (a - b) * dir);
    g.later(i * 0.25, (game) => game.spawn({
      x: x - dir * GULL_RUN_IN, y: GULL_TOP + i * GULL_LANE_GAP, vx: dir * GULL_SPEED, vy: 0, fixed: true, ghost: FAR, noTanks: true, owner, weapon: weaponId,
      look: "gull", color: "#ffffff", r: 5, trail: "none", life: crossTime,
      tick(gg, p) {
        if (drops.length && (p.x - drops[0]) * dir >= 0) {
          const bx = drops.shift();
          gg.spawn({x: p.x, y: p.y + 6, vx: p.vx * 0.3, vy: 20, owner, weapon: weaponId, look: "bomb", color: "#ffe14a", r: 4, trail: "smoke", blast: GULL_BOMB});
          gg.emit({t: "sfx", name: "chirp", x: bx, y: p.y});
        }
      },
    }));
  }
  g.emit({t: "sfx", name: "chirp", x, y: 0});
}

/** Command. Fires the marker shell for a sky weapon: on touching ground or a tank it flashes and calls `strike(game, x, owner, weaponId)`. */
function markerShell(g, tank, aim, {color, strike}) {
  return launch(g, tank, aim, {
    look: "orb", color, r: 4, trail: "spark", windMul: 0.6,
    hit(game, p) {
      game.emit({t: "fx", name: "flash", x: p.x, y: p.y, r: 24});
      strike(game, p.x, p.owner, p.weapon);
      return false;
    },
  });
}

export default [
  weapon({
    id: "stonefall", name: "Stonefall", group: "Sky", icon: "mdi:meteor", rating: 4, sfx: "whoosh",
    desc: "After it lands, five burning stones fall one by one over a 150 px strip.", ai: {r: 56, dmg: 38, spreadBonus: 1.4},
    fire: (g, tank, aim) => markerShell(g, tank, aim, {color: "#ff9a5a", strike: stonefall}),
  }),
  weapon({
    id: "thunderflag", name: "Thunder Flag", group: "Sky", icon: "mdi:flag-variant", rating: 4, sfx: "zap",
    desc: "The sky darkens, then one huge bolt strikes where it landed.", ai: {r: FLAG_BLAST_R, dmg: FLAG_BLAST_DMG - 6},
    fire: (g, tank, aim) => markerShell(g, tank, aim, {color: FLAG_COLOR, strike: thunderFlag}),
  }),
  weapon({
    id: "gullraid", name: "Gull Raid", group: "Sky", icon: "mdi:bird", rating: 3, sfx: "chirp",
    desc: "Three gulls fly over the target and drop two bombs each.", ai: {r: 60, dmg: 40, spreadBonus: 1.5},
    fire: (g, tank, aim) => markerShell(g, tank, aim, {color: "#ffffff", strike: gullRaid}),
  }),
];
