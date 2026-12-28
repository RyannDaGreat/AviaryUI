/**
 * The thrown weapons of the front: Frag Grenade (a plain blast), Smoke Grenade (a cloud that blinds shooters inside it), Flashbang (a flash and a
 * bang: creatures near it are stunned for a few seconds and the player is dazzled if looking at it) and Claymore Mine (clings to a wall or the
 * floor, then goes off when a hostile creature comes near). They are arsenal weapons (arsenal/designs.js format): arsenal/runtime.js throws
 * them, arsenal/shots.js flies them and calls `runEffect`, `mineTriggered` and `Clouds` from here.
 *
 * Damage is in health points (the player has 20), distances in blocks, times in seconds.
 */
import {hex, lighten, darken} from "../textures/color.js";
import {supply} from "./deployables.js";

/** Designs, in the format of arsenal/designs.js (kind "grenade"). `effect` names a function of EFFECTS; `mine` clings to blocks and waits for a creature. */
export const THROWN = {
  frag_grenade: {name: "Frag Grenade", kind: "grenade", ammo: null, speed: 17, gravity: 20, fuse: 2.6, blast: 3.6, dmg: 22, bounce: 0.35, cooldown: 0.6, zoom: 1, pose: "arsenal_throw", sfx: "ars_toss",
    c1: "#4a5a3a", c2: "#c4c8cc", desc: "Throw it. Bounces, then a big blast."},
  smoke_grenade: {name: "Smoke Grenade", kind: "grenade", ammo: null, speed: 16, gravity: 20, fuse: 1.4, blast: 0, dmg: 0, bounce: 0.3, cooldown: 0.6, zoom: 1, pose: "arsenal_throw", sfx: "ars_toss", effect: "smoke", radius: 4.5, seconds: 14,
    c1: "#8a8e98", c2: "#e8e8ec", desc: "Makes a thick cloud. Shooters inside it cannot aim."},
  flashbang: {name: "Flashbang", kind: "grenade", ammo: null, speed: 17, gravity: 20, fuse: 1.6, blast: 0, dmg: 0, bounce: 0.35, cooldown: 0.6, zoom: 1, pose: "arsenal_throw", sfx: "ars_toss", effect: "flash", radius: 10, seconds: 4.5,
    c1: "#d8d8dc", c2: "#e8c93e", desc: "Flash and bang. Stuns creatures nearby, and you if you look."},
  claymore_mine: {name: "Claymore Mine", kind: "grenade", ammo: null, speed: 9, gravity: 20, blast: 3.4, dmg: 34, bounce: 0, mine: true, trigger: 3, arm: 1.2, cooldown: 0.6, zoom: 1, pose: "arsenal_throw", sfx: "ars_toss",
    c1: "#4a5a3a", c2: "#d8c85a", desc: "Throw it at a wall. Blows when a hostile comes close."},
  sentry_turret: {name: "Sentry Turret", kind: "grenade", ammo: null, speed: 9, gravity: 20, blast: 0, dmg: 0, bounce: 0, turret: {range: 22, damage: 2.6, every: 0.16, rounds: 160, life: 150}, cooldown: 0.8, zoom: 1, pose: "arsenal_throw", sfx: "ars_toss",
    c1: "#5a6050", c2: "#e8c93e", desc: "Throw it down. Shoots hostiles it sees, then runs dry."},
  ammo_drop: {name: "Ammo Drop", kind: "grenade", ammo: null, speed: 11, gravity: 20, fuse: 1.1, blast: 0, dmg: 0, bounce: 0, effect: "supply", supply: [["rnd_light", 60], ["rnd_rifle", 60], ["rnd_shell", 16], ["rnd_heavy", 24]], cooldown: 0.8, zoom: 1, pose: "arsenal_throw", sfx: "ars_toss",
    c1: "#6a5a3a", c2: "#d8c85a", desc: "Throw it. It bursts open and spills ammo."},
};

/** Recipes: [item, count, inputs, station]. */
export const THROWN_RECIPES = [
  ["frag_grenade", 2, [["iron_ingot", 1], ["coal", 2], ["slag_chunk", 1]], "bench"],
  ["smoke_grenade", 2, [["iron_ingot", 1], ["coal", 1], ["fiber", 2]], "bench"],
  ["flashbang", 2, [["iron_ingot", 1], ["glow_dust", 2], ["coal", 1]], "bench"],
  ["claymore_mine", 1, [["iron_ingot", 3], ["coal", 3], ["slag_chunk", 2]], "bench"],
  ["sentry_turret", 1, [["iron_ingot", 5], ["coal", 3], ["slag_chunk", 2], ["rnd_rifle", 20]], "bench"],
  ["ammo_drop", 1, [["iron_ingot", 2], ["fiber", 4], ["rnd_rifle", 20], ["rnd_light", 20]], "bench"],
];

/** Seconds a mine waits after it lands before it can go off (so you can step back), and how often it looks for a creature. */
const MINE_LOOK_EVERY = 0.2;
/** Smoke puffs per second per cloud, puff size (blocks) and how long a puff lives (seconds); the cloud's colour (light grey). */
const SMOKE_RATE = 45, SMOKE_SIZE = 0.8, SMOKE_LIFE = 3.2, SMOKE_RGB = [0.78, 0.8, 0.84];
/** Seconds a shooter stays blinded each time the cloud looks at it, and how often the cloud looks. */
const SMOKE_BLIND = 1.2, SMOKE_LOOK_EVERY = 0.25;
/** The player is dazzled if the flash is within this many blocks and in front (cosine of the half view angle); the white screen stays full this long, then fades over the next (milliseconds). */
const DAZZLE_RANGE = 14, DAZZLE_COS = 0.2, DAZZLE_HOLD_MS = 700, DAZZLE_FADE_MS = 2600;
/** The world's flash light of the bang (game.flash: seconds it lasts, and the radius it lights, blocks); a creature this high over its feet is the eye the flash must reach. */
const BANG_LIGHT = 0.9, BANG_RADIUS = 90, EYE_SHARE = 0.85;

/**
 * Pure function. Whether a point is in front of a viewer: the angle between the view direction and the direction to the point is under the cone.
 *
 * @param {number[]} eye - [x, y, z]
 * @param {number[]} dir - unit view direction
 * @param {number[]} point
 * @param {number} cos - cosine of the half angle
 * @returns {boolean}
 *
 * @example faces([0, 0, 0], [0, 0, -1], [0, 0, -5], 0.2) // true
 * @example faces([0, 0, 0], [0, 0, -1], [0, 0, 5], 0.2) // false (behind)
 */
export function faces(eye, dir, point, cos) {
  const d = point.map((v, i) => v - eye[i]), len = Math.hypot(...d);
  return len > 0 && (d[0] * dir[0] + d[1] * dir[1] + d[2] * dir[2]) / len >= cos;
}

/**
 * Pure function. A random point inside a flattened sphere (smoke hugs the ground more than it rises): `a`, `b`, `c` are numbers in -1..1.
 *
 * @example smokePoint([10, 5, 10], 4, 0, 0, 0) // [10, 5, 10]
 * @example smokePoint([10, 5, 10], 4, 1, 0, 0) // [14, 5, 10]
 */
export const smokePoint = (centre, radius, a, b, c) => [centre[0] + a * radius, centre[1] + b * radius * 0.5, centre[2] + c * radius];

/**
 * Command. Makes a hostile shooter lose its aim for `seconds` (bestiary/outlaws.js reads `bst.restT`: it will not start an aimed burst while that is above zero) and
 * pulls it out of a burst it has started.
 */
function blind(mob, seconds) {
  if (!mob.def.hostile) return;
  if (mob.bst) { mob.bst.restT = Math.max(mob.bst.restT ?? 0, seconds); if (mob.state === "aim" || mob.state === "fire") mob.state = "chase"; }
}

/** Command. The smoke grenade: a cloud that stays. */
function smoke(shots, s) {
  shots.clouds.add(s.pos, s.weapon.radius, s.weapon.seconds);
  shots.g.sound("ars_tink", s.pos[0], s.pos[1], s.pos[2], {volume: 0.6, pitch: 0.7});
}

/** Command. A soldier of the Front blinded for `seconds`: front/tactics.js `fumble` runs his stumble from `bst.blindT` (no import of tactics here: it would loop back to this file). */
function blindSoldier(m, seconds) {
  const bst = m.bst ??= {};
  bst.blindT = Math.max(bst.blindT ?? 0, seconds);
  m.state = "fumble"; m.timer = seconds;
}

/** Query. Whether a creature can see the point (a clear line from its eyes): only those who see a flash are blinded by it. */
const seesPoint = (g, m, point) => {
  const b = m.body, eye = [b.x, b.y + b.h * EYE_SHARE, b.z], d = [point[0] - eye[0], point[1] - eye[1], point[2] - eye[2]], len = Math.hypot(...d);
  return len < 0.5 || !g.world.raycast(eye, d.map(v => v / len), len - 0.3);
};

/**
 * Command. The flashbang: a flash that lights the world, a bang with a ring after it, soldiers who see it blinded (they fumble about with their hands on their eyes, front/tactics.js)
 * and other creatures stunned; the player is dazzled (a white screen) when he looks at it.
 */
function flash(shots, s) {
  const g = shots.g, w = s.weapon, p = g.player;
  g.flash = BANG_LIGHT; g.flashAt = [...s.pos]; g.flashRadius = BANG_RADIUS;
  g.particles.burst(s.pos, [1, 1, 0.95], 60, 9, 0.3, 0.5, 0);
  g.particles.burst(s.pos, [0.9, 0.9, 0.85], 24, 3, 0.35, 1.4, -0.4);
  g.sound("ars_flashbang", s.pos[0], s.pos[1], s.pos[2], {volume: 1});
  for (const m of g.mobs.near(s.pos, w.radius)) {
    if (!seesPoint(g, m, s.pos)) continue;
    if (m.kind.startsWith("fr_")) blindSoldier(m, w.seconds);
    else { m.stunned = w.seconds; m.cooldown = Math.max(m.cooldown, w.seconds); blind(m, w.seconds); }
  }
  if (!p.dead && Math.hypot(p.eye[0] - s.pos[0], p.eye[1] - s.pos[1], p.eye[2] - s.pos[2]) < DAZZLE_RANGE && faces(p.eye, p.dir, s.pos, DAZZLE_COS)) dazzle();
}

/** Effects by name (arsenal/designs.js `effect`). */
const EFFECTS = {smoke, flash, supply};

/** Command. Runs the effect of a thrown weapon that has one. Returns true when it did (the shot is then spent without a blast). */
export function runEffect(shots, s) {
  const effect = EFFECTS[s.weapon.effect];
  if (!effect) return false;
  effect(shots, s);
  return true;
}

/**
 * Command. Looks for a hostile creature near a clinging mine once it is armed. Returns true when the mine should go off.
 * @param {object} g - game (mobs)
 * @param {object} s - the mine's shot (age, weapon, pos)
 */
export function mineTriggered(g, s, dt) {
  if (s.age < s.weapon.arm) return false;
  s.look = (s.look ?? 0) - dt;
  if (s.look > 0) return false;
  s.look = MINE_LOOK_EVERY;
  return g.mobs.near(s.pos, s.weapon.trigger).some(m => m.def.hostile && m.health > 0);
}

/** Smoke clouds: each lives `seconds`, puffs grey particles in a flattened sphere and blinds hostile shooters inside it. */
export class Clouds {
  /** @param {object} game - needs particles, mobs */
  constructor(game) { this.g = game; this.list = []; }

  /** Command. Starts a cloud. @param {number[]} pos @param {number} radius @param {number} seconds */
  add(pos, radius, seconds) { this.list.push({pos: [...pos], radius, left: seconds, look: 0, owe: 0}); }

  /** Query. Whether a point is inside a cloud (for anything that wants to know about cover). @param {number[]} point */
  covers(point) { return this.list.some(c => Math.hypot(point[0] - c.pos[0], (point[1] - c.pos[1]) * 2, point[2] - c.pos[2]) <= c.radius); }

  /** Command. One frame: puffs and blinding. @param {number} dt */
  update(dt) {
    for (const c of [...this.list]) {
      c.left -= dt; c.look -= dt; c.owe += dt * SMOKE_RATE * Math.min(1, c.left / SMOKE_LIFE);
      for (; c.owe >= 1; c.owe -= 1) {
        const at = smokePoint(c.pos, c.radius, Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1);
        this.g.particles.add(at, [(Math.random() - 0.5) * 0.3, 0.12, (Math.random() - 0.5) * 0.3], SMOKE_RGB, SMOKE_SIZE, SMOKE_LIFE, -0.02);
      }
      if (c.look <= 0) { c.look = SMOKE_LOOK_EVERY; for (const m of this.g.mobs.near(c.pos, c.radius)) blind(m, SMOKE_BLIND); }
      if (c.left <= 0) this.list.splice(this.list.indexOf(c), 1);
    }
  }

  /** Command. Drops every cloud (leaving a world). */
  clear() { this.list = []; }
}

/** Command. A white screen, full at once, held a moment and then faded out: the player was looking at a flashbang. */
function dazzle() {
  const veil = document.createElement("div");
  veil.style.cssText = "position:fixed;inset:0;background:#fff;opacity:1;pointer-events:none;z-index:9999";
  document.body.appendChild(veil);
  setTimeout(() => { veil.style.transition = `opacity ${DAZZLE_FADE_MS}ms ease-out`; veil.style.opacity = "0"; }, DAZZLE_HOLD_MS);
  setTimeout(() => veil.remove(), DAZZLE_HOLD_MS + DAZZLE_FADE_MS + 100);
}

/** Command. Paints a thrown weapon's icon: a grenade body, a smoke can, a flashbang or a mine; `ic.c1` body, `ic.c2` accent. */
export function paintThrown(p, ic) {
  const c = hex(ic.c1), a = hex(ic.c2), hi = lighten(c, 0.35), lo = darken(c, 0.35), steel = [170, 172, 180], dark = [42, 44, 52];
  if (ic.style === "sentry_turret") {
    p.rect(7, 9, 2, 5, steel); p.rect(3, 13, 3, 1, steel); p.rect(10, 13, 3, 1, steel); p.rect(5, 5, 7, 4, c); p.rect(5, 5, 7, 1, hi); p.rect(5, 8, 7, 1, lo);
    p.rect(12, 6, 3, 2, dark); p.rect(6, 6, 2, 2, a);
  } else if (ic.style === "ammo_drop") {
    p.rect(2, 4, 12, 10, c); p.rect(2, 4, 12, 1, hi); p.rect(2, 13, 12, 1, lo); p.rect(2, 8, 12, 1, lo); p.rect(2, 4, 1, 10, lo); p.rect(13, 4, 1, 10, lo); p.rect(6, 6, 4, 2, a); p.rect(7, 10, 2, 2, a);
  } else if (ic.style === "claymore_mine") {
    p.rect(2, 6, 12, 5, c); p.rect(2, 6, 12, 1, hi); p.rect(2, 10, 12, 1, lo); p.rect(3, 4, 10, 2, lo); p.rect(5, 7, 6, 2, a);
    p.rect(3, 11, 1, 3, dark); p.rect(12, 11, 1, 3, dark); p.rect(7, 3, 2, 1, steel);
  } else if (ic.style === "frag_grenade") {
    p.rect(4, 5, 8, 8, c); p.rect(5, 4, 6, 10, c); p.rect(4, 5, 1, 8, hi); p.rect(11, 5, 1, 8, lo);
    for (const y of [7, 10]) p.rect(5, y, 6, 1, lo); for (const x of [6, 9]) p.rect(x, 5, 1, 8, lo);
    p.rect(7, 2, 2, 2, steel); p.rect(9, 2, 3, 1, steel); p.set(11, 3, a);
  } else {
    p.rect(5, 4, 6, 9, c); p.rect(5, 4, 1, 9, hi); p.rect(10, 4, 1, 9, lo); p.rect(5, 7, 6, 2, a); p.rect(6, 2, 4, 2, steel); p.rect(9, 1, 3, 1, steel);
    if (ic.style === "smoke_grenade") { p.set(7, 0, [220, 220, 224]); p.set(9, 0, [200, 200, 206]); }
  }
}
