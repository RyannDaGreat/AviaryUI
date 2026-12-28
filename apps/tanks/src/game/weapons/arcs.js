/**
 * Arcs: electricity and light. Spark Chain jumps from tank to tank, Sun Lance charges and burns straight through everything,
 * Static Field leaves a zone that zaps, Ricochet Ray bounces off the ground. Beams are drawn with `g.addBeam` (see `castBeam`).
 */
import {weapon, launch, castBeam} from "./kit.js";

const SPARK_COLOR = "#cfeaff";
const SPARK_JUMPS = 4;             // tanks the chain reaches after the first spot
const SPARK_REACH = 150;           // px: the chain jumps to a tank no farther than this from the last spot
const SPARK_DAMAGE = 34;           // at the first spot; each jump does SPARK_FALLOFF of the one before
const SPARK_FALLOFF = 0.8;
const SPARK_STEP_DELAY = 0.12;     // seconds between jumps, so the eye can follow
const SPARK_FIRST_REACH = 60;      // a tank this close to where the shell landed is the first link

const LANCE_CHARGE = 0.6;          // seconds of charging before the beam
const LANCE_LENGTH = 1500;         // px: crosses the whole world
const LANCE_CUT = 5;               // radius of the tunnel it burns (px); it does not stop at ground
const LANCE_DAMAGE = 62;
const LANCE_WIDTH = 10;
const LANCE_LIFE = 0.45;           // seconds the beam stays drawn
const LANCE_COLOR = "#fff1a8";
const LANCE_RUMBLE = 5;

const FIELD_RADIUS = 85;
const FIELD_LIFE = 4;              // seconds
const FIELD_DPS = 13;              // damage per second for a tank inside
const FIELD_ZAP_EVERY = 0.2;       // seconds between visible sparks
const FIELD_BEND = 3;              // radians per second: a shell inside the field is turned by a random amount up to this rate

const RAY_LENGTH = 1100;           // px counted along the bent path
const RAY_BOUNCES = 3;
const RAY_DAMAGE = 34;
const RAY_COLOR = "#7df9ff";

/** Command. Draws a bolt between two points. */
const bolt = (g, x1, y1, x2, y2, width = 3, life = 0.3) => g.addBeam({x1, y1, x2, y2, color: SPARK_COLOR, width, life, kind: "bolt"});

/**
 * Command. One link of the chain: hurts `tank`, draws a bolt to it from (fx, fy), then (after a pause) jumps to the nearest tank
 * not yet hit within SPARK_REACH.
 */
function chainLink(g, from, tank, damage, hit, jumpsLeft) {
  hit.add(tank);
  bolt(g, from.x, from.y, tank.x, tank.cy);
  g.damage(tank, damage, {owner: from.owner, weapon: from.weapon});
  g.emit({t: "boom", x: tank.x, y: tank.cy, r: 14, kind: "zap", soft: true});
  g.emit({t: "sfx", name: "zap", x: tank.x, y: tank.cy});
  if (jumpsLeft <= 0) return;
  const next = g.tanks.filter((t) => t.alive && !hit.has(t) && Math.hypot(t.x - tank.x, t.cy - tank.cy) <= SPARK_REACH)
    .sort((a, b) => Math.hypot(a.x - tank.x, a.cy - tank.cy) - Math.hypot(b.x - tank.x, b.cy - tank.cy))[0];
  if (next) g.later(SPARK_STEP_DELAY, (game) => chainLink(game, {x: tank.x, y: tank.cy, owner: from.owner, weapon: from.weapon}, next, damage * SPARK_FALLOFF, hit, jumpsLeft - 1));
}

/** Command. Where the Spark Chain shell landed: a small crackle, then the chain through the tanks nearby. */
function startChain(g, p, h) {
  g.explode(h.x, h.y, {r: 18, dmg: 6, owner: p.owner, weapon: p.weapon, kind: "zap"});
  const first = g.tanksNear(h.x, h.y, SPARK_FIRST_REACH)[0];
  if (first) chainLink(g, {x: h.x, y: h.y, owner: p.owner, weapon: p.weapon}, first, SPARK_DAMAGE, new Set(), SPARK_JUMPS);
}

/** Command. One step of a static field: hurts tanks inside, crackles, and bends shells that cross it. */
function fieldTick(g, z, h) {
  for (const t of g.tanksNear(z.x, z.y, z.r)) g.damage(t, FIELD_DPS * h, {owner: z.owner, weapon: z.weapon, dot: true});
  for (const p of g.projectiles) {
    if (p.dead || p.fixed || Math.hypot(p.x - z.x, p.y - z.y) > z.r) continue;
    const a = Math.atan2(p.vy, p.vx) + g.rng.range(-FIELD_BEND, FIELD_BEND) * h, s = Math.hypot(p.vx, p.vy);
    p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s;
  }
  z.zapClock = (z.zapClock ?? 0) + h;
  if (z.zapClock >= FIELD_ZAP_EVERY) {
    z.zapClock = 0;
    const a = g.rng.range(0, Math.PI * 2), r = z.r * g.rng.range(0.3, 1);
    bolt(g, z.x, z.y, z.x + Math.cos(a) * r, z.y + Math.sin(a) * r * 0.6, 2, 0.15);
  }
}

export default [
  weapon({
    id: "sparkchain", name: "Spark Chain", group: "Arcs", icon: "mdi:lightning-bolt-circle", rating: 3, sfx: "zap",
    desc: "On landing, lightning jumps from tank to tank, up to four jumps.", ai: {r: 60, dmg: 40, spreadBonus: 1.2},
    fire: (g, tank, aim) => launch(g, tank, aim, {look: "bolt", color: SPARK_COLOR, r: 3, trail: "spark", windMul: 0.5, hit(game, p, h) { startChain(game, p, h); return false; }}),
  }),
  weapon({
    id: "sunlance", name: "Sun Lance", group: "Arcs", icon: "mdi:white-balance-sunny", rating: 5, sfx: "charge",
    desc: "Charges for half a second, then burns a beam through tanks and ground.", ai: {kind: "beam", len: LANCE_LENGTH, r: 12, dmg: LANCE_DAMAGE},
    fire(g, tank, aim) {
      const rad = Math.atan2(aim.dy, aim.dx), {x, y} = aim, owner = tank.index, id = tank.slot.id;
      g.emit({t: "charge", tank: tank.index, time: LANCE_CHARGE, color: LANCE_COLOR});
      g.later(LANCE_CHARGE, (game) => {
        castBeam(game, x, y, rad, {len: LANCE_LENGTH, carve: LANCE_CUT, dmg: LANCE_DAMAGE, owner, weapon: id, color: LANCE_COLOR, width: LANCE_WIDTH, life: LANCE_LIFE});
        game.emit({t: "sfx", name: "beam", x, y}); game.emit({t: "rumble", amount: LANCE_RUMBLE, time: LANCE_LIFE});
      });
    },
  }),
  weapon({
    id: "staticfield", name: "Static Field", group: "Arcs", icon: "mdi:flash-triangle", rating: 3, sfx: "hum",
    desc: "Leaves a crackling dome for four seconds. It burns tanks and bends shells.", ai: {r: FIELD_RADIUS, dmg: 28, spreadBonus: 1.1},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "orb", color: "#6ab8ff", r: 4, trail: "spark",
      hit(game, p) {
        game.addZone({x: p.x, y: p.y - FIELD_RADIUS * 0.3, r: FIELD_RADIUS, life: FIELD_LIFE, blocks: true, owner: p.owner, weapon: p.weapon, look: "static", tick: fieldTick});
        game.emit({t: "sfx", name: "hum", x: p.x, y: p.y});
        return false;
      },
    }),
  }),
  weapon({
    id: "ricochetray", name: "Ricochet Ray", group: "Arcs", icon: "mdi:call-split", rating: 3, sfx: "laser",
    desc: "A laser that bounces three times off the ground and hits tanks on each leg.", ai: {kind: "beam", len: RAY_LENGTH, r: 10, dmg: RAY_DAMAGE},
    fire(g, tank, aim) {
      castBeam(g, aim.x, aim.y, Math.atan2(aim.dy, aim.dx), {len: RAY_LENGTH, bounces: RAY_BOUNCES, dmg: RAY_DAMAGE, owner: tank.index, weapon: tank.slot.id, color: RAY_COLOR, width: 3});
    },
  }),
];
