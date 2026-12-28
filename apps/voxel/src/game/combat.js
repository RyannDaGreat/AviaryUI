/**
 * Shots and blasts: projectiles with gravity (pebbles, spore pellets, bolts, shells, frost cells), spore spit from
 * sporelings, a thrown glow stick, hitscan zap arcs, and explosions that eat blocks and push things.
 */
import * as THREE from "three";
import {blocks, ID} from "./blocks.js";
import {GUNS} from "./items.js";
import {ENEMY_LOOKS} from "./enemies/looks.js";
import {DAZE_BALL} from "./deep/biomes/spore_watch.js";
import {materialOfDef} from "./sfx/materials.js";
import {coneDirection, viewAxes} from "./military/data.js";
import {aimPoint, ballisticAim, muzzleAt} from "./arsenal/sights.js";
import {heldPoint, shotLook} from "./arsenal/gunsmith.js";
import {sweepMesh} from "./effects/blur.js";
import {isTargetable} from "./targeting.js";

/** Projectile looks: colour, size (blocks) and light radius (0 for none). */
const LOOKS = {
  pebble: {color: "#c4c8cc", size: 0.07},
  popper: {color: "#b06ae0", size: 0.09},
  bolt: {color: "#d4d8dc", size: 0.06, long: 0.5},
  shell: {color: "#ff8a3a", size: 0.2, light: 7},
  frost: {color: "#bfe9ff", size: 0.09, light: 4},
  spore: {color: "#8a5ac8", size: 0.16},
  glow: {color: "#9ff5e0", size: 0.1, light: 6},
  snowball: {color: "#f4f8fc", size: 0.16, trail: false}, // throwables/: a packed cube of snow, no trail
  ...ENEMY_LOOKS,
};
/** Where a shot leaves when no gun is drawn, relative to the eye (blocks forward, right, down); raised to the sights it moves onto the view axis. A drawn gun uses its model's muzzle. */
const HIP_MUZZLE = {forward: 0.6, right: 0.18, down: 0.14};
/** Muzzle flash size (blocks) of the guns that burn something: the cannon's powder and the coil's spark. The air, spore, bow and frost guns only puff. */
const FLASH = {cinder_cannon: 0.22, zap_coil: 0.12};
/** Spread left when a gun is raised to its sights, as a share of its spread at the hip. */
const SIGHT_SPREAD = 0.4;
const RAD_TO_DEG = 180 / Math.PI;
/** Seconds a projectile lives before it vanishes. */
const LIFETIME = 6;
/** Farthest a shot is simulated from the player (the sim only runs for visible shots). */
const SHOT_SUBSTEP = 0.5;
/** A fused projectile (a hand grenade: `extra.fuse` seconds from the throw, then `extra.onFuse(pos)`) bounces off blocks keeping this share of its speed along the wall and this share across it, and lies still under this speed (blocks per second). */
const BOUNCE_ALONG = 0.7, BOUNCE_ACROSS = 0.35, REST_SPEED = 1.5;
/** Seconds a zap arc is drawn. */
const ARC_TIME = 0.16;
/** Distance within which a zap arc jumps from one target to the next. */
const ARC_JUMP = 6.5;
/** Blast radius falloff: damage at the edge as a share of the centre. */
const BLAST_EDGE_DAMAGE = 0.15;
/** Share of broken blocks in an explosion that drop an item. */
export const BLAST_DROP_CHANCE = 0.3;
/** Player damage at the centre of a blast and horizontal push strength. */
const BLAST_PLAYER_DAMAGE = 14, BLAST_PUSH = 16;
/** The view shakes out to this many blast radii from the centre (fading with the distance). */
const BLAST_SHAKE_RANGE = 6;

/** Pure function. Whether a projectile look is known (a shot message names one). @example hasLook("pebble") // true */
export const hasLook = look => Object.hasOwn(LOOKS, look);

/**
 * Command. A fused projectile hits a block: it stops at the contact point (a little off the wall), turns its velocity (the part across the wall reverses, the part along it slows) and lies still
 * under REST_SPEED, with no gravity left.
 * @param {object} p - the projectile (pos, vel, gravity) @param {number[]} at - contact point @param {number[]} normal - unit wall normal
 */
function bounceFused(p, at, normal) {
  const across = p.vel[0] * normal[0] + p.vel[1] * normal[1] + p.vel[2] * normal[2];
  p.pos = at.map((v, i) => v + normal[i] * 0.1);
  p.vel = p.vel.map((v, i) => (v - across * normal[i]) * BOUNCE_ALONG - across * normal[i] * BOUNCE_ACROSS);
  if (Math.hypot(...p.vel) < REST_SPEED) { p.vel = [0, 0, 0]; p.gravity = 0; }
}

export class Projectiles {
  /**
   * @param {THREE.Scene} scene
   * @param {object} game - needs world, mobs, player, particles, sound(), hurtPlayer(), explode(), sim
   */
  constructor(scene, game) {
    this.scene = scene; this.game = game;
    this.list = [];
    this.arcs = [];
    this.group = new THREE.Group();
    scene.add(this.group);
    this.geos = {};
    this.mats = {};
  }

  /** Query. Cached mesh parts for a look. */
  parts(look) {
    const l = LOOKS[look];
    if (!this.geos[look]) {
      this.geos[look] = new THREE.BoxGeometry(l.size, l.size, l.long ?? l.size);
      this.mats[look] = new THREE.MeshBasicMaterial({color: l.color});
    }
    return [this.geos[look], this.mats[look]];
  }

  /**
   * Command. Fires one projectile.
   * @param {object} s
   * @param {number[]} s.pos @param {number[]} s.vel - blocks and blocks per second
   * @param {number} s.gravity @param {number} s.damage @param {"player"|"mob"|"ghost"} s.owner - "ghost": another player's throw, drawn here; it hits only this player
   * @param {string} s.look - key of LOOKS
   * @param {object} [s.extra] - pierce, blast, freeze, poison, stick (glow stick); onMob(mob, p), onBlock(at, block), onPlayer(at) replace the default hit;
   *   fuse (seconds) with onFuse(pos): bounces and goes off on the timer (front/grenade.js), `fizz` an rgb of the sparks it sheds
   *   (throwables/runtime.js: a snowball pushes instead of harming)
   */
  fire(s) {
    if (s.owner !== "ghost" && s.look !== "snowball") this.game.net?.online?.shared?.fx.shot(s); // the other players see it fly (the snowball has its own message, throwables/runtime.js)
    const [geo, mat] = this.parts(s.look);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...s.pos);
    this.group.add(mesh);
    this.list.push({...s, pos: [...s.pos], vel: [...s.vel], mesh, age: 0, hits: new Set(), pierce: s.extra?.pierce ?? 0});
  }

  /**
   * Command. Fires a gun: pellets with spread from the muzzle onto the point under the crosshair, muzzle effects.
   * @param {object} it - the gun's item definition (its `gun` is a key of GUNS)
   * @param {number[]} eye @param {number[]} dir - unit
   * @param {number} [raised] - 0..1, how far the gun is raised to its sights (hand.js `raised`)
   * @returns {boolean} true when the shot was fired
   */
  fireGun(it, eye, dir, raised = 0) {
    const gunKey = it.gun, g = GUNS[gunKey], game = this.game;
    const axes = viewAxes(game.player.yaw, game.player.pitch), {right, up} = axes;
    const muzzle = heldPoint(game, it, "muzzle")?.world ?? muzzleAt(eye, dir, axes, HIP_MUZZLE, raised); // the model's muzzle (arsenal/gunsmith.js)
    if (FLASH[gunKey]) shotLook(game, game.military.fx, it, FLASH[gunKey], axes, false);
    if (g.chain) { this.zap(g, eye, dir, muzzle); return true; }
    const look = {pebble_pistol: "pebble", spore_popper: "popper", bolt_slinger: "bolt", cinder_cannon: "shell", frost_spitter: "frost"}[gunKey];
    // every pellet flies from the muzzle to the point under the crosshair, its drop worked out (arsenal/sights.js); raised sights tighten the spread
    const aim = ballisticAim(muzzle, aimPoint(game, eye, dir), g.speed, g.gravity) ?? dir;
    const spread = g.spread * RAD_TO_DEG * (1 - (1 - SIGHT_SPREAD) * raised);
    for (let i = 0; i < g.pellets; i++) {
      const d = coneDirection(aim, right, up, spread, Math.random() * 2 - 1, Math.random() * 2 - 1);
      this.fire({pos: [...muzzle], vel: d.map(v => v * g.speed), gravity: g.gravity, damage: g.damage, owner: "player", look,
        extra: {pierce: g.pierce ?? 0, blast: g.blast, freeze: g.freeze}});
    }
    game.particles.burst(muzzle.map((v, i) => v + dir[i] * 0.2), gunKey === "cinder_cannon" ? [1, 0.6, 0.2] : [1, 0.9, 0.6], gunKey === "cinder_cannon" ? 14 : 5, 2, 0.08, 0.3, 0);
    return true;
  }

  /** Command. Hitscan arc from the muzzle: hits the first target on the view ray, then jumps to the nearest creatures. */
  zap(g, eye, dir, muzzle) {
    const game = this.game;
    const block = game.world.raycast(eye, dir, g.range);
    const reach = block ? block.t : g.range;
    const direct = game.mobs.rayHit(eye, dir, reach);
    const end = [eye[0] + dir[0] * (direct ? direct.t : reach), eye[1] + dir[1] * (direct ? direct.t : reach), eye[2] + dir[2] * (direct ? direct.t : reach)];
    const points = [muzzle, end];
    if (direct) {
      const hit = new Set([direct.mob]);
      let from = direct.mob;
      game.damageMob(direct.mob, g.damage, eye, 3);
      for (let k = 0; k < g.chain; k++) {
        const next = game.mobs.near(from.centre, ARC_JUMP).filter(m => !hit.has(m))[0];
        if (!next) break;
        hit.add(next); points.push(next.centre); game.damageMob(next, g.damage * 0.7, from.centre, 2); from = next;
      }
    } else if (block) {
      game.particles.burst(end, [1, 0.9, 0.5], 8, 3, 0.07, 0.4, 3);
      if (block.id === ID.glass || blocks[block.id].key === "copper_block") game.sim.notify(block.x, block.y, block.z);
    }
    this.addArc(points);
  }

  /** Command. Draws a jagged glowing line through points for a moment. */
  addArc(points) {
    const verts = [];
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1], n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 2));
      for (let s = 0; s <= n; s++) {
        const t = s / n, j = s === 0 || s === n ? 0 : 0.18;
        verts.push(a[0] + (b[0] - a[0]) * t + (Math.random() - 0.5) * j, a[1] + (b[1] - a[1]) * t + (Math.random() - 0.5) * j, a[2] + (b[2] - a[2]) * t + (Math.random() - 0.5) * j);
        if (s > 0 && s < n) verts.push(...verts.slice(-3));
        else if (s === 0 && i > 0) { /* joint */ }
      }
    }
    const geo = new THREE.BufferGeometry();
    // segments: duplicate inner vertices so LineSegments connects consecutive points
    const pts = [];
    const flat = verts;
    for (let i = 0; i + 5 < flat.length; i += 3) { pts.push(flat[i], flat[i + 1], flat[i + 2], flat[i + 3], flat[i + 4], flat[i + 5]); }
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    const line = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({color: "#ffe27a", depthTest: false}));
    line.renderOrder = 5; line.frustumCulled = false;
    this.group.add(line);
    this.arcs.push({line, t: ARC_TIME});
  }

  /** Command. Moves projectiles, resolves hits, ages arcs. */
  update(dt) {
    const game = this.game;
    for (const a of [...this.arcs]) {
      a.t -= dt;
      if (a.t <= 0) { this.group.remove(a.line); a.line.geometry.dispose(); a.line.material.dispose(); this.arcs.splice(this.arcs.indexOf(a), 1); }
    }
    for (const p of [...this.list]) {
      p.age += dt;
      const from = [...p.pos]; // where it was last frame: the streak starts here
      if (p.extra?.fuse !== undefined && p.age >= p.extra.fuse) { p.extra.onFuse(p.pos); this.remove(p); continue; }
      p.vel[1] -= p.gravity * dt;
      const speed = Math.hypot(...p.vel), steps = Math.max(1, Math.ceil(speed * dt / SHOT_SUBSTEP)), h = dt / steps;
      let dead = p.age > LIFETIME;
      let bounced = false;
      for (let s = 0; s < steps && !dead && !bounced; s++) {
        if (speed === 0) break; // a fused projectile at rest: nothing to trace until the fuse is out
        const dir = p.vel.map(v => v / (speed || 1)), step = speed * h;
        const block = game.rayShot(p.pos, dir, step);
        if (game.portals.carryShot(p, dir, step, block ? block.t : step)) continue; // through an open portal (portals.js)
        const mobHit = p.owner === "player" ? game.mobs.rayHit(p.pos, dir, block ? Math.min(step, block.t) : step) : null;
        const playerHit = p.owner === "mob" || p.owner === "ghost" ? this.hitsPlayer(p.pos, dir, block ? Math.min(step, block.t) : step) : false;
        if (mobHit && !p.hits.has(mobHit.mob.id)) {
          p.hits.add(mobHit.mob.id);
          if (p.extra?.onMob) p.extra.onMob(mobHit.mob, p);
          else {
            game.damageMob(mobHit.mob, p.damage, p.pos, 3.5);
            if (p.extra?.freeze) mobHit.mob.stunned = 0;
            game.sound("hit_marker", p.pos[0], p.pos[1], p.pos[2], {volume: 0.5});
          }
          if (p.extra?.blast) { this.impact(p, p.pos.map((v, i) => v + dir[i] * mobHit.t)); dead = true; }
          else if (p.pierce-- <= 0) dead = true;
        } else if (playerHit && p.extra?.blast && !p.extra?.onPlayer) {
          this.impact(p, p.pos); // a shell that reaches you blows where you stand
          dead = true;
        } else if (playerHit && p.extra?.onPlayer) {
          p.extra.onPlayer(p.pos);
          dead = true;
        } else if (playerHit) {
          game.hurtPlayer(p.damage, p.pos[0], p.pos[2], 2, p.by ?? p.look); // by: the creature kind that fired it (death card)
          if (p.look === "spore" || p.look === "web_spit" || p.look === "haze_spore") game.player.speedBoost = -0.4, game.slowTimer = 3;
          if (p.look === "haze_spore") game.spores?.dazeFor(DAZE_BALL); // the spores make the head swim (deep/biomes/spore_watch.js)
          dead = true;
        } else if (block && p.extra?.fuse !== undefined) {
          bounceFused(p, p.pos.map((v, i) => v + dir[i] * block.t), [block.nx, block.ny, block.nz]);
          bounced = true;
        } else if (block) {
          const at = p.pos.map((v, i) => v + dir[i] * block.t);
          if (block.asm && !p.extra?.blast) game.hitAssembly(block, p.damage, at, p.owner); // a bolt or a bullet on a vehicle's hull or glass (vehicles/armor.js)
          this.impact(p, at, block);
          dead = true;
        } else { for (let i = 0; i < 3; i++) p.pos[i] += dir[i] * step; }
      }
      if (dead) { this.remove(p); continue; }
      p.mesh.position.set(...p.pos);
      const look = LOOKS[p.look];
      if (!sweepMesh(p.mesh, from, p.pos, look.long ?? look.size, game.settings.fxStreaks) && look.long) p.mesh.lookAt(p.pos[0] + p.vel[0], p.pos[1] + p.vel[1], p.pos[2] + p.vel[2]);
      if (p.extra?.fizz && Math.random() < dt * 14) game.particles.add(p.pos, [(Math.random() - 0.5) * 0.8, 0.8, (Math.random() - 0.5) * 0.8], p.extra.fizz, 0.06, 0.4, 2);
      if (LOOKS[p.look].light === undefined && p.look !== "pebble" && LOOKS[p.look].trail !== false && Math.random() < dt * 20) game.particles.add(p.pos, [0, 0, 0], [0.8, 0.7, 0.9], 0.05, 0.3, 0);
      else if (p.look === "shell" || p.look === "frost") game.particles.add(p.pos, [(Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5], p.look === "shell" ? [1, 0.6, 0.2] : [0.7, 0.9, 1], 0.07, 0.35, 0);
    }
  }

  /** Query. Whether a short ray segment passes through the body box of a player it may hit: a creative or spectator player is not a target, a shot flies through. */
  hitsPlayer(pos, dir, len) {
    if (!isTargetable(this.game.player)) return false;
    const b = this.game.player.body, h = b.w / 2;
    for (let t = 0; t <= len; t += 0.25) {
      const x = pos[0] + dir[0] * t, y = pos[1] + dir[1] * t, z = pos[2] + dir[2] * t;
      if (x > b.x - h && x < b.x + h && y > b.y && y < b.y + b.h && z > b.z - h && z < b.z + h) return true;
    }
    return false;
  }

  /** Command. A projectile ends on a block or a target: chips, blast, frost. */
  impact(p, at, block) {
    const game = this.game;
    if (p.extra?.onBlock) { p.extra.onBlock(at, block); return; }
    if (p.extra?.blast) { game.explode(at[0], at[1], at[2], p.extra.blast, {owner: p.owner === "mob" ? "mob" : "player", damage: p.damage}); return; }
    if (p.extra?.stick && block) {
      const x = Math.floor(at[0] + block.nx * 0.5), y = Math.floor(at[1] + block.ny * 0.5), z = Math.floor(at[2] + block.nz * 0.5);
      if (game.world.getBlock(x, y, z) === 0 && game.world.getBlock(x, y - 1, z) > 0) game.sim.set(x, y, z, ID.flare);
      else game.drop("glow_stick", 1, at[0], at[1], at[2]);
      return;
    }
    if (p.extra?.freeze) this.freezeAround(at);
    game.particles.burst(at, p.look === "frost" ? [0.8, 0.95, 1] : p.look === "spore" ? [0.6, 0.35, 0.8] : [0.85, 0.85, 0.85], p.look === "popper" ? 3 : 6, 2, 0.07, 0.4, 8);
    if (block) { game.sound(`dig_${soundOf(block.id)}`, at[0], at[1], at[2], {volume: 0.4}); game.dentBlock(block); }
  }

  /** Command. Frost cells turn water around the impact into ice and snow-dust lava into basalt. */
  freezeAround(at) {
    const game = this.game, cx = Math.floor(at[0]), cy = Math.floor(at[1]), cz = Math.floor(at[2]);
    for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const id = game.world.getBlock(cx + dx, cy + dy, cz + dz);
      if (id > 0 && blocks[id].liquid === "water") game.sim.set(cx + dx, cy + dy, cz + dz, ID.ice);
      else if (id > 0 && blocks[id].liquid === "lava") game.sim.set(cx + dx, cy + dy, cz + dz, ID.basalt);
    }
  }

  /** Command. Removes a projectile. */
  remove(p) { this.group.remove(p.mesh); this.list.splice(this.list.indexOf(p), 1); }

  /** Query. Lights of glowing projectiles for the dynamic light list. */
  lights() { return this.list.filter(p => LOOKS[p.look].light).map(p => [p.pos[0], p.pos[1], p.pos[2], LOOKS[p.look].light]); }

  /** Command. Clears everything (leaving a world). */
  clear() { for (const p of [...this.list]) this.remove(p); for (const a of [...this.arcs]) a.t = 0; }
}

const SOUND_MATERIAL = new Map();
/**
 * Query (fills a cache). Sound material of a block id: its `sound`, refined by its key (ice, brick, clay, mushroom) and with liquids split
 * into water and lava (sfx/materials.js `materialOfDef`). Every result has the six effects `dig_`, `break_`, `place_`, `step_`, `land_`, `hit_`.
 * @example soundOf(ID.stone) // "stone"
 * @example soundOf(ID.ice) // "ice"
 */
export const soundOf = id => {
  let m = SOUND_MATERIAL.get(id);
  if (m === undefined) SOUND_MATERIAL.set(id, m = materialOfDef(blocks[id]));
  return m;
};

/**
 * Command. What a blast looks and feels like, without any damage or block change: the white flash, the shake of the view (fading with the distance
 * to the player), fire and smoke. `explodeAt` does it for a blast made here; the other players run it for a blast made on their screen (net/sync.js).
 *
 * @param {object} game - needs particles, player, shakeView, flash fields
 * @param {number} x @param {number} y @param {number} z - centre
 * @param {number} radius - blocks
 */
export function blastLook(game, x, y, z, radius) {
  game.flash = 0.35; game.flashAt = [x, y, z]; game.flashRadius = radius * 5;
  game.shakeView(1 - Math.min(1, Math.hypot(game.player.body.x - x, game.player.body.y - y, game.player.body.z - z) / (radius * BLAST_SHAKE_RANGE))); // a nearby blast shakes the view
  game.fx?.reactive.blast(x, y, z, radius); // leaves and dust nearby are thrown outward (effects/reactive.js)
  game.particles.burst([x, y, z], [1, 0.75, 0.3], 40, radius * 2.2, 0.18, 0.7, 4);
  game.particles.burst([x, y, z], [0.35, 0.33, 0.32], 26, radius * 1.4, 0.3, 1.2, -0.5);
}

/**
 * Command. Blows a sphere of blocks out of the world, throws drops, damages creatures and the player, chains kegs.
 *
 * @param {object} game - needs world, sim, mobs, player, particles, sound(), drop(), damageMob(), hurtPlayer()
 * @param {number} x @param {number} y @param {number} z - centre
 * @param {number} radius - blocks
 * @param {{owner?: string, damage?: number}} [o]
 */
export function explodeAt(game, x, y, z, radius, o = {}) {
  const r2 = radius * radius, kegs = [];
  const reach = Math.ceil(radius);
  game.sound(radius >= 3 ? "explosion" : "explosion_small", x, y, z);
  blastLook(game, x, y, z, radius);
  game.net?.online?.shared?.fx.blast(x, y, z, radius); // the other players see it too (net/sync.js)
  for (let dy = -reach; dy <= reach; dy++) for (let dz = -reach; dz <= reach; dz++) for (let dx = -reach; dx <= reach; dx++) {
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > r2) continue;
    const bx = Math.floor(x) + dx, by = Math.floor(y) + dy, bz = Math.floor(z) + dz;
    const id = game.world.getBlock(bx, by, bz);
    if (id <= 0 || id === ID.bedrock) continue;
    const def = blocks[id];
    if (def.liquid) continue;
    // softer blocks go more easily; the edge of the sphere is ragged
    const edge = Math.sqrt(d2) / radius;
    if (def.hardness > 5 || (edge > 0.7 && Math.random() < (edge - 0.7) * 2.2)) continue;
    if (def.explosive) { kegs.push([bx, by, bz, def.explosive]); game.sim.set(bx, by, bz, 0); continue; }
    if (def.container) game.spillCrate(bx, by, bz);
    if (Math.random() < BLAST_DROP_CHANCE && def.drop !== null) game.dropBlock(bx, by, bz, id);
    game.sim.set(bx, by, bz, 0);
  }
  // creatures
  for (const m of game.mobs.near([x, y, z], radius * 2)) {
    const d = Math.hypot(m.body.x - x, m.body.y + m.body.h / 2 - y, m.body.z - z);
    const share = 1 - (1 - BLAST_EDGE_DAMAGE) * Math.min(1, d / (radius * 2));
    game.damageMob(m, (o.damage ?? 8) * share + 4, [x, y, z], 9, "blast");
  }
  // the player
  const p = game.player, pd = Math.hypot(p.body.x - x, p.body.y + 0.9 - y, p.body.z - z);
  if (pd < radius * 2.4 && isTargetable(p)) { // a creative or spectator player is neither hurt nor thrown by a blast
    const share = 1 - Math.min(1, pd / (radius * 2.4));
    const dx = p.body.x - x, dz = p.body.z - z, hl = Math.hypot(dx, dz) || 1;
    p.push(dx / hl * BLAST_PUSH * share * 0.6, (p.body.y + 0.9 - y) / (pd || 1) * BLAST_PUSH * share * 0.5 + 3 * share, dz / hl * BLAST_PUSH * share * 0.6);
    if (o.owner !== "self-safe") game.hurtPlayer(BLAST_PLAYER_DAMAGE * share * (o.owner === "player" ? 0.5 : 1) * (game.military?.vehicles.blastCover() ?? 1), x, z, 0, "blast"); // armour round the driver of a vehicle takes most of it
  }
  for (const [kx, ky, kz, kr] of kegs) setTimeout(() => explodeAt(game, kx + 0.5, ky + 0.5, kz + 0.5, kr, o), 90 + Math.random() * 160);
}

void GUNS;
