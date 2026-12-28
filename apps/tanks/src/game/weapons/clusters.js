/** Clusters: one shot that becomes many. Fans, splits, grenades, bursts, curtains and rings. */
import {weapon, launch, fan, blast, bounce, ring, detonate} from "./kit.js";

// Hornet Volley
const HORNET_COUNT = 5;
const HORNET_SPREAD = 28;          // degrees from the first hornet to the last

// Cascade: 1 shell -> 3 -> 9
const CASCADE_SPLIT = 3;
const CASCADE_SPREAD_1 = 34;       // degrees: the first split (at the top of the arc)
const CASCADE_SPREAD_2 = 40;       // degrees: the second split
const CASCADE_DELAY = 0.5;         // seconds after the first split before each piece splits again
const CASCADE_COLORS = ["#ffe14a", "#ff8a3a", "#ff3aa8"];  // one colour per generation: the splits are the show

// Grenade Pot
const POT_GRENADES = 10;
const POT_FAN = 1.9;               // radians: the grenades leave in a fan this wide, centred straight up
const POT_SPEED_MIN = 120;         // px/s
const POT_SPEED_MAX = 300;
const POT_FUSE_MIN = 0.3;          // seconds: every grenade has its own fuse, so the ground is chewed over time
const POT_FUSE_MAX = 1.4;
const GRENADE_BOUNCE = 0.4;        // share of speed kept on a bounce
const GRENADE_REST_SPEED = 25;     // px/s: slower than this and a grenade lies still
const NEVER_HIT_GROUND = 1e9;      // a "ghost" time so long that a resting shell never touches ground again

// Rattler
const RATTLER_SHOTS = 6;
const RATTLER_GAP = 0.11;          // seconds between shots
const RATTLER_SPEED_JITTER = 0.03; // each shot's launch speed varies by this share, so the line of craters is ragged
const RATTLER_ANGLE_JITTER = 1.2;  // degrees

// Honeycomb
const COMB_DARTS = 12;
const COMB_SPACING = 10;           // px between darts in the curtain
const COMB_HEIGHT = 24;            // the darts start at random heights within this many px, so they land one after another
const COMB_SPEED = 170;            // px/s downward
const COMB_DEPTH = 40;             // px a dart pierces into the ground before it blows
const COMB_HOLE = 3;               // radius of the bore (px)

// Halo Burst
const HALO_SHELLS = 10;
const HALO_SPEED = 190;            // px/s outward
const HALO_HUES = 360;

/** Command. Splits a shell into `count` pieces fanned round its heading, with the split's colour flash. */
function split(g, p, count, spread, spec) {
  g.emit({t: "split", x: p.x, y: p.y, color: spec.color, size: 40});
  p.dead = true;
  return fan(g, p, count, spread, {owner: p.owner, weapon: p.weapon, ...spec});
}

/** Command. Hits of a grenade: it bounces on the ground and lies still; a tank sets it off. */
function grenadeHit(g, p, h) {
  if (h.kind === "tank") return g.explodeProjectile(p);
  bounce(p, h, GRENADE_BOUNCE); p.x = h.x; p.y = h.y;
  if (Math.hypot(p.vx, p.vy) < GRENADE_REST_SPEED) { p.vx = p.vy = 0; p.fixed = true; p.ghost = NEVER_HIT_GROUND; }
  g.emit({t: "sfx", name: "thunk", x: p.x, y: p.y});
  return true;
}

/** Command. A dart that pierces the ground: it bores `COMB_DEPTH` px down and blows there. */
function pierce(g, p, h) {
  if (h.kind === "tank") return g.explodeProjectile(p);
  const y2 = h.y + COMB_DEPTH;
  g.terrain.carveCapsule(h.x, h.y, h.x, y2, COMB_HOLE);
  g.explode(h.x, y2, {...p.blast, owner: p.owner, weapon: p.weapon});
  return false;
}

/** Command. Fires shot `i` of the Rattler from the same aim, then schedules the next one. */
function rattle(g, tank, aim, i) {
  if (!tank.alive) return;
  const rng = g.rng;
  launch(g, tank, aim, {
    look: "ball", color: "#ffe9a0", halo: "#ffb000", r: 2.5, trail: "spark", speed: 1 + rng.range(-RATTLER_SPEED_JITTER, RATTLER_SPEED_JITTER), angleOffset: rng.range(-RATTLER_ANGLE_JITTER, RATTLER_ANGLE_JITTER),
    blast: blast(18, 15, {kind: "pop"}),
  });
  if (i > 0) { tank.recoil = 1; g.emit({t: "fire", tank: tank.index, weapon: "rattler", x: aim.x, y: aim.y, dx: aim.dx, dy: aim.dy, power: aim.power}); }  // the first shot's event comes from Game.fire
  if (i + 1 < RATTLER_SHOTS) g.later(RATTLER_GAP, (game) => rattle(game, tank, aim, i + 1));
}

export default [
  weapon({
    id: "hornets", name: "Hornet Volley", group: "Clusters", icon: "mdi:bee", rating: 3, sfx: "rattle",
    desc: "Five fast wasps leave the barrel in a fan. Five small craters.", ai: {r: 30, dmg: 22, spreadBonus: 2.2},
    fire: (g, tank, aim) => fan(g, {x: aim.x, y: aim.y, vx: aim.vx, vy: aim.vy}, HORNET_COUNT, HORNET_SPREAD, {
      owner: tank.index, weapon: tank.slot.id, look: "wasp", color: "#ffd23a", halo: "#ffb000", r: 3, trail: "bee", blast: blast(26, 22, {kind: "pop"}),
    }),
  }),
  weapon({
    id: "cascade", name: "Cascade", group: "Clusters", icon: "mdi:source-fork", rating: 4, sfx: "cannon",
    desc: "Splits in three at the top, and each piece splits in three again.", ai: {r: 60, dmg: 42, spreadBonus: 1.4},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "orb", color: CASCADE_COLORS[0], r: 5, trail: "ember",
      apex(game, p) {
        split(game, p, CASCADE_SPLIT, CASCADE_SPREAD_1, {
          look: "orb", color: CASCADE_COLORS[1], r: 4, trail: "ember", life: CASCADE_DELAY, blast: blast(24, 17, {kind: "plasma"}),
          expire(game2, q) { split(game2, q, CASCADE_SPLIT, CASCADE_SPREAD_2, {look: "orb", color: CASCADE_COLORS[2], r: 3, trail: "ember", blast: blast(24, 17, {kind: "plasma"})}); },
        });
      },
    }),
  }),
  weapon({
    id: "grenadepot", name: "Grenade Pot", group: "Clusters", icon: "mdi:pot-mix", rating: 4, sfx: "thunk",
    desc: "Breaks on impact into ten grenades, each with its own fuse.", ai: {r: 70, dmg: 44, spreadBonus: 1.3},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "pot", color: "#ff8a3a", r: 5, trail: "smoke", blast: blast(18, 12, {kind: "pop"}),
      hit(game, p, h) {
        game.explode(h.x, h.y, {r: 16, dmg: 10, owner: p.owner, weapon: p.weapon, kind: "dirt", soft: true});
        for (let i = 0; i < POT_GRENADES; i++) {
          const a = -Math.PI / 2 + ((i + 0.5) / POT_GRENADES - 0.5) * POT_FAN, v = game.rng.range(POT_SPEED_MIN, POT_SPEED_MAX);
          game.spawn({
            x: h.x, y: h.y - 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v, owner: p.owner, weapon: p.weapon, look: "grenade", color: "#ff5a3a", r: 3, trail: "none",
            life: game.rng.range(POT_FUSE_MIN, POT_FUSE_MAX), blast: blast(34, 30, {kind: "boom"}), hit: grenadeHit, expire: detonate,
          });
        }
        return false;
      },
    }),
  }),
  weapon({
    id: "rattler", name: "Rattler", group: "Clusters", icon: "mdi:dots-horizontal", rating: 3, sfx: "rattle",
    desc: "Six shells one after another along the same aim, like a drum roll.", ai: {r: 26, dmg: 20, spreadBonus: 2.4},
    fire: (g, tank, aim) => rattle(g, tank, aim, 0),
  }),
  weapon({
    id: "honeycomb", name: "Honeycomb", group: "Clusters", icon: "mdi:hexagon-multiple", rating: 4, sfx: "pop",
    desc: "A curtain of twelve darts. Each drills into the ground, then blows.", ai: {r: 60, dmg: 36, spreadBonus: 1.3},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "shell", color: "#ffcf5a", r: 4, trail: "smoke",
      apex(game, p) {
        game.emit({t: "split", x: p.x, y: p.y, color: "#ffcf5a", size: 44}); p.dead = true;
        for (let i = 0; i < COMB_DARTS; i++) {
          game.spawn({
            x: p.x + (i - (COMB_DARTS - 1) / 2) * COMB_SPACING, y: p.y - game.rng.range(0, COMB_HEIGHT), vx: 0, vy: COMB_SPEED, owner: p.owner, weapon: p.weapon,
            look: "needle", color: "#ff9a3a", r: 2, windMul: 0.3, trail: "none", blast: blast(22, 18, {kind: "pop"}), hit: pierce,
          });
        }
      },
    }),
  }),
  weapon({
    id: "haloburst", name: "Halo Burst", group: "Clusters", icon: "mdi:circle-double", rating: 3, sfx: "chime",
    desc: "At the top it bursts into a ring of ten shells that fall in a wide wreath.", ai: {r: 70, dmg: 36, spreadBonus: 1.2},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "orb", color: "#ffffff", halo: "#bfe8ff", r: 5, trail: "spark",
      apex(game, p) {
        game.emit({t: "split", x: p.x, y: p.y, color: "#ffffff", size: 70}); p.dead = true;
        ring(HALO_SHELLS).forEach((v, i) => game.spawn({
          x: p.x, y: p.y, vx: v.x * HALO_SPEED + p.vx * 0.3, vy: v.y * HALO_SPEED, owner: p.owner, weapon: p.weapon,
          look: "orb", color: `hsl(${Math.round(i / HALO_SHELLS * HALO_HUES)} 95% 62%)`, r: 4, trail: "spark", blast: blast(26, 22, {kind: "plasma"}),
        }));
      },
    }),
  }),
];
