/**
 * Hazards of creatures: one shared step for every kind (owner msg 316: "can mobs drown, get hit by lava, and fall off cliffs? They should be able to die the same way as we die").
 * A creature has the player's air supply (`PLAYER.maxBreath` seconds, then `DROWN_DAMAGE` every `DROWN_PERIOD`), burns in lava and fire blocks (a burning state that water puts out),
 * is pricked by thorn and spike blocks, suffocates inside solid blocks, falls (mobfall.js) and is lost under the world floor. Who is spared and why is the one table `IMMUNITY`.
 * Creatures also keep away from what would hurt them when they walk of their own will (`safeSpeed`); a knock or a push still sends them in.
 * A tamed companion never dies of a hazard: it goes down hurt instead (decision D4: "needs a vet"), see `harm`.
 */
import {blocks} from "./blocks.js";
import {PLAYER, ENV_DAMAGE_PERIOD, VOID_DEPTH, DROWN_DAMAGE, DROWN_PERIOD, gravityOf} from "./player.js";
import {fallDamage} from "./mobfall.js";
import {goesDown} from "./pets/rules.js";

/** Seconds a creature burns after the fire or lava left it, and health lost per second burning (no player counterpart: the player has no burning state). */
export const FIRE_SECONDS = 4, FIRE_DPS = 2;
/** Health per second lost inside a solid block, a water creature out of water, and a slag mite in water. */
export const SUFFOCATE_DPS = 2, DRY_DPS = 1, SOAK_DPS = 3;
/** Kinds that water hurts (their health per second in water is the value). */
const SOAKED = {mite: SOAK_DPS};
/** Air a creature breathes back per second above water (the player's rate: player.js `survival`). */
const AIR_REFILL = 6;
/** Seconds a creature stays red after a hurt (mobs.js FLASH_TIME is this value). */
export const HURT_FLASH = 0.22;
/** Seconds between the hurt cries and between bubble puffs while a hazard goes on. */
const CRY_GAP = 0.8, BUBBLE_GAP = 0.7, BUBBLE_GAP_LOW = 0.25;
/** Below this many seconds of air a creature shows bubbles fast. */
const AIR_LOW = 5;
/** How far ahead of its body (blocks) a walking creature looks for a hazard, and how close a hostile must be (blocks) to charge without looking. */
const LOOK_AHEAD = 0.6, BLIND_CHASE = 6;
/** Seconds a pet stays down, and the share of its health it wakes with. */
const DOWN_SECONDS = 30, DOWN_WAKE = 0.5;
/** Seconds between two death messages (a flood of creatures must not flood the chat), and the distance (blocks) of the player within which an ordinary creature's death is told. */
const MESSAGE_GAP = 1.5, MESSAGE_RANGE = 16;
const FLAME = [1, 0.55, 0.15], BUBBLE = [0.78, 0.9, 1];

/** Creatures with no lungs, by reason (a name here that is not a creature kind is a test failure). */
const UNDEAD = new Set(["skeleton", "necromancer", "bone_warden", "vampire_thrall", "vampire", "vampire_lord", "drowned_archivist", "drowned_bishop", "drowned_matron"]);
const CONSTRUCT = new Set(["hollowarmor", "stone_guardian", "salt_golem", "prism_golem", "frost_hulk", "cinder_colossus", "slagheart", "heartwood_warden", "moss_colossus", "forge_warden",
  "temple_guardian", "brass_sentry", "clockwork_warden", "geodebrute", "geodeheart", "cragling", "crust_crawler", "cheesebot", "wardrone", "rib_warden", "ore_maw", "prismeye", "buddy_dummy",
  "dinoegg", "fr_drone", "fr_truck", "fr_tank", "fr_apc", "fr_tankace", "fr_coastgun", "fr_atgun", "fr_strider", "fr_flak", "fr_colossus"]);
const SPIRIT = new Set(["cellghost", "ash_wraith", "frost_wisp", "dustwisp", "cn_wisp", "sporedrifter", "glintswarm", "pagefly", "voidjelly", "fire_elemental", "spk_faceless", "spk_grin", "spk_hound", "spk_pipe", "spk_greeter"]);
const BURROWERS = new Set(["dune_worm", "delver_worm"]);
const HANGERS = new Set(["glowworm_queen", "thread_spider", "fr_gateswitch"]);
/** Water creatures that the bestiary marks only `swim` but that live in the water like a fish. */
const GILLED = new Set(["trout", "ammonite", "rillfin"]);

/** Pure function. Whether a kind breathes water (it suffocates on land, never drowns). @example hasGills("fish", {water: true}) // true  @example hasGills("trout", {swim: true}) // true  @example hasGills("cow", {}) // false */
export const hasGills = (kind, def) => !!def.water || GILLED.has(kind);

/**
 * THE table of who is spared which hazard, and why. A creature takes every hazard unless a row here matches it. Hazards: "drown", "fire" (lava, fire blocks, burning), "fall", "suffocate" (inside solid blocks).
 * (Void death, thorn and spike blocks, a water creature's dry death and a mite's water death have no exceptions or follow from the creature itself.)
 * @type {{hazard: string, reason: string, has: (kind: string, def: object) => boolean}[]}
 */
export const IMMUNITY = [
  {hazard: "fire", reason: "fireproof: made of fire or at home in lava", has: (k, d) => !!d.fireproof},
  {hazard: "drown", reason: "has gills: lives in water, suffocates on land instead", has: (k, d) => hasGills(k, d)},
  {hazard: "drown", reason: "amphibious: swims and dives for its food", has: (k, d) => !!d.swim && !hasGills(k, d)},
  {hazard: "drown", reason: "undead: no breath to lose", has: (k, d) => UNDEAD.has(k) || !!d.carrier},
  {hazard: "drown", reason: "golem, statue or machine: no lungs", has: k => CONSTRUCT.has(k)},
  {hazard: "drown", reason: "spirit, wisp or being of slag: no lungs", has: k => SPIRIT.has(k)},
  {hazard: "drown", reason: "boss: its arena rules, not the water, decide the fight", has: (k, d) => !!d.boss},
  {hazard: "fall", reason: "flies: wings or fins carry it down", has: (k, d) => !!d.fly},
  {hazard: "fall", reason: "hangs on a silk thread, or is a fixture (a gate switch): held where it is", has: k => HANGERS.has(k)},
  {hazard: "suffocate", reason: "passes through blocks (a ghost, or a worm under the ground)", has: (k, d) => !!d.noclip || BURROWERS.has(k)},
];

/** Pure function. Why a kind is spared a hazard, or null when it is not. @example immuneReason("zombie", {carrier: true}, "drown") // "undead: no breath to lose"  @example immuneReason("cow", {}, "fire") // null */
export function immuneReason(kind, def, hazard) {
  for (const row of IMMUNITY) if (row.hazard === hazard && row.has(kind, def)) return row.reason;
  return null;
}

const TRAITS = new Map();
/**
 * Pure function (cached per kind). What hazards apply to a kind: {drowns, burns, falls, suffocates, gills, soak}. @example traitsOf("fish", {water: true}).gills // true  @example traitsOf("cow", {}).drowns // true
 */
export function traitsOf(kind, def) {
  let t = TRAITS.get(kind);
  if (!t) TRAITS.set(kind, t = Object.freeze({
    drowns: !immuneReason(kind, def, "drown"), burns: !immuneReason(kind, def, "fire"), falls: !immuneReason(kind, def, "fall"),
    suffocates: !immuneReason(kind, def, "suffocate"), gills: hasGills(kind, def), soak: SOAKED[kind] ?? 0,
  }));
  return t;
}

/** Blocks per second no body falls faster than (bodies.js FALL_MAX_SPEED, the clamp every body is under): a bigger change of height in one step is a teleport, not a fall. */
const TERMINAL_SPEED = 45;

/**
 * Pure function. The blocks a creature fell in one step, from the heights at its two ends (the distance, not one speed sample times the step: a step of 0.5 s holds many speeds). 0 for a rise, for the first step (no height before), and for a drop faster than TERMINAL_SPEED (a teleport).
 * @param {number|undefined} lastY - the height at the previous step @param {number} y - the height now @param {number} dt - seconds of the step
 * @returns {number}
 * @example fallenSince(10, 6, 0.5) // 4
 * @example fallenSince(10, 6, 0.01) // 0: four blocks in 10 ms is a teleport
 * @example fallenSince(undefined, 6, 0.1) // 0
 */
export function fallenSince(lastY, y, dt) {
  const drop = lastY === undefined ? 0 : lastY - y;
  return drop > 0 && drop <= TERMINAL_SPEED * dt ? drop : 0;
}

/** Pure function. A block that burns what stands in it: a flame or a fire (damages and gives light), not lava. @example isFireBlock({damage: 1, light: 14, liquid: null}) // true */
const isFireBlock = b => !!b && b.damage > 0 && b.light > 0 && !b.liquid;
const isWater = b => !!b && b.liquid === "water";
const isLava = b => !!b && b.liquid === "lava";

/** Query. The block definition at a cell, or null for air and for a column that is not loaded. */
const defAt = (world, x, y, z) => { const id = world.getBlock(x, y, z); return id > 0 ? blocks[id] : null; };

/**
 * Pure function. The safe drop (blocks) a creature will walk down of its own will: the longest fall that costs nothing.
 * @example safeDrop(1) // 3
 * @example safeDrop(0.3) // 10
 */
export const safeDrop = gravity => Math.floor(PLAYER.safeFall / gravity);

/**
 * Query. Whether stepping into the column (x, z) from height y would hurt a creature: lava or a fire or thorn block in the way, or a drop longer than the safe one.
 * Water below is a soft landing. Reads at most safeDrop + 1 cells, builds nothing.
 */
function dangerAt(world, x, y, z, burns, drop) {
  for (let d = 0; d <= drop; d++) {
    const id = world.getBlock(x, y - d, z);
    if (id < 0) return false; // not loaded: it is a wall to the physics
    if (id === 0) continue;
    const b = blocks[id];
    if (b.liquid === "lava") return burns;
    if (b.damage > 0 && !b.liquid && (burns || !isFireBlock(b))) return true;
    if (b.solid || b.liquid) return false; // ground (or a step up), or water to land in
  }
  return true; // nothing to land on within the safe drop: a cliff or the void
}

/**
 * Query. The speed a walking creature may take along heading `yaw` (0 faces -z): `speed`, or 0 when the next step would drop it off a cliff or into lava, fire or thorns.
 * A flyer, a swimmer and a creature that is not on the ground are never held back, nor is a hostile that charges at something close (it runs blind).
 *
 * @param {object} world @param {object} m - a creature @param {number} yaw @param {number} speed @param {number} targetDist - blocks to what it chases
 * @returns {number} speed or 0
 */
export function safeSpeed(world, m, yaw, speed, targetDist) {
  const b = m.body;
  if (speed <= 0 || !b.onGround || m.inHazard || m.down > 0 || m.injured) return speed;
  const t = traitsOf(m.kind, m.def);
  if (!t.falls && !t.burns) return speed;
  if (m.def.hostile && targetDist < BLIND_CHASE) return speed;
  const reach = b.w / 2 + LOOK_AHEAD, x = Math.floor(b.x - Math.sin(yaw) * reach), z = Math.floor(b.z - Math.cos(yaw) * reach);
  if (x === Math.floor(b.x) && z === Math.floor(b.z)) return speed;
  const safe = dangerAt(world, x, Math.floor(b.y + 0.05), z, t.burns, t.falls ? safeDrop(gravityOf(world)) : 0) === false;
  if (!safe) m.timer = Math.min(m.timer, 0.3); // it stops and picks another way soon
  return safe ? speed : 0;
}

/** Death messages and the sound of each cause. */
const DEATH = {
  burn: ["burned to death", "foe_hiss"], lava: ["was lost in lava", "lava_bubble"], drown: ["drowned", "splash"], fall: ["fell to its death", null],
  suffocate: ["suffocated", null], thorns: ["was pricked to death", null], void: ["fell out of the world", null], water: ["dissolved in water", "steam_hiss"],
};

/**
 * Command. Hurts a creature by a hazard. A pet (tamed companion) that would die goes down hurt instead and wakes after a rest; anything else dies (drops, sound, message).
 * Mutates health, flash and `m.down`; may remove the creature.
 *
 * @param {object} mobs @param {object} m @param {number} amount @param {string} cause - a key of DEATH
 * @returns {boolean} true when the creature is gone (or fainted: a Buddy)
 */
export function harm(mobs, m, amount, cause) {
  if (m.down > 0 || m.injured || amount <= 0) return false;
  m.health -= amount; m.flash = HURT_FLASH;
  const b = m.body, hooks = mobs.hooks;
  if (m.health > 0) {
    if (m.cueT <= 0) { m.cueT = CRY_GAP; mobs.cry(m, "hurt", amount); }
    return false;
  }
  if (goesDown(m, hooks.hardcorePets?.())) { mobs.kill(m); return false; } // decision D4: a tamed friend goes down (pets/down.js); the Hardcore pets setting lets it die
  if (isPet(m) && !m.friend) { // a mount or other owned animal: it rests a while
    m.health = 1; m.down = DOWN_SECONDS; m.fire = 0; m.lungs = PLAYER.maxBreath;
    mobs.cry(m, "hurt", 1);
    hooks.say?.(`${m.name ?? m.def.name} is hurt and needs a vet`);
    return false;
  }
  const [words, sound] = DEATH[cause];
  if (sound) hooks.sound(sound, b.x, b.y + 0.5, b.z);
  const near = mobs.ctx ? Math.hypot(b.x - mobs.ctx.player.x, b.z - mobs.ctx.player.z) <= MESSAGE_RANGE : false;
  if ((near || m.def.boss || m.shop || m.gnomeName) && mobs.time - mobs.deathNoteAt >= MESSAGE_GAP) { mobs.deathNoteAt = mobs.time; hooks.say?.(`${m.gnomeName ?? m.def.name} ${words}`); }
  m.diedOf = cause;
  mobs.kill(m);
  return true;
}

/** Command. A pet's rest: counts the seconds down, and wakes it with part of its health. */
function restPet(m, dt) {
  m.down -= dt;
  if (m.down <= 0) { m.down = 0; m.health = Math.max(1, m.def.health * DOWN_WAKE); }
}

/**
 * Command. The hazard step of one creature: air, burning, lava and fire, thorns, suffocation, the fall and the void. Called by mobs.js `think` for every creature it thinks about
 * (creatures far away are not stepped, so an idle world pays nothing). Builds nothing per call. Mutates `m.lungs`, `m.fire`, health, and the particles it shows.
 *
 * @param {object} mobs @param {object} m @param {number} dt
 * @returns {boolean} true when the creature died or fainted (the caller stops)
 */
export function hazardStep(mobs, m, dt) {
  if (m.injured) return false; // a pet that is down: pets/down.js `downStep` rests it
  if (m.down > 0) { restPet(m, dt); return false; }
  const b = m.body, w = mobs.world, hooks = mobs.hooks, t = traitsOf(m.kind, m.def);
  m.cueT -= dt;
  const x = Math.floor(b.x), z = Math.floor(b.z);
  const feet = defAt(w, x, Math.floor(b.y + 0.15), z), mid = defAt(w, x, Math.floor(b.y + b.h * 0.5), z), head = defAt(w, x, Math.floor(b.y + b.h - 0.12), z);
  const lava = isLava(feet) || isLava(mid), wet = isWater(feet) || isWater(mid), headWet = isWater(head);
  m.inHazard = false;
  if (m.fire > 0 && wet) { m.fire = 0; hooks.particles.burst([b.x, b.y + b.h * 0.5, b.z], [0.85, 0.85, 0.9], 6, 1, 0.1, 0.6, -1); hooks.sound("steam_hiss", b.x, b.y + 0.5, b.z, {volume: 0.5}); }
  // lava, flames, thorns
  if (t.burns && (lava || isFireBlock(feet) || isFireBlock(mid))) { m.fire = FIRE_SECONDS; m.inHazard = true; }
  if (lava && t.burns && harm(mobs, m, (isLava(feet) ? feet : mid).damage / ENV_DAMAGE_PERIOD * dt, "lava")) return true; // the player's lava: a block's damage every ENV_DAMAGE_PERIOD
  const prick = Math.max(feet && !feet.liquid ? feet.damage : 0, mid && !mid.liquid ? mid.damage : 0);
  if (prick > 0 && !m.buddy && !m.trainer && (t.burns || !(isFireBlock(feet) || isFireBlock(mid)))) { m.inHazard = true; if (harm(mobs, m, prick / ENV_DAMAGE_PERIOD * dt, isFireBlock(feet) || isFireBlock(mid) ? "burn" : "thorns")) return true; }
  // burning
  if (m.fire > 0) {
    m.fire -= dt;
    if (Math.random() < dt * 10) hooks.particles.add([b.x + (Math.random() - 0.5) * b.w, b.y + Math.random() * b.h, b.z + (Math.random() - 0.5) * b.w], [0, 1.4, 0], FLAME, 0.09, 0.7, -0.5);
    if (harm(mobs, m, FIRE_DPS * dt, "burn")) return true;
  }
  // air: the player's supply, with bubbles
  if (t.drowns) {
    if (headWet) {
      m.lungs -= dt;
      m.bubbleT -= dt;
      if (m.bubbleT <= 0) { m.bubbleT = m.lungs < AIR_LOW ? BUBBLE_GAP_LOW : BUBBLE_GAP; hooks.particles.burst([b.x, b.y + b.h, b.z], BUBBLE, m.lungs < 0 ? 4 : 2, 0.3, 0.07, 1.4, -3); }
      if (m.lungs < 0) { m.drownT += dt; if (m.drownT > DROWN_PERIOD) { m.drownT = 0; if (harm(mobs, m, DROWN_DAMAGE, "drown")) return true; } }
    } else { m.lungs = Math.min(PLAYER.maxBreath, m.lungs + dt * AIR_REFILL); m.drownT = 0; }
  }
  if (t.gills && !wet && !isWater(head)) { if (harm(mobs, m, DRY_DPS * dt, "suffocate")) return true; }
  if (t.soak && wet) { if (harm(mobs, m, t.soak * dt, "water")) return true; }
  // inside a block
  if (t.suffocates && head && head.solid && head.opaque && head.shape === "cube" && !b.noclip) { if (harm(mobs, m, SUFFOCATE_DPS * dt, "suffocate")) return true; }
  // the fall
  if (t.falls) {
    const under = defAt(w, x, Math.floor(b.y - 0.1), z);
    const fallen = fallenSince(m.lastY, b.y, dt); m.lastY = b.y;
    if (wet || m.perched || m.held) m.fall = 0; // swimming, perched or carried: no fall (the rule of mobfall.js `fallStep`, written out here so the step builds no object)
    else if (b.onGround || (m.lastVy < 0 && b.vy >= 0)) { const damage = under?.cushion || under?.bounce ? 0 : fallDamage(m.fall + fallen, gravityOf(w)); m.fall = 0; if (damage > 0 && !goesDown(m, hooks.hardcorePets?.()) && harm(mobs, m, damage, "fall")) return true; } // a tamed friend takes no fall damage (it is hurt by the rest, not by a drop) unless Hardcore pets is on
    else if (b.vy < 0) m.fall += fallen;
    m.lastVy = b.vy; // a falling body that suddenly rises struck something (a hopper never reads as on the ground: it hops the moment it lands)
  } else { m.fall = 0; m.lastY = b.y; }
  return false;
}

/** Pure function. Whether a creature is a tamed companion (decision D4: it goes down hurt, never dies by accident). @example isPet({friend: true}) // true  @example isPet({friend: true, buddy: {}}) // false (a Buddy faints into its ball) */
export const isPet = m => !!(m.friend || m.owned || m.saddled) && !m.buddy;

/**
 * Command. A creature under the world floor (VOID_DEPTH blocks, the player's depth) is lost; a pet is given to `rescue` (it brings it back to the player) instead.
 * @param {object} mobs @param {object} m @param {(m: object) => void} rescue @returns {boolean} true when it is gone
 */
export function voidStep(mobs, m, rescue) {
  if (!(m.body.y < mobs.world.minY - VOID_DEPTH)) return false;
  if (isPet(m)) { rescue(m); return false; }
  return harm(mobs, m, Infinity, "void");
}

/** The named lists behind `IMMUNITY` (the test checks that every name is a real kind). */
export const NAMED = {UNDEAD, CONSTRUCT, SPIRIT, BURROWERS, GILLED, HANGERS};
