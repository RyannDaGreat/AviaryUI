/**
 * The bestiary's shared kit: entries for the enemy plug-in table (enemies/index.js), models whose static parts are merged into shared
 * geometry, and the behaviours most kinds are built from (grazer, guardian, flier, swimmer, resident). An AI step receives the `a` of
 * mobs.js `think` ({mobs, m, dt, ctx, dist, toP, water, walk, wanderHome, flee, idleSound, face}) and ends with kit `drive` (returns true).
 *
 * Models: a kind's model is a list of parts (enemies/kit.js `blk`, `limb`, `stalk`). A part marked `deco` never moves against its parent;
 * `bake` merges it into the parent's box (one geometry, one draw call), and every geometry is cached per kind and look and shared by every
 * copy (mobs.js leaves geometry marked `userData.shared` alone when a creature goes away).
 */
import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {shadedBox, isWaterId, DECAL} from "../animals.js";
import {clamp} from "../noise.js";
import {part, blk, limb, stalk, go, warn, steer, drive, wander, heading, hover, touching, hurtPlayer, say, puff, shootAtPlayer, angleDiff, offView, hopTo} from "../enemies/kit.js";
import {buddyOf} from "./schema.js";
import {flatten} from "../skins/flatdetail.js";
import {settled} from "../alive/drives.js";

export {DECAL, part, blk, limb, stalk, go, warn, steer, drive, wander, heading, hover, touching, hurtPlayer, say, puff, shootAtPlayer, angleDiff, offView, hopTo};

/** Beyond this distance (blocks) a calm creature thinks only every FAR_EVERY-th step (it stands still between), so herds far away cost little. */
export const FAR_THINK = 36, FAR_EVERY = 4;
/** Health and damage gain per danger step of the spot above a kind's own least danger (bestiary/zones.js). */
export const DANGER_GAIN = 0.25;
/** A creature that strays farther than this from its leash point (blocks beyond its `leash`) is put back on it (it fell off a cliff, was knocked away). */
const LEASH_SNAP = 24;

/* ---------- models ---------- */

/** Pure function. A static decoration part: merged into its parent's box. @example deco("eye", "head", [0.1, 0.1, 0.1], [0, 0, 0], "#000").deco // true */
export const deco = (name, parent, size, at, hex, o = {}) => blk(name, parent, size, at, hex, {...o, deco: true});
/** Pure function. A part that runs backward (+z) from its pivot: tails. @example tail("t", "body", [0.1, 0.1, 1], [0, 0, 0.5], "#000").offset // [0, 0, 0.5] */
export const tail = (name, parent, size, at, hex, o = {}) => part(name, parent, size, at, [0, 0, size[2] / 2], hex, o);
/** Pure function. A pair of mirrored decorations (the left one gets -x). @example pair("ear", "head", [0.1, 0.1, 0.1], [0.2, 0, 0], "#000").map(p => p.name) // ["earL", "earR"] */
export const pair = (name, parent, size, [x, y, z], hex, o) => [deco(`${name}L`, parent, size, [-x, y, z], hex, o), deco(`${name}R`, parent, size, [x, y, z], hex, o)];
/** Pure function. Two eyes on a head with a white glint above each. @example eyes("head", 0.1, 0, -0.1).length // 4 */
export const eyes = (parent, x, y, z, s = 0.05, hex = "#141210") => [...pair("eye", parent, [s, s * 1.2, s], [x, y, z], hex), ...pair("glint", parent, [s * 0.5, s * 0.5, s * 0.4], [x, y + s * 0.35, z - s * 0.4], "#f4f0e8")];
/** Pure function. The same eyes as `eyes`, authored as flat markings (DECAL): painted on the head, no boxes. @example flatEyes("head", 0.1, 0, -0.1).every(p => p.decal) // true */
export const flatEyes = (parent, x, y, z, s = 0.05, hex = "#141210") => [...pair("eye", parent, [s, s * 1.2, s], [x, y, z], hex, DECAL), ...pair("glint", parent, [s * 0.5, s * 0.5, s * 0.4], [x, y + s * 0.35, z - s * 0.4], "#f4f0e8", DECAL)];
/** Pure function. The four legs of a walker: make(name, side x, side z) for each, where side z -1 is the front. @example legs4((n, sx, sz) => n + sx + sz)[0] // "legFL-1-1" */
export const legs4 = make => [["legFL", -1, -1], ["legFR", 1, -1], ["legBL", -1, 1], ["legBR", 1, 1]].map(([n, sx, sz]) => make(n, sx, sz));
/** Pure function. Four hanging leg boxes under a body: `w` and `d` half the spread in x and z, `y` the hip height on the body. @example legBoxes("body", 0.2, 0.3, -0.1, [0.1, 0.3, 0.1], "#000")[3].pivot // [0.2, -0.1, 0.3] */
export const legBoxes = (parent, w, d, y, size, hex) => legs4((n, sx, sz) => limb(n, parent, size, [sx * w, y, sz * d], hex));
/** Command. Diagonal walk: front left with back right. */
export const trot = (set, s) => { set("legFL", s); set("legBR", s); set("legFR", -s); set("legBL", -s); };
/** Command. Pacing walk (giraffes, camels): both legs of a side together. */
export const pace = (set, s) => { set("legFL", s); set("legBL", s); set("legFR", -s); set("legBR", -s); };
/** Pure function. A walk swing from the mob's walk phase, growing with speed up to `max`. @example stride({phase: 0, speedNow: 0}, 0.5, 0.2) // 0 */
export const stride = (m, rate, gain, max = 0.7) => Math.sin(m.phase * rate) * clamp(m.speedNow * gain, 0, max);

/** Shared geometry of plain boxes, by size, colour and shading. */
const BOXES = new Map();
/** Merged geometry by kind, look key and part name. */
const MERGED = new Map();

/**
 * Query (cached). A shared box geometry.
 * @param {number[]} size @param {string} hex @param {boolean} glow - glowing parts bake the face shading (unlit material)
 * @returns {THREE.BufferGeometry}
 */
function sharedBox(size, hex, glow) {
  const key = `${size.join(",")}|${hex}|${glow ? 1 : 0}`;
  if (!BOXES.has(key)) { const g = shadedBox(size, hex, glow); g.userData.shared = true; BOXES.set(key, g); }
  return BOXES.get(key);
}

const tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(0, 0, 0, "XYZ"), ONE = new THREE.Vector3(1, 1, 1);

/** Pure function. The matrix of a part's node (pivot, rest rotation) relative to its parent node. */
const nodeMatrix = p => new THREE.Matrix4().compose(new THREE.Vector3(...p.pivot), tmpQ.setFromEuler(tmpE.set(...(p.rot ?? [0, 0, 0]))), ONE);

/**
 * Query (cached). Folds every `deco` part into the nearest moving ancestor's box: the returned parts carry `geometry` (shared), and the
 * decorations are gone from the list. A glowing decoration, or one on a glowing part, stays a part of its own (it needs the bright material).
 * Flat markings (an eye box, a spot box: skins/flatdetail.js) are not folded in as boxes but painted: they are gone from the list too, and the parts they
 * sat on carry `boxDecals` (per box of their geometry, the host's own first, then each folded decoration's) for the skin painter.
 *
 * @param {string} kind
 * @param {string} lookKey - one key per look of the kind (geometry is cached under it)
 * @param {object[]} parts - parent first
 * @returns {object[]}
 */
export function bake(kind, lookKey, source) {
  const parts = flatten(source);
  const byName = new Map(parts.map(p => [p.name, p]));
  const lit = p => (p.deco || p.flat) && !p.glow && byName.has(p.parent);
  /** The moving ancestor of a decoration (through decorations above it), or null when the chain ends at a glowing part. Children hang on nodes, not boxes. */
  const hostOf = p => { let q = byName.get(p.parent); while (lit(q)) q = byName.get(q.parent); return q.glow ? null : q; };
  /** Matrix from a decoration's box to its host's box: up through the nodes of the decorations, then back by the host's box offset. */
  const toHost = (p, host) => {
    let m = new THREE.Matrix4().makeTranslation(...p.offset), q = p;
    for (;;) { m = nodeMatrix(q).multiply(m); const up = byName.get(q.parent); if (up === host) break; q = up; }
    return new THREE.Matrix4().makeTranslation(...host.offset.map(v => -v)).multiply(m);
  };
  const extra = new Map(), folded = new Set();
  for (const p of parts) {
    if (!lit(p)) continue;
    const host = hostOf(p);
    if (!host) continue; // on a glowing host: stays its own part
    folded.add(p.name);
    if (p.flat) continue; // painted on its host (skins/flatdetail.js), no box
    if (!extra.has(host.name)) extra.set(host.name, []);
    extra.get(host.name).push({p, m: toHost(p, host)});
  }
  for (const p of parts) if (!folded.has(p.name) && folded.has(p.parent)) throw new Error(`bestiary: ${kind}.${p.name} moves but hangs on the decoration ${p.parent}`);
  const baked = parts.filter(p => !folded.has(p.name)).map(p => {
    const adds = extra.get(p.name), boxDecals = [p.decals ?? [], ...(adds ?? []).map(({p: d}) => d.decals ?? [])];
    const painted = boxDecals.some(list => list.length) ? {boxDecals, decalKey: JSON.stringify(boxDecals)} : {};
    if (!adds) return {...p, ...painted, geometry: sharedBox(p.size, p.hex, !!p.glow)};
    const key = `${kind}|${lookKey}|${p.name}`;
    if (!MERGED.has(key)) {
      const geos = [shadedBox(p.size, p.hex, false), ...adds.map(({p: d, m}) => shadedBox(d.size, d.hex, false).applyMatrix4(m))];
      const g = mergeGeometries(geos);
      if (!g) throw new Error(`bestiary: could not merge the parts of ${kind}.${p.name}`);
      g.userData.shared = true;
      for (const x of geos) x.dispose();
      MERGED.set(key, g);
    }
    return {...p, ...painted, geometry: MERGED.get(key)};
  });
  baked.flattened = true; // mobs.js buildModel must not flatten it again: its decorations are gone and its flat parts are already in `boxDecals`
  return baked;
}

/** Query. How many shared geometries exist (for the memory report). */
export const sharedGeometryCount = () => BOXES.size + MERGED.size;

/** Brightness step of glowing parts: levels are rounded to it, so the cache holds one material per step, not one per frame. */
const GLOW_STEP = 0.05;
/** Shared unlit materials of glowing parts, by brightness level. */
const GLOW_MATS = new Map();

/**
 * Command. Sets how bright the glowing parts of a creature are (1 = as built; above 1 brighter): swaps their material for a shared one of
 * that level. mobs.js resets the creature's own `bright` material colour each frame after the animation, so a colour change there would not hold.
 * @param {object} m - the mob @param {number} k - brightness
 */
export function glowLevel(m, k) {
  const level = Math.round(k / GLOW_STEP) * GLOW_STEP;
  if (!GLOW_MATS.has(level)) { const mat = new THREE.MeshBasicMaterial({vertexColors: true}); mat.color.setScalar(level); GLOW_MATS.set(level, mat); }
  if (!m.bst.glowMeshes) { m.bst.glowMeshes = []; m.model.group.traverse(o => { if (o.material === m.model.bright) m.bst.glowMeshes.push(o); }); }
  for (const mesh of m.bst.glowMeshes) mesh.material = GLOW_MATS.get(level);
}

/* ---------- entries ---------- */

/**
 * Pure function. An enemy plug-in entry (enemies/index.js) for a bestiary kind: the model is baked, the AI gets the far-think throttle and
 * the leash, and the definition gets its Buddy record checked.
 *
 * @param {string} kind
 * @param {object} o
 * @param {object} o.def - mobs.js kind definition (name, size, health, speed, cap, drops, snd, buddy, ...) plus `danger` (least zone rating, default 0) and `leash` (blocks from home)
 * @param {(variant: object) => object[]} o.model - parts, parent first
 * @param {(a: object) => boolean} o.ai - one AI step; ends with `drive`
 * @param {(m: object, pose: object) => void} [o.anim]
 * @param {(hue?: string) => object} [o.variant] - a look {hue, ...}; hue is saved and given back
 * @param {Function} [o.hurt] @param {Function} [o.death] @param {(m: object) => void} [o.tint] - sets the body colour each frame (enemies/index.js `enemyTint`)
 * @returns {object}
 */
export function entry(kind, {def, model, ai, anim, variant, hurt, death, tint}) {
  const full = {cap: 6, danger: 0, ...def};
  buddyOf(kind, full); // throws when the record is wrong
  return {
    def: full, variant, hurt, tint,
    death: (mobs, m) => { bonusDrops(mobs, m); death?.(mobs, m); },
    anim: anim && ((m, pose) => { m.bst ??= {}; anim(m, pose); }),
    raw: v => model(v ?? {}), // the parts before `bake` folds the decorations in (tests/flat_detail.mjs reads them)
    model: v => bake(kind, `${v?.hue ?? "-"}${v?.sex ? `|${v.sex}` : ""}${v?.young ? "|young" : ""}`, model(v ?? {})), // the cache key holds all that changes the parts: look, sex, and a young one (it grows up in place, farm/flock.js)
    ai: a => {
      const {m, mobs} = a, b = m.body;
      m.bst ??= {}; // the bestiary's own state of the creature (mobs.js sets the field to null: every creature keeps one shape)
      if (full.leash && m.home && Math.hypot(b.x - m.home[0], b.z - m.home[1]) > full.leash + LEASH_SNAP) { b.x = m.home[0]; b.z = m.home[1]; b.vx = b.vz = 0; }
      if (a.dist > FAR_THINK && calm(m) && (b.onGround || full.fly || full.swim)) {
        m.bst.farTick = ((m.bst.farTick ?? 0) + 1) % FAR_EVERY;
        if (m.bst.farTick) { m.speedNow = 0; return true; }
      }
      return ai(a);
    },
  };
}

/**
 * Pure function. How many extra rolls of its drops a creature gets: one per danger step its spot was above its own least rating
 * (spawner.js gave it `power` 1 + DANGER_GAIN per step), so harder places pay more.
 * @param {number} pow - bestiary/spawner.js `powerIn`
 * @returns {number}
 * @example bonusRolls(1) // 0
 * @example bonusRolls(1.5) // 2 (two steps rougher than its home rating)
 */
export const bonusRolls = pow => Math.round((pow - 1) / DANGER_GAIN);

/** Command. Drops a creature's loot again once per bonus roll (mobs.js `kill` already dropped the first). */
function bonusDrops(mobs, m) {
  const b = m.body;
  for (let i = 0; i < bonusRolls(power(m)); i++) for (const [key, lo, hi, chance] of m.def.drops) if (Math.random() < chance) mobs.hooks.drop(key, lo + Math.floor(Math.random() * (hi - lo + 1)), b.x, b.y + 0.4, b.z);
}

/** Pure function. Whether a creature is at rest enough to think less often when far: not a friend (it follows you), not alert, not provoked, not attacking. */
const calm = m => !m.friend && !m.bst?.squad && !(m.provoked > 0) && !(m.tell > 0) && (m.state === "idle" || m.state === "walk" || m.state === "graze" || m.state === "rest");

/** Pure function. The damage multiplier a spawn gave a creature (bestiary/spawner.js `power`), 1 when none. @example power({bst: null}) // 1 */
export const power = m => m.bst?.power ?? 1;

/* ---------- behaviours ---------- */

/** Herd: a member wanders round the middle of its herd; mates within this many blocks count. */
const HERD_RADIUS = 14;
/** Player speed (blocks per second) under which an approach does not scare a shy animal; flee time (s) after a scare. */
const STILL = 1.2, FLEE_TIME = 4;
/** A grazer this close (blocks) to its shelter or bed spot stops walking and waits there. */
const SPOT_NEAR = 1.2;

/** Query. Mates of the same group (spawned together) within HERD_RADIUS. */
export const mates = (a) => { const g = a.m.group === undefined ? undefined : a.mobs.groups.get(a.m.group); return g ? g.mobs.filter(o => o !== a.m && Math.hypot(o.body.x - a.m.body.x, o.body.z - a.m.body.z) < HERD_RADIUS) : []; };

/**
 * Command. A shy herd animal: grazes and wanders round its herd; runs when the player comes close fast, when a mate runs, when it is hit
 * or when a reaction row (alive/reactions.js) sees a predator. With a shelter or bed spot (alive/drives.js: rain, the dusk drink, the night)
 * it walks there and waits instead of wandering.
 * States: "graze" (head down), "walk", "flee".
 *
 * @param {object} o - {shy: blocks a fast approach scares from, roam: blocks round the herd, stroll: walk speed, run: flee speed, rest: [min, extra] s, zigzag: flee weave 0..1}
 */
export function grazer(a, o) {
  const {m, dt, ctx} = a, b = m.body;
  const fast = ctx.playerSpeed > STILL;
  const scared = m.fleeTimer > 0 && m.fleeFrom; // a hit, or a reaction (alive/reactions.js) to a predator, names what to run from
  if ((a.dist < o.shy && fast && !ctx.player.dead) || m.provoked > 0 || scared) m.bst.fleeT = FLEE_TIME;
  const herd = mates(a);
  if (m.bst.fleeT > 0) { for (const o2 of herd) if (!(o2.bst?.fleeT > 0)) (o2.bst ??= {}).fleeT = FLEE_TIME * 0.8; } // panic spreads through the herd
  m.bst.fleeT = Math.max(0, (m.bst.fleeT ?? 0) - dt);
  if (m.bst.fleeT > 0) {
    m.state = "flee";
    const away = scared ? heading(b.x - m.fleeFrom.x, b.z - m.fleeFrom.z) : a.toP + Math.PI;
    steer(a, away + Math.sin(m.age * 3 + m.id) * (o.zigzag ?? 0.3), o.run);
  } else {
    if (m.state === "flee") go(m, "graze", 1);
    const spot = settled(m) && m.goalSpot;
    if (spot && m.timer <= 0) { // to its shelter or bed spot, then it waits there
      const far = Math.hypot(b.x - spot[0], b.z - spot[1]) > SPOT_NEAR;
      go(m, far ? "walk" : "graze", far ? 1 : 2); m.dir = heading(spot[0] - b.x, spot[1] - b.z);
    } else if (m.timer <= 0) {
      if (m.state === "walk") go(m, "graze", o.rest[0] + Math.random() * o.rest[1]);
      else { // the middle of the herd (or its home when alone)
        const n = herd.length + 1, cx = herd.length ? herd.reduce((s, h) => s + h.body.x, b.x) / n : m.home[0], cz = herd.length ? herd.reduce((s, h) => s + h.body.z, b.z) / n : m.home[1];
        go(m, "walk", 1.5 + Math.random() * 3); m.dir = Math.hypot(b.x - cx, b.z - cz) > o.roam ? heading(cx - b.x, cz - b.z) : Math.random() * Math.PI * 2;
      }
    }
    steer(a, m.dir, m.state === "walk" ? o.stroll : 0);
    a.idleSound(o.call ?? 14);
  }
  return drive(a, {step: o.step ?? 0.6, jump: o.jump});
}

/**
 * Pure function. The heading (yaw, 0 faces -z) of a predator circling a target: sideways round it, bent inward when it is farther than `radius` and outward when nearer, so it
 * closes in on a ring and keeps going round it. A pack that circles the player looks like a pack, not like animals turning on the spot.
 *
 * @param {number} toTarget - yaw that faces the target
 * @param {number} dist - blocks to the target
 * @param {number} radius - blocks: the ring it holds
 * @param {number} side - +1 or -1: which way round
 * @param {number} [pull] - blocks of error that bend the heading fully toward or away (default 2)
 * @returns {number} yaw
 * @example circleHeading(0, 4, 4, 1).toFixed(3) // "-1.571" (on the ring, target ahead at -z: it goes sideways, to +x, for side 1)
 * @example circleHeading(0, 8, 4, 1) < 0 && circleHeading(0, 8, 4, 1) > -1.571 // true (too far: sideways and inward)
 * @example Math.abs(circleHeading(0, 1, 4, 1)) > 1.571 // true (too close: sideways and outward)
 */
export function circleHeading(toTarget, dist, radius, side, pull = 2) {
  const ux = -Math.sin(toTarget), uz = -Math.cos(toTarget), k = clamp((dist - radius) / pull, -1, 1); // u: unit vector to the target
  return heading(-side * uz + ux * k, side * ux + uz * k);
}

/**
 * Command. A neutral animal that warns, then charges: wanders (or rests) until the player comes within `warn` or hits it; then stands
 * facing the player with a tell (`alert`, `warnTime` s); if the player is still within `strike` it commits to a charge along a fixed line
 * (`charge`, it cannot steer) or a pounce (a leap at where the player stood); a hit lands once; then it rests, open to blows.
 *
 * @param {object} o - {warn, strike, warnTime, charge: {speed, time}, pounce?: {up, speed}, damage, knock, rest, roam, stroll, restIdle: [min, extra],
 *   warnSound, hitSound, lie?: true (rests lying down by day), tag?: death card name, circle?: {speed, radius} (during the warning it walks round the player on a ring
 *   instead of standing: a pack, one way round per group)}
 * @returns {boolean} true (drive)
 */
export function guardian(a, o) {
  const {m, ctx, toP} = a, b = m.body, p = ctx.player;
  const near = d => a.dist < d && !p.dead && Math.abs(p.y - b.y) < 4;
  if (m.state === "alert") {
    a.face(toP);
    if (o.circle) steer(a, circleHeading(toP, a.dist, o.circle.radius, (m.group ?? m.id) % 2 ? 1 : -1), o.circle.speed, {face: false}); else steer(a, toP, 0, {face: false});
    if (!near(o.warn * 1.3) && !(m.provoked > 0)) go(m, "idle", 1);
    else if (m.timer <= 0) {
      if (near(o.strike) || m.provoked > 0) {
        m.dir = toP;
        if (o.pounce) { b.vy = o.pounce.up; b.onGround = false; b.vx = -Math.sin(toP) * o.pounce.speed; b.vz = -Math.cos(toP) * o.pounce.speed; go(m, "pounce", 0.9); }
        else go(m, "charge", o.charge.time);
        m.bst.landed = false; say(a, o.hitSound ?? o.warnSound);
      } else go(m, "idle", 2); // you backed off: it settles
    }
  } else if (m.state === "charge" || m.state === "pounce") {
    if (m.state === "charge") steer(a, m.dir, o.charge.speed);
    if (!m.bst.landed && touching(a, b.w / 2 + 0.9, 2.2)) { m.bst.landed = true; hurtPlayer(a, o.damage * power(m), o.knock, o.tag ?? m.kind); }
    if (m.timer <= 0 || (m.state === "charge" && b.hitWall) || (m.state === "pounce" && b.onGround && m.timer < 0.6)) { go(m, "recover", o.rest); m.provoked = Math.min(m.provoked ?? 0, 2); }
  } else if (m.state === "recover") {
    steer(a, m.dir, 0);
    if (m.timer <= 0) go(m, "idle", 1);
  } else {
    if ((near(o.warn) || m.provoked > 0) && !p.dead) { go(m, "alert", o.warnTime); warn(m, o.warnTime); say(a, o.warnSound); }
    else if (o.lie && ctx.day > 0.5) { if (m.state !== "rest") go(m, "rest", 0); steer(a, 0, 0, {face: false}); a.idleSound(18); }
    else { wander(a, o.roam, o.stroll, o.restIdle ?? [2, 4]); a.idleSound(14); }
  }
  return drive(a, {step: o.step ?? 0.6, jump: m.state === "charge" ? 0 : undefined});
}

/** Query. Height of the ground under a point (the top solid block + 1), looked up at most every 0.5 s per creature. */
export function groundY(a) {
  const {m, mobs} = a, b = m.body;
  if (!(m.bst.groundAt > mobs.time - 0.5)) { m.bst.groundAt = mobs.time; m.bst.ground = mobs.world.topY(Math.floor(b.x), Math.floor(b.z)) + 1; }
  return m.bst.ground;
}

/**
 * Command. A flier: drifts round its home at a height above the ground, turning slowly; rises over obstacles.
 * @param {object} o - {height: [min, extra] above the ground, roam, speed, turn: seconds per new heading}
 */
export function flier(a, o) {
  const {m} = a, b = m.body;
  if (m.bst.alt === undefined) m.bst.alt = o.height[0] + Math.random() * o.height[1];
  if (m.timer <= 0) {
    go(m, "walk", o.turn * (0.6 + Math.random() * 0.8));
    m.dir = Math.hypot(b.x - m.home[0], b.z - m.home[1]) > o.roam ? heading(m.home[0] - b.x, m.home[1] - b.z) : m.dir + (Math.random() - 0.5) * 2;
  }
  steer(a, m.dir, o.speed, {fly: true});
  hover(a, groundY(a) + m.bst.alt + (b.hitWall ? 3 : 0), {gain: 1.5, max: 3});
  return drive(a, {gravity: 0, jump: 0});
}

/** Query. Whether the cell at a point is water. */
export const wet = (world, x, y, z) => isWaterId(world.getBlock(Math.floor(x), Math.floor(y), Math.floor(z)));

/** Blocks a swimmer keeps above the floor when it goes as deep as the floor (a stingray asks for less). */
const FLOOR_GAP = 0.3;

/**
 * Command. A swimmer: stays in water, cruises round its home at a depth range, turns back at the water's edge; out of water it flops and falls.
 * @param {object} o - {speed, roam, depth: [min, max] blocks under the surface, turn: seconds per heading, surface?: true (likes the top), floorGap?: blocks it swims above the floor when it goes that deep (default 0.3)}
 */
export function swimmer(a, o) {
  const {m, mobs} = a, b = m.body, w = mobs.world;
  if (!a.water) { // stranded: falls, flops toward the nearest water it can see ahead
    steer(a, m.dir, 0.6);
    if (b.onGround && Math.random() < a.dt * 2) { b.vy = 3; m.dir += Math.PI / 2; }
    return drive(a, {jump: 0});
  }
  if (m.timer <= 0) {
    go(m, "walk", o.turn * (0.6 + Math.random() * 0.8));
    m.dir = Math.hypot(b.x - m.home[0], b.z - m.home[1]) > o.roam ? heading(m.home[0] - b.x, m.home[1] - b.z) : m.dir + (Math.random() - 0.5) * 2.4;
    let top = Math.floor(b.y); while (top - b.y < 40 && wet(w, b.x, top + 1, b.z)) top++;
    let floor = Math.floor(b.y); while (b.y - floor < 40 && wet(w, b.x, floor - 1, b.z)) floor--;
    const d = o.depth[0] + Math.random() * (o.depth[1] - o.depth[0]);
    m.bst.swimY = Math.max(floor + (o.floorGap ?? FLOOR_GAP),Math.min(top + 1 - b.h - (o.surface ? 0 : 0.4), top + 1 - d));
  }
  const ahead = [b.x - Math.sin(m.dir) * (b.w + 0.6), b.z - Math.cos(m.dir) * (b.w + 0.6)];
  if (!wet(w, ahead[0], b.y + b.h * 0.5, ahead[1])) { m.dir += Math.PI * (0.6 + Math.random() * 0.4); m.timer = Math.min(m.timer, 1); }
  steer(a, m.dir, o.speed, {fly: true});
  hover(a, m.bst.swimY ?? b.y, {gain: 1, max: 1.5});
  return drive(a, {gravity: 0, jump: 0, drag: 0.5});
}

/** Pure function. Whether it is the hours of the day a day animal is out (the same window animals.js uses). @example dayHours(0.2) // true */
export const dayHours = t => t < 0.45 || t > 0.98;

/**
 * Command. A tell then a projectile at the player: starts a wind-up of `wind` s (the model's `tell` blinks), then fires.
 * Call each step while the creature wants to shoot; returns true while busy (winding up).
 * @param {object} o - {wind, every: s between shots, look, speed, damage, gravity, sound, from: share of height}
 */
export function volley(a, o) {
  const {m} = a, b = m.body;
  m.bst.shotT = Math.max(0, (m.bst.shotT ?? 0) - a.dt);
  if (m.bst.winding > 0) {
    m.bst.winding -= a.dt;
    if (m.bst.winding <= 0) { shootAtPlayer(a, {from: [b.x, b.y + b.h * (o.from ?? 0.7), b.z], speed: o.speed, damage: o.damage * power(m), look: o.look, gravity: o.gravity ?? 9}); say(a, o.sound); m.bst.shotT = o.every; }
    return true;
  }
  if (m.bst.shotT <= 0) { m.bst.winding = o.wind; warn(m, o.wind); say(a, o.windSound ?? o.sound, 0.6); return true; }
  return false;
}
