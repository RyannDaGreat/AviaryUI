/**
 * Status: weapons whose point is what they do to a tank, not the damage. Frost Shell freezes (no driving, power capped), Gum Drop
 * glues a tank to the ground, Dust Devil lifts tanks, Harpoon pulls, Gale Bomb shoves.
 */
import {weapon, launch, blast, onImpact, groundAt} from "./kit.js";
import {RUBBER} from "../terrain.js";
import {GRAVITY} from "../consts.js";

// Frost Shell
const FROST_REACH = 62;            // every tank this close to the impact is frozen
const FROST_BLAST = blast(34, 14, {kind: "ice", crater: false, soft: true});

// Gum Drop
const GUM_REACH = 56;
const GUM_BLOB = 15;               // radius of the rubber blob left on the ground
const GUM_BLAST = blast(20, 5, {kind: "goo", crater: false, soft: true});

// Dust Devil
const DEVIL_RADIUS = 40;
const DEVIL_HEIGHT = 130;
const DEVIL_LIFE = 4.5;            // seconds
const DEVIL_SPEED = 55;            // px/s along the ground, towards the nearest enemy
const DEVIL_LIFT = 2.4 * GRAVITY;  // px/s^2 up on a tank inside
const DEVIL_MAX_RISE = 200;        // px/s
const DEVIL_TANK_REACH = 12;       // px a tank's feet may be below the devil's base and still count as inside

// Harpoon
const HARPOON_PULL_SPEED = 2.4;    // the pulled body is thrown at this many times the distance per second (px/s per px)
const HARPOON_MAX_PULL = 520;      // px/s
const HARPOON_DAMAGE = 16;
const HARPOON_STOP_SHORT = 30;     // px: a pulled tank is thrown to stop this far from the puller, not through it
const HARPOON_LIFT = 90;           // px/s of extra upward speed on the pulled body so it does not drag along the ground
const HARPOON_BLAST = blast(18, 4, {kind: "pop", crater: false, soft: true});

// Gale Bomb
const GALE_RADIUS = 150;
const GALE_BLAST = blast(GALE_RADIUS, 13, {kind: "wind", crater: false, knock: 0.3});
const GALE_PUSH = 420;             // px/s sideways at the centre, falling to 0 at the rim: the gust blows tanks away along the ground
const GALE_LIFT = 170;             // px/s upward at the centre, so the tank leaves the ground and the push is not eaten by friction

/** Query. The velocity (px/s) that carries a body from (fromX, fromY) towards (toX, toY), proportional to the distance, capped. */
function pullVelocity(fromX, fromY, toX, toY) {
  const dx = toX - fromX, dy = toY - fromY, d = Math.hypot(dx, dy) || 1, speed = Math.min(HARPOON_MAX_PULL, d * HARPOON_PULL_SPEED);
  return {vx: dx / d * speed, vy: dy / d * speed - HARPOON_LIFT};
}

/**
 * Command. The Harpoon's hit. On a tank it reels the tank in towards the shooter; on the ground it reels the shooter in towards
 * the anchor. Either way a small `pull` event shows the line snapping taut.
 */
function harpoonHit(g, p, h) {
  const shooter = g.tanks[p.owner];
  g.emit({t: "pull", x: h.x, y: h.y}); g.emit({t: "sfx", name: "reel", x: h.x, y: h.y});
  g.explode(h.x, h.y, {...HARPOON_BLAST, owner: p.owner, weapon: p.weapon});
  if (h.kind === "tank") {
    const prey = h.tank, stop = {x: shooter.x + Math.sign(prey.x - shooter.x || 1) * HARPOON_STOP_SHORT, y: shooter.cy};
    const {vx, vy} = pullVelocity(prey.x, prey.cy, stop.x, stop.y);
    g.pushTank(prey, vx, vy); g.damage(prey, HARPOON_DAMAGE, {owner: p.owner, weapon: p.weapon});
  } else {
    const {vx, vy} = pullVelocity(shooter.x, shooter.cy, h.x, h.y);
    g.pushTank(shooter, vx, vy);
  }
  return false;
}

/** Command. One step of the dust devil: it drifts along the ground towards the nearest enemy and lifts tanks inside. */
function devilTick(g, z, h) {
  const prey = g.nearestTank(z.x, z.y, g.tanks[z.owner]);
  if (prey) z.x += Math.sign(prey.x - z.x) * DEVIL_SPEED * h;
  z.y = groundAt(g, z.x);
  for (const t of g.tanks) {
    if (!t.alive || Math.abs(t.x - z.x) > z.r || t.y > z.y + DEVIL_TANK_REACH || t.y < z.y - z.height) continue;
    if (t.vy > -DEVIL_MAX_RISE) g.pushTank(t, 0, -DEVIL_LIFT * h);
  }
  if (g.rng.chance(h * 20)) g.emit({t: "fx", name: "dust", x: z.x + g.rng.range(-z.r, z.r), y: z.y});
}

export default [
  weapon({
    id: "frostshell", name: "Frost Shell", group: "Status", icon: "mdi:snowflake-variant", rating: 3, sfx: "pop",
    desc: "Freezes tanks near the blast: no driving and capped power on their turn.", ai: {r: 55, dmg: 30, spreadBonus: 1.1},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "snowball", color: "#e8f6ff", halo: "#8fd8ff", r: 5, trail: "frost",
      ...onImpact((game, p, h) => {
        game.explode(h.x, h.y, {...FROST_BLAST, owner: p.owner, weapon: p.weapon});
        for (const t of game.tanksNear(h.x, h.y, FROST_REACH)) game.freeze(t);
        game.emit({t: "sfx", name: "freeze", x: h.x, y: h.y});
      }),
    }),
  }),
  weapon({
    id: "gumdrop", name: "Gum Drop", group: "Status", icon: "mdi:candy", rating: 3, sfx: "goo",
    desc: "Glues tanks near it to the ground so they cannot drive. Leaves a rubber blob.", ai: {r: 50, dmg: 28, spreadBonus: 1.1},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "gum", color: "#ff7ac0", halo: "#ffa0d8", r: 5, trail: "goo",
      ...onImpact((game, p, h) => {
        game.explode(h.x, h.y, {...GUM_BLAST, owner: p.owner, weapon: p.weapon});
        game.terrain.addCircle(h.x, h.y, GUM_BLOB, RUBBER);
        for (const t of game.tanksNear(h.x, h.y, GUM_REACH)) game.glue(t);
        game.emit({t: "sfx", name: "goo", x: h.x, y: h.y});
      }),
    }),
  }),
  weapon({
    id: "dustdevil", name: "Dust Devil", group: "Status", icon: "mdi:weather-tornado", rating: 3, sfx: "gust",
    desc: "A whirlwind that drifts at the nearest enemy and lifts tanks off the ground.", ai: {r: 45, dmg: 30},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "orb", color: "#e8d6b0", r: 4, trail: "dust",
      ...onImpact((game, p, h) => {
        game.addZone({x: h.x, y: h.y, r: DEVIL_RADIUS, height: DEVIL_HEIGHT, life: DEVIL_LIFE, blocks: true, owner: p.owner, weapon: p.weapon, look: "devil", tick: devilTick});
        game.emit({t: "sfx", name: "gust", x: h.x, y: h.y});
      }),
    }),
  }),
  weapon({
    id: "harpoon", name: "Harpoon", group: "Status", icon: "mdi:anchor", rating: 4, sfx: "whoosh",
    desc: "Hits a tank and reels it in. Hits ground and reels you in. Short range.", ai: {r: 30, dmg: 40},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "harpoon", color: "#d9dde6", r: 3, trail: "streak", speed: 0.9, hit: harpoonHit,
      tick(game, p) { const me = game.tanks[p.owner]; p.ropeX = me.x; p.ropeY = me.cy; },
    }),
  }),
  weapon({
    id: "galebomb", name: "Gale Bomb", group: "Status", icon: "mdi:weather-windy", rating: 3, sfx: "gust",
    desc: "A huge gust with no crater. It shoves every tank in range a long way.", ai: {r: 60, dmg: 30, spreadBonus: 1.2},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "bomb", color: "#bfe9ff", r: 5, trail: "frost", blast: GALE_BLAST,
      hit(game, p, h) {
        game.explodeProjectile(p);
        for (const t of game.tanksNear(h.x, h.y, GALE_RADIUS)) {
          const f = 1 - Math.hypot(t.x - h.x, t.cy - h.y) / GALE_RADIUS, dir = Math.sign(t.x - h.x) || Math.sign(p.vx) || 1;
          game.pushTank(t, dir * GALE_PUSH * f, -GALE_LIFT * f);
        }
        game.emit({t: "fx", name: "gust", x: h.x, y: h.y}); game.emit({t: "sfx", name: "gust", x: h.x, y: h.y});
        return false;
      },
    }),
  }),
];
