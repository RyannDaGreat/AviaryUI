/**
 * Fire: flames spread over the ground and burn tanks that stand in them (see Game.addFlames). Tar burns long and thin, lava cools
 * into rock, acid eats the ground, and a geyser puts fires out.
 */
import {weapon, launch, blast, onImpact, groundAt} from "./kit.js";
import {rolling} from "./rolling.js";
import {BRICK} from "../terrain.js";
import {GRAVITY} from "../consts.js";

// Pitch Bomb
const PITCH_FLAMES = 90;
const PITCH_LIFE = 11;             // seconds: long, but thin
const PITCH_DPS = 0.9;
const PITCH_SPREAD = 150;          // px/s sideways: tar runs far

// Magma Bomb
const MAGMA_FLAMES = 34;
const MAGMA_LIFE = 5;
const MAGMA_DPS = 1.6;
const MAGMA_SPREAD = 80;

// Blaze Wheel
const WHEEL_SPEED = 150;
const WHEEL_LIFE = 5;
const WHEEL_FLAME_EVERY = 10;      // px of rolling between flames
const WHEEL_FLAME_LIFE = 3.5;
const WHEEL_FLAME_DPS = 3;
const WHEEL_FRICTION = 12;
const WHEEL_TOP_SPEED = 330;
const WHEEL_STOP_SPEED = 25;

// Etching Flask
const ACID_RADIUS = 70;
const ACID_LIFE = 5;
const ACID_DPS = 7;
const ACID_BITE_EVERY = 0.1;       // seconds between bites out of the ground under the pool
const ACID_BITE_RADIUS = 4;
const ACID_BITE_DEPTH = 2;         // px below the surface a bite is centred

// Geyser Charge
const GEYSER_DELAY = 1;            // seconds between landing and eruption
const GEYSER_RADIUS = 34;
const GEYSER_HEIGHT = 190;
const GEYSER_LIFE = 1.3;
const GEYSER_LIFT = 4 * GRAVITY;   // px/s^2 up on a tank in the column: beats gravity easily
const GEYSER_MAX_RISE = 240;       // px/s: the column does not push a tank faster upwards than this
const GEYSER_DAMAGE = 8;           // a little for the pounding; the fall adds the rest
const TANK_REACH = 12;             // px: a tank whose feet are this far below the geyser's base still counts as standing on it
const GEYSER_DOUSE = 0.9;          // share of the column's height in which flames are put out

/** Command. Lets the Blaze Wheel drop a flame every WHEEL_FLAME_EVERY px of rolling. */
function wheelFlames(g, p) {
  const n = Math.floor(p.travel / WHEEL_FLAME_EVERY);
  if (n <= (p.dropped ?? 0)) return;
  p.dropped = n;
  g.addFlames(p.x, p.y + p.lift, 2, {owner: p.owner, weapon: p.weapon, vx: 14, vy: -30, life: WHEEL_FLAME_LIFE, dps: WHEEL_FLAME_DPS});
}

/** Command. One step of an acid pool: hurts tanks in it and bites small holes out of the ground under it. */
function acidTick(g, z, h) {
  for (const t of g.tanksNear(z.x, z.y - 10, z.r)) g.damage(t, ACID_DPS * h, {owner: z.owner, weapon: z.weapon, dot: true});
  z.biteClock = (z.biteClock ?? 0) + h;
  if (z.biteClock < ACID_BITE_EVERY) return;
  z.biteClock = 0;
  const x = z.x + g.rng.range(-z.r, z.r), y = groundAt(g, x) + ACID_BITE_DEPTH;
  if (Math.abs(y - z.y) < z.r) { g.terrain.carveCircle(x, y, ACID_BITE_RADIUS, false); g.emit({t: "fx", name: "bubbles", x, y}); }
}

/** Command. One step of a geyser: lifts tanks standing in the column, and puts out flames in it. */
function geyserTick(g, z, h) {
  for (const t of g.tanks) {
    if (!t.alive || Math.abs(t.x - z.x) > z.r || t.y > z.y + TANK_REACH || t.y < z.y - z.height) continue;
    if (t.vy > -GEYSER_MAX_RISE) g.pushTank(t, 0, -GEYSER_LIFT * h);
    if (!z.hurt?.has(t)) { (z.hurt ??= new Set()).add(t); g.damage(t, GEYSER_DAMAGE, {owner: z.owner, weapon: z.weapon}); }
  }
  g.flames = g.flames.filter((f) => Math.abs(f.x - z.x) > z.r * 1.4 || f.y > z.y + TANK_REACH || f.y < z.y - z.height * GEYSER_DOUSE);
}

/** Command. Erupts the geyser at (x, ground). */
function erupt(g, x, y, owner, weaponId) {
  g.addZone({x, y, r: GEYSER_RADIUS, height: GEYSER_HEIGHT, life: GEYSER_LIFE, blocks: true, owner, weapon: weaponId, look: "geyser", tick: geyserTick});
  g.emit({t: "fx", name: "steam", x, y}); g.emit({t: "sfx", name: "splash", x, y}); g.emit({t: "rumble", amount: 3, time: GEYSER_LIFE});
}

export default [
  weapon({
    id: "pitchbomb", name: "Pitch Bomb", group: "Fire", icon: "mdi:oil", rating: 3, sfx: "ignite",
    desc: "Splashes burning tar that runs far over the ground and burns a long time.", ai: {r: 60, dmg: 40, spreadBonus: 1.3},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "ball", color: "#2a2226", halo: "#ff7a2a", r: 5, trail: "fire",
      ...onImpact((game, p, h) => {
        game.explode(h.x, h.y, {r: 22, dmg: 14, owner: p.owner, weapon: p.weapon, kind: "tar", craterScale: 0.6});
        game.addFlames(h.x, h.y - 3, PITCH_FLAMES, {owner: p.owner, weapon: p.weapon, vx: PITCH_SPREAD, life: PITCH_LIFE, dps: PITCH_DPS, kind: "tar"});
      }),
    }),
  }),
  weapon({
    id: "magmabomb", name: "Magma Bomb", group: "Fire", icon: "mdi:volcano", rating: 4, sfx: "heavy",
    desc: "A molten blob. The lava burns, then cools into a crust of rock.", ai: {r: 56, dmg: 54, spreadBonus: 1.1},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "ball", color: "#ff5a1a", halo: "#ffb040", r: 6, trail: "ember", gravMul: 1.1,
      ...onImpact((game, p, h) => {
        game.explode(h.x, h.y, {r: 38, dmg: 28, owner: p.owner, weapon: p.weapon, kind: "lava", shake: 12});
        game.addFlames(h.x, h.y - 6, MAGMA_FLAMES, {owner: p.owner, weapon: p.weapon, vx: MAGMA_SPREAD, life: MAGMA_LIFE, dps: MAGMA_DPS, kind: "lava", rock: BRICK});
      }),
    }),
  }),
  weapon({
    id: "blazewheel", name: "Blaze Wheel", group: "Fire", icon: "mdi:fire-circle", rating: 3, sfx: "ignite",
    desc: "A burning wheel that rolls on and sets the ground alight along its way.", ai: {r: 50, dmg: 46, offset: 70},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "firewheel", color: "#ff8a2a", r: 8, trail: "ember",
      ...rolling({
        blast: blast(34, 34, {kind: "fire"}), speed: WHEEL_SPEED, life: WHEEL_LIFE, lift: 8, wall: "stop",
        accel: GRAVITY * 0.7, friction: WHEEL_FRICTION, maxSpeed: WHEEL_TOP_SPEED, minSpeed: WHEEL_STOP_SPEED, steer: wheelFlames,
      }),
    }),
  }),
  weapon({
    id: "etchingflask", name: "Etching Flask", group: "Fire", icon: "mdi:flask", rating: 3, sfx: "splash",
    desc: "Breaks into an acid pool that burns tanks and eats holes into the ground.", ai: {r: ACID_RADIUS, dmg: 36, spreadBonus: 1.1},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "flask", color: "#58e05a", r: 5, trail: "acid",
      ...onImpact((game, p, h) => {
        game.explode(h.x, h.y, {r: 16, dmg: 6, owner: p.owner, weapon: p.weapon, kind: "acid", crater: false, soft: true});
        game.addZone({x: h.x, y: groundAt(game, h.x), r: ACID_RADIUS, life: ACID_LIFE, blocks: true, owner: p.owner, weapon: p.weapon, look: "acid", tick: acidTick});
      }),
    }),
  }),
  weapon({
    id: "geyser", name: "Geyser Charge", group: "Fire", icon: "mdi:waves-arrow-up", rating: 3, sfx: "pop",
    desc: "A second after landing, a water column throws up tanks and puts out fires.", ai: {r: 40, dmg: 34},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "flask", color: "#6ab8f0", r: 5, trail: "frost",
      ...onImpact((game, p, h) => {
        const x = h.x, y = groundAt(game, x), {owner, weapon: id} = p;  // a shell that hits a tank stops in the air: the column still stands on the ground
        game.addZone({x, y, r: GEYSER_RADIUS * 0.7, life: GEYSER_DELAY, owner, look: "mark"});
        game.later(GEYSER_DELAY, (game2) => erupt(game2, x, y, owner, id));
      }),
    }),
  }),
];
