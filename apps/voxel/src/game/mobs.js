/**
 * Creatures: box-model bodies, simple steering AI, health, drops, sounds, spawning and hives.
 * Eight original kinds (gnome, fluffback, puddlehop, waddler, glowmoth, slag mite, sporeling, boulderback) and the ten
 * animals of animals.js (dog, cat, sheep, goat, horse, deer, finch, fish, butterfly, firefly), and the enemies of enemies/ (caves, castle,
 * crystal and mushroom caves, the Lattice, and the night: zombie and nightkite).
 * Each kind has one trick (see DESIGN.md). The manager owns the meshes; the game passes in hooks for sound, drops and damage.
 */
import * as THREE from "three";
import {moveBody} from "./physics.js";
import {blocks, ID} from "./blocks.js";
import {BIOMES, BIOME} from "./biomes.js";
import {clamp, lerp} from "./noise.js";
import {SHOPS} from "./trades.js";
import {makeSign} from "./signs/text.js";
import {part, shadedBox, isWaterId, ANIMAL_MODELS, ANIMAL_KINDS, ANIMAL_CAP, ANIMAL_AI, animateAnimal, animalVariant, SEA_LOOKS, seaLook, spawnSpot, teleportNear, flowerNear, groupSize, interactAnimal, struckFriend, friendsToJson, restoreFriends, dropCarried} from "./animals.js";
import {mobMaterial, cellLight} from "./shaders/mob.js";
import {skinGeometry} from "./skins/index.js";
import {flatten} from "./skins/flatdetail.js";
import "./skins/specs.js"; // registers the built-in skins
import {ENEMY_MODELS, ENEMY_KINDS, ENEMY_CAP, ENEMY_AI, ENEMY_ANIM, enemyVariant, enemyHurt, enemyUse, enemyDeath, enemyTint, enemyFrame, spawnGate, spawnEnemy, caveEnemy, findWaterCell, findLavaCell} from "./enemies/index.js";
import {angleDiff, hopTo} from "./enemies/kit.js";
import {newMotion, stepMotion, applyScale, turnRateFor} from "./motion.js"; // smooth heading, height steps, landing squash and leg phase of every creature (motion.js)
import {plagueState, plagueFrame, plagueTint, plagueUse, plagueKind} from "./plague/infection.js"; // the plague: sick creatures, the cure, the wild zombie mix (plague/)
import {groundCellAt, standsOnNatural, perches} from "./footing.js"; // where a wild land creature may stand (footing.js)
import {keepApart} from "./contact.js";
import {steerAround, avoids} from "./alive/crowd.js"; // walkers go round each other (alive/crowd.js)
import {hazardStep, voidStep, safeSpeed, HURT_FLASH} from "./hazards.js"; // air, fire, lava, thorns, suffocation, the fall and the void for every creature (hazards.js)
import {PLAYER} from "./player.js";
import {spawnDark} from "./enemies/night.js";
import {nightPool, isMothy} from "./enemies/audit.js"; // the surface night pool of a biome, shared with the spawn audit
import {calmColumn, calmByColumn, inVastBox} from "./enemies/calm.js";
import {lifeless} from "./space/air.js";
import {allows, worldIdOf} from "./universe/profiles.js"; // the World Profile: which creatures a world holds (universe/profiles.js)
import {moonKind, moonSpawnKind} from "./space/creatures.js";
import {ALIEN_SHARE, alienKind} from "./space/aliens.js";
import {biomeSpawn} from "./deep/biomes/spawns.js";
import {SEAS, seaOf} from "./waters/seas.js"; // the sea look of a spot: sea animals wear the colours of their sea
import {NearGrid} from "./alive/near.js";
import {armRightPose} from "./people/gesture.js";
import {gnomeAppearance, appearanceOfJob} from "./people/index.js"; // who a gnome is to the eye: presentation, outfit, face (people/)
import {acquireLook, releaseLook} from "./people/designer.js";
import {addJointMeshes, settleJoints} from "./people/joints.js";
import {rigOfParts} from "./people/limbs.js";
import {separatedModel} from "./zfight/separate.js";
import {isSoldier, SOLDIER_LOOK, SOLDIER_TOUGHNESS, SOLDIER_BRACE, soldierStep, rally, soldierTag} from "./alive/soldiers.js"; // gnomes that fight back (alive/soldiers.js)
import {escortStep} from "./deep/folk/escort.js"; // a cave folk courier that walks with the player (deep/folk/escort.js)
import {react, HearingBus, LOUD} from "./alive/reactions.js";
import {settleGoal, anchor, settled, GOAL} from "./alive/drives.js";
import {voicePitch, callSpacing} from "./alive/voice.js";
import {assignVoices, creatureVoice} from "./bestiary/voices.js"; // the cries of a hit and a death, by family and size (bestiary/voices.js)
import {DUNGEON_CAUSES} from "./dungeons/constants.js";
import {CS} from "./constants.js";
import {cinderSpawnAt} from "./worlds/cinder/spawns.js"; // the Cinderlands refills its land by its own rules (worlds/cinder/spawns.js)
import {isPresent} from "./targeting.js"; // who hostile creatures may target (a creative player is not a target)
import {seasonalFauna} from "./wild/fauna.js"; // the daytime table of a biome by season (wild/fauna.js)
import {goesDown, vetLine, HINT_RANGE, HINT_QUIET} from "./pets/rules.js"; // a pet that runs out of health goes down instead of dying (pets/)
import {downPet, downStep, downPose, clearMarker, petClick} from "./pets/down.js";
import {fellsCarcass, rotted, layDown} from "./carcass.js"; // a game creature a person killed lies as a carcass to be butchered (carcass.js)
import {minLightScale} from "./brightness.js";
import {smartEnabled} from "./smart/brain.js"; // smart enemies: fair senses, cover, squads (smart/)
import {intelOf, dropsFor} from "./smart/tiers.js";
import {feelHit} from "./smart/senses.js";
import {rulesKeyOf} from "./farm/numbers.js";
import {sexedDef} from "./farm/needs.js"; // a creature with a sex (a hen, a rooster) takes the definition of its sex over its kind (farm/needs.js)
export {angleDiff}; // the angle wrap lives in enemies/kit.js; still exported here (window.__voxel.modules.mobs)

/* ---------- tuning constants (seconds, blocks, blocks per second) ---------- */
/**
 * No limit on how many creatures exist (spawn points, hives, summons and bosses add as many as they like). What bounds the cost is a time budget:
 * each update step spends at most MOB_BUDGET_MS (about 18% of a 60 fps frame) on creature AI and animation. Creatures are served in order of
 * how long they waited divided by (1 + distance / PRIORITY_DISTANCE), so near ones update every step and far ones are the first to be skipped. A creature
 * the budget did not reach skips that step: it runs in slow motion (its next step is the same short step, never a longer one, because
 * the physics and AI are only stable for steps of at most the game's MAX_FRAME). Drawing is not budgeted here: three.js culls what is off screen.
 */
const MOB_BUDGET_MS = 3, PRIORITY_DISTANCE = 24;
/** Blocks per second squared that pull a creature down (a world's own gravity scales it: space/worlds.js). */
const FALL_ACCEL = 26;
/** Seconds between rebuilds of the near grid: creatures look around every 0.4 s (alive/reactions.js) and move under half a block in this time. */
const GRID_PERIOD = 0.1;
/** A wary village gnome backs off from the player at this share of its speed (alive/villages.js). */
const WARY_PACE = 0.5;
/** How far (blocks) a shopkeeper may stand from its spot before it walks back to it. */
const KEEPER_SLACK = 0.6;
/** Natural spawning keeps about this many of a kind (its `cap` in animals.js / enemies/) within this many blocks of the spawn spot, so the world looks the same
 * everywhere: a density, counted around each spawn spot and each player, never over the whole world. Spawn points, hives, summons and bosses ignore it. */
const DENSITY_RADIUS = 72;
/** The old cave pools that caveEnemy falls back to when it names no kind (enemies/index.js): below DEEP_Y the deep row, at or above it the shallow row. The spawn audit (enemies/audit.js) reads them. */
export const DEEP_Y = 16;
export const CAVE_FALLBACK = {deep: [["mite", 5], ["boulderback", 1], ["glowmoth", 2]], shallow: [["glowmoth", 4], ["sporeling", 2], ["zombie", 2], ["mite", 1]]};
/** A creature waiting at its spot (out of the rain, or in bed: alive/drives.js) wanders only this far (blocks) from it, and rests this long (seconds, min and extra). */
const SHELTER_RADIUS = 1.5, SHELTER_REST = [2, 4];
/** Wandering walks at this share of a creature's speed; walking to its spot (shelter, water, bed: alive/drives.js) at this one. */
const WANDER_PACE = 0.6, TRAVEL_PACE = 1;
/** Creatures farther than this from the player disappear (they are re-created when the player returns); a kind's `keepNear` replaces it. */
const DESPAWN_DISTANCE = 72;
/** Random spawns happen between these distances from the player. */
const SPAWN_MIN = 20, SPAWN_MAX = 44;
/** The Moon: a player this many blocks under the ground over their head is inside a lava tube (space/lavatubes.js), and spawn attempts look for floor down there. */
const TUBE_DEPTH = 4;
/** Seconds between random spawn attempts. */
const SPAWN_PERIOD = 1.6;
/** Gnome village spawn points within this distance of the player become real gnomes (a spawn point's own `radius` replaces it). */
const SPAWN_POINT_RADIUS = 40;
/** Seconds a creature stays red after a hit. */
const FLASH_TIME = HURT_FLASH;
/** Hives release a few mites, then rest for a cooldown. */
/** Share of underground spawn attempts that look for a flooded cell first (for cavefins). */
const WET_TRY = 0.15;
/** The share of underground spawn attempts that look for a lava cell first (the Lava Delta's magma eel and fire minnow: deep/biomes/spawns.js `lava` rows). */
const LAVA_TRY = 0.15;
const HIVE_COOLDOWN = 40, HIVE_MITES = 2;
/** Slag mite fight (blocks, seconds): it notices you within `sight`, rears for `rear` seconds when `near`, bites if you are still within `reach`, then scuttles off for `rest`. */
const MITE = {sight: 16, near: 1.3, rear: 0.6, reach: 1.7, damage: 2, knock: 3, rest: 1.8};
/** Block volume scanned for hives around the player (half-extents x, y, z) every HIVE_SCAN_PERIOD seconds. */
const HIVE_SCAN = [10, 5, 10], HIVE_SCAN_PERIOD = 1.5;
/** Herd members spawn within this many blocks of the first member; butterflies look this far (cells) for a flower to live at. */
const GROUP_SPREAD = 3, FLOWER_SEARCH = 4;
/** Tries to find each herd member a cell of its own (a random offset can land on a mate's cell or on ground that is not fit). A herd member that finds none is left out. */
const HERD_SPOT_TRIES = 6;
/** A wild creature left on a built floor (a roof, a plank floor) goes away after this many seconds there (a doorstep or a plank bridge crossing takes less), and only when it is farther than STRAND_HIDE blocks from the player. */
const STRAND_SECONDS = 6, STRAND_HIDE = 16;
/** Least light on a fish (linear light), so deep water does not turn them black; other creatures get the world ambient (dark in caves). */
const WATER_MIN_LIGHT = 0.3;
/** Hurt flash tint: red channel gain, and how much green and blue drop. */
const FLASH_RED = 0.6, FLASH_FADE = 0.7;
/** Euler order of every creature model: yaw outermost, so pitch (rotation.x) and roll (rotation.z) stay in the model's own frame at any heading. Three's default "XYZ" pitches around the world x axis, which turned a bird diving along x onto its side. */
const YAW_PITCH_ROLL = "YXZ";
/** The overworld day is calm: sporelings and boulderbacks leave the player alone (unless hit) while daylight is at least CALM_DAY (0..1) and their cell has at least CALM_SKY sky light (0..15; caves have 0). */
const CALM_DAY = 0.5, CALM_SKY = 8;
/** A child gnome's body (width and height) as a share of an adult's: the model is built shorter by the designer (people/designer.js AGE_BODY), this keeps the hit box the same. */
const CHILD_SCALE = 0.78;
/** Gnome tunic colours (random per gnome). */
const TUNICS = ["#3a6fc4", "#c4483a", "#3a9a5a", "#8a4ac4", "#d89a2a"];

/**
 * Pure function. The player closest to a body (horizontally).
 *
 * @param {Array<{x: number, z: number}>} players - at least one
 * @param {{x: number, z: number}} body
 * @returns {{x: number, z: number}}
 *
 * @example nearestPlayer([{x: 0, z: 0}, {x: 10, z: 0}], {x: 8, z: 1}) // {x: 10, z: 0}
 */
export const nearestPlayer = (players, body) => players.reduce((best, p) => Math.hypot(p.x - body.x, p.z - body.z) < Math.hypot(best.x - body.x, best.z - body.z) ? p : best);

/**
 * Pure function. Whether any of the bodies is within `range` blocks of `body` (horizontally).
 *
 * @param {Array<{x: number, z: number}>} bodies @param {{x: number, z: number}} body @param {number} range
 * @returns {boolean}
 * @example bodyWithin([{x: 0, z: 0}], {x: 30, z: 40}, 50) // true
 * @example bodyWithin([{x: 0, z: 0}], {x: 30, z: 40}, 49) // false
 */
export const bodyWithin = (bodies, body, range) => bodies.some(w => Math.hypot(w.x - body.x, w.z - body.z) <= range);

/**
 * Command. A hostile creature loses its target at once (the player went creative or spectator): back to idle, no wind-up or telegraph, no alert clock. Changes `m`
 * (state, timer, tell, provoked, bst.alertT); its own AI then picks what to do with no one to hunt.
 *
 * @param {{state: string, timer: number, tell?: number, provoked?: number, bst?: {alertT?: number}}} m
 * @example const m = {state: "chase", timer: 5, tell: 0.3, provoked: 4, bst: {alertT: 2}}; dropAggro(m); [m.state, m.timer, m.tell, m.provoked, m.bst.alertT] // ["idle", 0, 0, 0, 0]
 */
function dropAggro(m) {
  m.state = "idle"; m.timer = 0; m.tell = 0; m.provoked = 0;
  if (m.bst) m.bst.alertT = 0;
}


/** Model definitions per kind: parts listed parent first. y = 0 is the feet. */
export const MODELS = {
  gnome: variant => acquireLook(variant.appearance, {tool: variant.tool !== false}), // every gnome is drawn by the character designer (people/designer.js); the model is given back in Mobs.remove and restyle
  fluffback: () => [
    part("legFL", "root", [0.18, 0.4, 0.18], [-0.22, 0.4, -0.34], [0, -0.2, 0], "#4a3f38"),
    part("legFR", "root", [0.18, 0.4, 0.18], [0.22, 0.4, -0.34], [0, -0.2, 0], "#4a3f38"),
    part("legBL", "root", [0.18, 0.4, 0.18], [-0.22, 0.4, 0.34], [0, -0.2, 0], "#4a3f38"),
    part("legBR", "root", [0.18, 0.4, 0.18], [0.22, 0.4, 0.34], [0, -0.2, 0], "#4a3f38"),
    part("body", "root", [0.8, 0.62, 1.1], [0, 0.72, 0], [0, 0, 0], "#f4f2ec"),
    part("wool", "body", [0.88, 0.5, 0.95], [0, 0.08, 0.03], [0, 0, 0], "#fbfaf6"),
    part("head", "body", [0.4, 0.4, 0.4], [0, 0.18, -0.6], [0, 0, 0], "#5a4a40"),
    part("tuft", "head", [0.44, 0.16, 0.3], [0, 0.22, 0.04], [0, 0, 0], "#fbfaf6"),
    part("snout", "head", [0.24, 0.18, 0.12], [0, -0.06, -0.24], [0, 0, 0], "#3a2f28"),
    part("eyeL", "head", [0.07, 0.07, 0.03], [-0.12, 0.05, -0.205], [0, 0, 0], "#f2f2ee"),
    part("eyeR", "head", [0.07, 0.07, 0.03], [0.12, 0.05, -0.205], [0, 0, 0], "#f2f2ee"),
  ],
  puddlehop: () => [
    part("legL", "root", [0.14, 0.12, 0.34], [-0.22, 0.16, 0.12], [0, -0.04, 0.08], "#4a9a3a"),
    part("legR", "root", [0.14, 0.12, 0.34], [0.22, 0.16, 0.12], [0, -0.04, 0.08], "#4a9a3a"),
    part("body", "root", [0.5, 0.3, 0.52], [0, 0.28, 0], [0, 0, 0], "#5ab84a"),
    part("belly", "body", [0.44, 0.1, 0.46], [0, -0.12, 0], [0, 0, 0], "#d8e8a0"),
    part("head", "body", [0.42, 0.22, 0.28], [0, 0.04, -0.28], [0, 0, 0], "#5ab84a"),
    part("eyeL", "head", [0.14, 0.14, 0.14], [-0.14, 0.15, 0], [0, 0, 0], "#e8e8c8"),
    part("eyeR", "head", [0.14, 0.14, 0.14], [0.14, 0.15, 0], [0, 0, 0], "#e8e8c8"),
    part("pupL", "eyeL", [0.07, 0.07, 0.04], [0, 0, -0.075], [0, 0, 0], "#1a1a1a"),
    part("pupR", "eyeR", [0.07, 0.07, 0.04], [0, 0, -0.075], [0, 0, 0], "#1a1a1a"),
    part("spot1", "body", [0.12, 0.04, 0.12], [-0.1, 0.16, 0.05], [0, 0, 0], "#3a7a2a"),
    part("spot2", "body", [0.12, 0.04, 0.12], [0.12, 0.16, 0.14], [0, 0, 0], "#3a7a2a"),
  ],
  waddler: () => [
    part("footL", "root", [0.18, 0.06, 0.26], [-0.11, 0.06, -0.04], [0, 0, 0], "#f08a2a"),
    part("footR", "root", [0.18, 0.06, 0.26], [0.11, 0.06, -0.04], [0, 0, 0], "#f08a2a"),
    part("body", "root", [0.52, 0.62, 0.42], [0, 0.4, 0], [0, 0.17, 0], "#2a2e3a"),
    part("belly", "body", [0.4, 0.5, 0.06], [0, 0.17, -0.2], [0, 0, 0], "#f2f2ee"),
    part("flipL", "body", [0.08, 0.36, 0.22], [-0.3, 0.34, 0], [0, -0.14, 0], "#22262f"),
    part("flipR", "body", [0.08, 0.36, 0.22], [0.3, 0.34, 0], [0, -0.14, 0], "#22262f"),
    part("head", "body", [0.4, 0.34, 0.38], [0, 0.5, 0], [0, 0.15, 0], "#2a2e3a"),
    part("beak", "head", [0.14, 0.08, 0.16], [0, 0.12, -0.26], [0, 0, 0], "#f08a2a"),
    part("eyeL", "head", [0.06, 0.08, 0.03], [-0.1, 0.2, -0.195], [0, 0, 0], "#ffffff"),
    part("eyeR", "head", [0.06, 0.08, 0.03], [0.1, 0.2, -0.195], [0, 0, 0], "#ffffff"),
  ],
  glowmoth: () => [
    part("body", "root", [0.1, 0.1, 0.3], [0, 0.2, 0], [0, 0, 0], "#d8d0b8"),
    part("glow", "body", [0.12, 0.12, 0.14], [0, 0, 0.16], [0, 0, 0], "#8ff5dc", {glow: true}),
    part("wingL", "body", [0.34, 0.02, 0.26], [-0.05, 0.04, 0], [-0.17, 0, 0], "#bfeee0", {glow: true}),
    part("wingR", "body", [0.34, 0.02, 0.26], [0.05, 0.04, 0], [0.17, 0, 0], "#bfeee0", {glow: true}),
    part("antL", "body", [0.02, 0.1, 0.02], [-0.03, 0.06, -0.16], [0, 0.05, 0], "#8a8470"),
    part("antR", "body", [0.02, 0.1, 0.02], [0.03, 0.06, -0.16], [0, 0.05, 0], "#8a8470"),
  ],
  mite: () => [
    ...[-1, 0, 1].flatMap((row, i) => [-1, 1].map(side => part(`leg${i}${side}`, "root", [0.28, 0.05, 0.05], [side * 0.16, 0.18, row * 0.14], [side * 0.14, -0.06, 0], "#3a1a14"))),
    part("body", "root", [0.4, 0.2, 0.5], [0, 0.26, 0], [0, 0, 0], "#7a2a1a"),
    part("plate", "body", [0.34, 0.08, 0.36], [0, 0.12, 0.04], [0, 0, 0], "#4a1a12"),
    part("head", "body", [0.24, 0.16, 0.18], [0, 0, -0.3], [0, 0, 0], "#5a1a12"),
    part("eyeL", "head", [0.08, 0.08, 0.03], [-0.07, 0.03, -0.1], [0, 0, 0], "#ffd04a", {glow: true}),
    part("eyeR", "head", [0.08, 0.08, 0.03], [0.07, 0.03, -0.1], [0, 0, 0], "#ffd04a", {glow: true}),
    part("ember", "body", [0.24, 0.12, 0.22], [0, 0.08, 0.26], [0, 0, 0], "#ff6a1a", {glow: true}), // a big glowing ember on its back: it shows in a dark cave
    part("stripe", "body", [0.06, 0.03, 0.44], [0, 0.115, -0.02], [0, 0, 0], "#ffb02a", {glow: true}),
  ],
  sporeling: () => [
    part("legL", "root", [0.16, 0.3, 0.16], [-0.12, 0.3, 0], [0, -0.15, 0], "#e8dcc0"),
    part("legR", "root", [0.16, 0.3, 0.16], [0.12, 0.3, 0], [0, -0.15, 0], "#e8dcc0"),
    part("stem", "root", [0.36, 0.4, 0.32], [0, 0.3, 0], [0, 0.2, 0], "#efe6cc"),
    part("cap", "stem", [0.8, 0.22, 0.8], [0, 0.4, 0], [0, 0.11, 0], "#9a4ac8"),
    part("capTop", "cap", [0.52, 0.16, 0.52], [0, 0.22, 0], [0, 0.08, 0], "#b06ae0"),
    part("spot1", "cap", [0.14, 0.03, 0.14], [-0.18, 0.225, -0.1], [0, 0, 0], "#f2e6ff"),
    part("spot2", "cap", [0.12, 0.03, 0.12], [0.16, 0.225, 0.14], [0, 0, 0], "#f2e6ff"),
    part("eyeL", "stem", [0.07, 0.09, 0.03], [-0.09, 0.28, -0.165], [0, 0, 0], "#2a1a3a"),
    part("eyeR", "stem", [0.07, 0.09, 0.03], [0.09, 0.28, -0.165], [0, 0, 0], "#2a1a3a"),
    part("mouth", "stem", [0.12, 0.06, 0.03], [0, 0.14, -0.165], [0, 0, 0], "#7a3a5a"),
  ],
  boulderback: () => [
    part("legFL", "root", [0.32, 0.44, 0.32], [-0.5, 0.44, -0.55], [0, -0.22, 0], "#6a6258"),
    part("legFR", "root", [0.32, 0.44, 0.32], [0.5, 0.44, -0.55], [0, -0.22, 0], "#6a6258"),
    part("legBL", "root", [0.32, 0.44, 0.32], [-0.5, 0.44, 0.55], [0, -0.22, 0], "#6a6258"),
    part("legBR", "root", [0.32, 0.44, 0.32], [0.5, 0.44, 0.55], [0, -0.22, 0], "#6a6258"),
    part("body", "root", [1.3, 0.7, 1.7], [0, 0.78, 0], [0, 0, 0], "#7a7266"),
    part("shell1", "body", [1.1, 0.4, 1.0], [0, 0.45, 0.1], [0, 0, 0], "#8a8478"),
    part("shell2", "body", [0.7, 0.3, 0.6], [0, 0.72, 0.15], [0, 0, 0], "#9a9488"),
    part("ore1", "shell1", [0.22, 0.22, 0.22], [0.3, 0.22, -0.2], [0, 0, 0], "#d89a5a"),
    part("ore2", "shell1", [0.18, 0.18, 0.18], [-0.28, 0.2, 0.25], [0, 0, 0], "#7fe0f5", {glow: true}),
    part("head", "body", [0.6, 0.5, 0.6], [0, 0.0, -0.98], [0, 0, 0], "#5a5248"),
    part("brow", "head", [0.66, 0.14, 0.2], [0, 0.2, -0.22], [0, 0, 0], "#4a4238"),
    part("eyeL", "head", [0.1, 0.08, 0.03], [-0.16, 0.06, -0.31], [0, 0, 0], "#ffd84a", {glow: true}),
    part("eyeR", "head", [0.1, 0.08, 0.03], [0.16, 0.06, -0.31], [0, 0, 0], "#ffd84a", {glow: true}),
  ],
  ...ANIMAL_MODELS,
  ...ENEMY_MODELS,
};

/**
 * Kind definitions. size = [width, height]; speed in blocks per second; drops = [itemKey, min, max, chance];
 * snd = sound names for idle / hurt / die (all exist in audio.js).
 */
export const KINDS = {
  gnome: {name: "Gnome", designer: true, size: [0.6, 1.25], health: 16, speed: 2.2, drops: [["gnome_coin", 1, 2, 1], ["gnome_hat", 1, 1, 0.2]], snd: {idle: "mob_gnome_idle", hurt: "mob_gnome_hurt", die: "mob_gnome_die"}},
  fluffback: {name: "Fluffback", size: [0.9, 1.0], health: 10, speed: 2.4, drops: [["chop", 1, 2, 1], ["tuft", 1, 3, 1]], snd: {idle: "mob_fluffback_idle", hurt: "mob_fluffback_hurt", die: "mob_fluffback_die"}},
  puddlehop: {name: "Puddlehop", size: [0.55, 0.45], health: 6, speed: 3, drops: [["jelly", 1, 2, 0.9]], snd: {idle: "mob_puddlehop_hop", hurt: "mob_puddlehop_hurt", die: "mob_puddlehop_hurt"}},
  waddler: {name: "Waddler", size: [0.55, 0.95], health: 8, speed: 1.8, drops: [["feather", 1, 3, 1]], snd: {idle: "mob_waddler_squeak", hurt: "mob_waddler_hurt", die: "mob_waddler_hurt"}},
  glowmoth: {name: "Glowmoth", size: [0.3, 0.3], health: 3, speed: 1.6, fly: true, light: 6, drops: [["glow_dust", 1, 2, 0.8]], snd: {idle: "mob_glowmoth_flutter", hurt: "mob_glowmoth_flutter", die: "mob_glowmoth_flutter"}},
  mite: {name: "Slag Mite", size: [0.8, 0.5], health: 6, speed: 2.6, hostile: true, light: 4, drops: [["slag_chunk", 1, 1, 0.8]], snd: {idle: "mob_mite_chitter", hurt: "mob_mite_chitter", die: "mob_mite_die"}},
  sporeling: {name: "Sporeling", size: [0.7, 1.0], health: 12, speed: 2.0, hostile: true, drops: [["spore", 1, 3, 1], ["toadcap", 1, 1, 0.3]], snd: {idle: "mob_sporeling_puff", hurt: "mob_sporeling_hurt", die: "mob_sporeling_hurt"}},
  boulderback: {name: "Boulderback", size: [1.4, 1.2], health: 44, speed: 1.4, hostile: true, drops: [["rubble", 2, 4, 1], ["iron_lump", 1, 2, 0.4], ["copper_lump", 1, 3, 0.5]], snd: {idle: "mob_boulderback_grumble", hurt: "mob_boulderback_grumble", die: "mob_boulderback_die"}},
  ...ANIMAL_KINDS,
  ...ENEMY_KINDS,
};
assignVoices(KINDS); // a kind with only a placeholder hurt or death sound gets its family's voice

/**
 * Command. Builds the three.js object of a creature.
 * @param {string} kind
 * @param {{tunic?: string, look?: string}} variant
 * @returns {{group: THREE.Group, parts: Record<string, THREE.Object3D>, lit: THREE.ShaderMaterial, bright: THREE.MeshBasicMaterial}} lit: the creature material (shaders/mob.js), bright: glowing parts
 */
function buildModel(kind, variant) {
  const lit = mobMaterial(), bright = new THREE.MeshBasicMaterial({vertexColors: true});
  const group = new THREE.Group();
  group.rotation.order = YAW_PITCH_ROLL;
  const parts = {root: group};
  const list = flatten(MODELS[kind](variant)); // flat markings (eyes, spots) leave the list as paint first (skins/flatdetail.js), so the layer separation below never moves them
  for (const p of KINDS[kind].designer ? list : separatedModel(list)) { // layers that shared a plane are moved apart once per look (zfight/separate.js); a designer person was already
    const node = new THREE.Object3D();
    node.position.set(...p.pivot);
    if (p.rot) node.rotation.set(...p.rot);
    if (p.hidden) node.visible = false;
    if (p.flat) { node.userData.paint = {offset: p.offset, size: p.size}; parts[p.parent].add(node); parts[p.name] = node; continue; } // a flat marking (an eye, a spot): painted on its host (skins/flatdetail.js), a node with no box (`userData.paint` keeps where it was, for buddies/look.js)
    // bestiary models bring shared geometry (bestiary/kit.js bake); lit parts get the kind's skin (skins/index.js), shared by every copy
    const geometry = p.glow ? p.geometry ?? shadedBox(p.size, p.hex, true) : p.plain ? p.geometry : skinGeometry(p.geometry ?? null, {kind, variant, def: KINDS[kind], part: p.name, size: p.size, hex: p.hex, decals: p.boxDecals ?? (p.decals && [p.decals]), decalKey: p.decalKey});
    const mesh = new THREE.Mesh(geometry, p.glow ? bright : lit);
    mesh.position.set(...p.offset);
    node.add(mesh);
    parts[p.parent].add(node);
    parts[p.name] = node;
    addJointMeshes(parts, p, node, mesh, lit, (g, m) => new THREE.Mesh(g, m)); // a straight limb or a head with its hat is one mesh (people/joints.js)
  }
  settleJoints(parts);
  const held = variant.appearance, tool = variant.tool !== false; // what this model took from the look cache (the variant changes when the gnome takes a trade)
  const release = held && KINDS[kind].designer ? () => releaseLook(held, {tool}) : null; // the look's geometry is shared; its count of users goes down when the model goes
  return {group, parts, lit, bright, release, rig: KINDS[kind].designer ? rigOfParts(list) : null}; // rig: the lengths of the two-segment limbs of a designer person (people/limbs.js), for reaching points
}

/** A creature is in water when the cell this far above its feet is water (a body standing on a lake bed has its feet in the water cell). */
const BLOB_WATER_PROBE = 0.1;

let nextMobId = 1;

export class Mob {
  constructor(kind, x, y, z, extra = {}) {
    const def = KINDS[kind];
    this.id = nextMobId++;
    this.kind = kind; this.def = def;
    this.body = {x, y, z, w: def.size[0], h: def.size[1], vx: 0, vy: 0, vz: 0, onGround: false};
    this.yaw = Math.random() * Math.PI * 2;
    this.health = def.health;
    this.home = extra.home ?? [x, z];
    this.spawnKey = extra.spawnKey ?? null;
    this.group = extra.group;
    this.wild = !!extra.wild; this.strandT = 0; // spawned by the land itself (not placed by a structure, not a friend): it is taken away when it is left on a built floor (Mobs.stranded)
    this.shop = extra.shop ?? null; // storekeeper theme (trades.js SHOPS key): sets the tunic colour and the offers
    this.colony = extra.colony ?? null; // a person of the Mine Shaft Colony {cx, cz, S, seed, role, level} (mineshaft/camp.js): its job is the colony's (mineshaft/colony.js)
    this.staff = extra.staff ?? null; // a person of the Rec Hall {hall, id} (leisure/hallstaff.js): its job is the hall's (leisure/staff.js)
    this.household = extra.household ?? null; // "partner" or "quiet" (kyoto/folk.js): lives with a partner, and is open or discreet about it; only the talk reads it (talk/facts.js)
    this.role = extra.role ?? null; // a job a structure gives a creature, taken up by the code that owns it (dinosaurs/valley.js: "ranger", "stabled")
    this.plan = extra.plan ?? null; // a giant's day plan {stops: [...]} (giants/creatures.js)
    this.folk = extra.folk ?? null; // a person of a cave folk camp {id, nook} (deep/folk/): its camp's standing and talk
    this.escort = extra.escort ?? null; // a courier of a camp that walks with the player to another camp (deep/folk/escort.js): {to, toNook, coins, key}
    this.variant = {tunic: this.shop ? SHOPS[this.shop].tunic : extra.tunic ?? TUNICS[Math.floor(Math.random() * TUNICS.length)], ...(ANIMAL_KINDS[kind] ? animalVariant(kind, extra.variant) : enemyVariant(kind, extra.variant))};
    if (def.sex) { this.def = sexedDef(def, this.variant.sex); if (!this.variant.young) { this.body.w = this.def.size[0]; this.body.h = this.def.size[1]; } } // a hen or a rooster: its sex gives its name, size and voice
    this.state = "idle"; this.timer = Math.random() * 2; this.phase = Math.random() * 10; this.age = 0;
    this.flash = 0; this.fleeTimer = 0; this.cooldown = 0; this.dir = this.yaw; this.speedNow = 0;
    this.stunned = 0; this.fall = 0; this.talkCooldown = 0;
    this.lastVy = 0; this.lungs = PLAYER.maxBreath; this.fire = 0; this.down = 0; this.drownT = 0; this.cueT = 0; this.bubbleT = 0; this.inHazard = false; this.diedOf = null; // hazards.js: breath left, seconds still burning, seconds a hurt pet stays down
    this.fleeFrom = null; this.look = null; this.heard = null; this.heardT = -1; this.reactAt = -1; this.cool = {}; // reactions (alive/reactions.js), set here so every creature keeps one shape
    this.goal = GOAL.wander; this.goalLast = 0; this.goalSpot = null; this.spots = {shelter: null, bed: null, meal: null}; this.life = null; // its one goal and the spots its drives found (alive/drives.js)
    this.soldier = kind === "gnome" && isSoldier(extra); // a village gnome that fights back (alive/soldiers.js): its look, health and the state of its fight, set here so every creature keeps one shape
    this.angry = 0; this.guardFoe = null; this.guardFoeT = 0; this.strikeT = 0; this.standingAt = 0; this.unwelcomed = false;
    if (this.soldier) { Object.assign(this.variant, SOLDIER_LOOK); this.health *= SOLDIER_TOUGHNESS; }
    this.appearance = null; // a person's look record (people/appearance.js): presentation, outfit, face; saved with the creature's seed
    if (kind === "gnome") {
      this.appearance = gnomeAppearance({...extra, x, z}, this.soldier);
      Object.assign(this.variant, {appearance: this.appearance, look: this.appearance.key});
      if (this.appearance.age === "child") { this.body.h *= CHILD_SCALE; this.body.w *= CHILD_SCALE; } // a child is smaller, and fits through smaller gaps
    }
    this.gnomeName = null; this.wary = false; // a village gnome's name and whether its village fears the player (alive/villages.js)
    this.job = undefined; // a gnome's trade (occupations/runtime.js): undefined = not looked at yet, null = none, else its record
    this.perched = false; this.crouch = false; this.eating = false; this.ownHunt = null; // a finch on its perch (alive/perch.js), a hunter's poses and a lone hunter's hunt (alive/hunt.js)
    this.buddy = null; this.owner = null; this.trainer = null; this.buddyTarget = null; this.foe = null; this.foeTime = 0; this.rage = 1; this.stuck = 0; this.boss = false; // a Buddy and what it fights (buddies/)
    this.mat = null; this.watching = null; this.rematch = 0; this.cheer = 0; this.calm = 0; // a trainer, a training dummy (buddies/creatures.js); all set here so every creature keeps one shape
    this.pal = null; this.palGear = null; // a Buddy's job state and the gear it wears for it (buddies/workjobs.js, workgear.js)
    this.fed = 0; this.soothed = 0; // feedings a wild companion kind (dog, wolf) had, and seconds it stays calm after one (animals.js COMPANION)
    this.plague = null; this.gen = 0; this.was = null; this.curing = null; this.immuneUntil = 0; this.outbreak = null; // the plague (plague/infection.js): sickness, an undead creature's generation and what it was, the cure, immunity
    this.bst = null; // the bestiary's own state of a creature (bestiary/kit.js), set here so every creature keeps one shape
    this.model = buildModel(kind, this.variant);
    this.model.group.position.set(x, y, z);
  }

  /** Query. Centre of the body. */
  get centre() { return [this.body.x, this.body.y + this.body.h / 2, this.body.z]; }

  /** Query. The words a person carries (signs/text.js): a storekeeper's shop, else a village gnome's name; null for everything else. */
  getSignText() {
    const shop = this.shop && SHOPS[this.shop];
    if (shop) return makeSign({style: "mob", lines: [shop.name.toUpperCase()], icon: shop.kind?.emblem ?? null});
    return this.gnomeName ? makeSign({style: "mob", lines: [this.gnomeName]}) : null;
  }
}

export class Mobs {
  /**
   * @param {THREE.Scene} scene
   * @param {object} world
   * @param {object} hooks
   * @param {(name: string, x: number, y: number, z: number, opts?: object) => void} hooks.sound
   * @param {(itemKey: string, n: number, x: number, y: number, z: number) => void} hooks.drop
   * @param {(amount: number, fromX: number, fromZ: number, knock: number, tag: string) => void} hooks.hurtPlayer
   * @param {(spec: object) => void} hooks.shoot - spawns a hostile projectile {x,y,z,vx,vy,vz,damage,kind}
   * @param {(dx: number, dz: number) => void} [hooks.pushPlayer] - moves the player by (dx, dz) blocks, stopped by walls: a creature that cannot back off pushes the player (contact.js)
   * @param {object} hooks.particles
   */
  constructor(scene, world, hooks) {
    this.scene = scene; this.world = world; this.hooks = hooks;
    this.list = [];
    this.spawnPoints = new Map();
    /** "cx,cz" of a chunk column -> the keys of its spawn points (they leave with the column: spawnPointsNear scans them all, so they may not pile up as the player travels). */
    this.spawnKeysByColumn = new Map();
    this.deadSpawnKeys = new Set();
    this.spawnTimer = 0; this.hiveTimer = 0; this.skyScale = 1;
    this.silkAlarm = null; // {x, y, z, until}: the tremor of a web the player touched, which spiders crawl toward (deep/biomes/silk_watch.js)
    this.time = 0; this.nextGroup = 1; this.prevPlayer = null; this.ctx = null;
    /** @type {Array<{x: number, z: number}>} the bodies a skittish herd runs from besides the player: the people of the town and what `hooks.walkers()` names (set each update). */
    this.walkers = [];
    this.reported = new Set();
    /** @type {Set<object>} the pets that are down now (pets/down.js): a villager who sees one points the way to the vet */
    this.downPets = new Set();
    this.groups = new Map(); // group id -> {mobs, bodies} of its live members (animals.js groupOf): herd mates in O(1), kept on spawn and removal
    this.lightBest = []; this.lightDist = []; this.lightOut = []; this.lightPool = []; // lights(): buffers reused every frame
    this.grid = new NearGrid(); this.gridAt = 0; // who is near whom (alive/near.js), rebuilt every GRID_PERIOD s
    this.hearing = new HearingBus(); // loud sounds creatures hear (alive/reactions.js)
    this.rescuePet = pet => { teleportNear(this, pet, this.ctx.player); pet.fall = 0; pet.lastY = undefined; }; // a pet that fell out of the world comes back to the player (hazards.js voidStep)
    this.deathNoteAt = -Infinity; // when the last hazard death was told in the chat (hazards.js)
    this.hiveCooldowns = new Map();
    plagueState(this);
    this.group = new THREE.Group();
    scene.add(this.group);
  }

  /**
   * Query. Whether the world's profile lets a kind of creature live here by itself (random spawns, village spawn points, wild herds). A creature the player
   * makes on purpose (a pet, a Buddy, a mount, a boss fight) does not ask.
   * @param {string} kind - a creature kind (KINDS)
   * @example mobs.mayLive("dustleaper") // true on the Moon, false at home
   */
  mayLive(kind) { return allows(worldIdOf(this.world), `creature:${kind}`); }

  /** Command. Registers village spawn points reported by the generator. */
  addSpawnPoints(spawns) {
    for (const s of spawns) {
      const key = `${s.kind}:${Math.round(s.x)},${Math.round(s.y)},${Math.round(s.z)}`;
      if (this.spawnPoints.has(key)) continue;
      this.spawnPoints.set(key, {...s, key});
      const column = `${Math.floor(s.x / CS)},${Math.floor(s.z / CS)}`;
      if (!this.spawnKeysByColumn.has(column)) this.spawnKeysByColumn.set(column, new Set());
      this.spawnKeysByColumn.get(column).add(key);
    }
  }

  /** Command. Forgets the spawn points of a chunk column that unloaded (the generator reports them again when the column is made again; the dead ones stay in `deadSpawnKeys`). @param {{cx: number, cz: number}} col */
  dropSpawnPoints(col) {
    const column = `${col.cx},${col.cz}`;
    for (const key of this.spawnKeysByColumn.get(column) ?? []) this.spawnPoints.delete(key);
    this.spawnKeysByColumn.delete(column);
  }

  /** Command. Creates a creature in the world. */
  spawn(kind, x, y, z, extra = {}) {
    if (kind === "gnome" && extra.biome === undefined) extra = {...extra, biome: this.world.terrain?.biomeAt?.(Math.floor(x), Math.floor(z))}; // the biome sets a gnome's clan (clothes), unknown in a test world
    const m = new Mob(kind, x, y, z, extra);
    this.list.push(m);
    if (m.group !== undefined) {
      const g = this.groups.get(m.group) ?? {mobs: [], bodies: []};
      g.mobs.push(m); g.bodies.push(m.body); this.groups.set(m.group, g);
    }
    this.group.add(m.model.group);
    return m;
  }

  /** Command. Removes a creature and frees its meshes. */
  remove(m) {
    clearMarker(this, m); this.downPets.delete(m);
    this.hooks.unblob?.(m);
    m.removed = true; // the update loop works on a copy of the list: it must skip creatures removed meanwhile (a friend dog can kill one)
    this.group.remove(m.model.group);
    m.model.group.traverse(o => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); }); // shared geometry stays for the next copy (bestiary/kit.js)
    m.model.lit.dispose(); m.model.bright.dispose(); m.model.gear?.dispose(); m.model.release?.();
    this.list.splice(this.list.indexOf(m), 1);
    const g = m.group !== undefined && this.groups.get(m.group);
    if (g) { const i = g.mobs.indexOf(m); g.mobs.splice(i, 1); g.bodies.splice(i, 1); if (!g.mobs.length) this.groups.delete(m.group); }
  }

  /**
   * Command. Gives a creature new colours (a gnome takes up a trade): its model is built again, in the same place. A gnome with `look.job` (an occupation id) puts on the trade's
   * outfit (people/outfits.js) and leaves its hand tool to the job's gear (occupations/gear.js).
   */
  restyle(m, {job, ...look}) {
    Object.assign(m.variant, look);
    if (job && m.appearance) {
      m.appearance = appearanceOfJob(m.appearance, job);
      Object.assign(m.variant, {appearance: m.appearance, look: m.appearance.key, tool: false});
    }
    const old = m.model;
    this.group.remove(old.group);
    old.group.traverse(o => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); });
    old.lit.dispose(); old.bright.dispose(); old.gear?.dispose(); old.release?.();
    m.model = buildModel(m.kind, m.variant);
    this.group.add(m.model.group);
  }

  /** Command. Removes everything (leaving a world). */
  clear() { for (const m of [...this.list]) this.remove(m); this.spawnPoints.clear(); this.spawnKeysByColumn.clear(); this.deadSpawnKeys.clear(); this.hiveCooldowns.clear(); this.reported.clear(); }

  /**
   * Query. Nearest creature hit by a ray (box test), or null.
   * @param {number[]} origin @param {number[]} dir - unit @param {number} range
   * @returns {{mob: Mob, t: number}|null}
   */
  rayHit(origin, dir, range) {
    let best = null;
    for (const m of this.list) {
      if (m.ridden) continue; // the rider's own mount is never what the crosshair hits (farm/)
      const b = m.body, h = b.w / 2;
      const lo = [b.x - h, b.y, b.z - h], hi = [b.x + h, b.y + b.h, b.z + h];
      let tmin = 0, tmax = range;
      for (let a = 0; a < 3 && tmin <= tmax; a++) {
        if (Math.abs(dir[a]) < 1e-9) { if (origin[a] < lo[a] || origin[a] > hi[a]) tmax = -1; continue; }
        let t1 = (lo[a] - origin[a]) / dir[a], t2 = (hi[a] - origin[a]) / dir[a];
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
      }
      if (tmin <= tmax && tmax >= 0 && (!best || tmin < best.t)) best = {mob: m, t: tmin};
    }
    return best;
  }

  /** Command. A sound was played (game.sound): a loud one (alive/reactions.js LOUD) goes on the hearing bus for the creatures near it. */
  hearSound(name, x, y, z) { const r = LOUD[name]; if (r) this.hearing.post(name, x, y, z, r, this.time); }

  /** Query. Creatures within a radius of a point. */
  near(p, radius) { return this.list.filter(m => Math.hypot(m.body.x - p[0], m.body.y + m.body.h / 2 - p[1], m.body.z - p[2]) <= radius); }

  /**
   * Command. Damages a creature, pushes it away and kills it at zero health.
   * @param {Mob} m
   * @param {number} amount
   * @param {number} fromX @param {number} fromZ - where the hit came from (for knockback)
   * @param {number} [knock] - horizontal knockback speed
   * @param {string|null} [cause] - "blast", "vehicle" ...: an accident, not a blow of the player (a pet takes accidents as damage; a blow only sends a wolf off)
   * @returns {boolean} true when it died (a pet that went down counts)
   */
  hurt(m, amount, fromX, fromZ, knock = 4.5, cause = null) {
    if (m.health <= 0) return false;
    if (m.friend && cause) { m.health -= amount; m.flash = FLASH_TIME; this.cry(m, "hurt", amount); if (m.health <= 0) { this.kill(m); return true; } return false; } // an accident (a blast, a vehicle: `cause`) hurts a pet; at zero health it goes down (kill)
    if (m.friend) { this.cry(m, "hurt", amount); struckFriend(this, m, fromX, fromZ); return false; } // friends take no damage from blows; a wolf goes wild again
    if (m.stunned > 0) amount *= 2;
    amount = enemyHurt(this, m, amount, fromX, fromZ);
    m.health -= amount; m.flash = FLASH_TIME;
    const dx = m.body.x - fromX, dz = m.body.z - fromZ, d = Math.hypot(dx, dz) || 1;
    const weight = m.soldier ? SOLDIER_BRACE : m.def.mass ? 1 / m.def.mass : m.def.weight ?? (m.kind === "boulderback" ? 0.25 : 1); // `mass`: how many people it weighs; a hit pushes it by 1 / mass
    m.body.vx += dx / d * knock * weight; m.body.vz += dz / d * knock * weight; m.body.vy = Math.max(m.body.vy, 4 * weight); m.body.onGround = false;
    m.fleeTimer = m.def.hostile || m.soldier ? 0 : 6; m.fleeFrom = {x: fromX, z: fromZ}; // runs from what hit it (a soldier stands its ground)
    m.provoked = 10;
    if (smartEnabled() && intelOf(m.kind)) feelHit(m, fromX, fromZ, this.time); // a hit tells it roughly where from (smart/senses.js)
    if (m.kind === "gnome") rally(this, m, fromX, fromZ); // the village's soldiers turn on whoever struck, its peaceful gnomes run (alive/soldiers.js)
    if (m.health <= 0) { this.kill(m); return true; }
    this.cry(m, "hurt", amount);
    return false;
  }

  /** Command. A villager sees a pet of the player's that is down and says where the vet is (the nearest vet keeper that is loaded), then keeps quiet for HINT_QUIET seconds. */
  vetHint(m) {
    m.hintUntil = this.time + HINT_QUIET;
    let vet = null, best = Infinity;
    for (const o of this.list) {
      if (o.shop !== "vet") continue;
      const dx = o.body.x - m.body.x, dz = o.body.z - m.body.z, d = Math.hypot(dx, dz);
      if (d < best) { best = d; vet = {dx, dz}; }
    }
    this.hooks.sound("mob_gnome_hello", m.body.x, m.body.y + 1, m.body.z);
    this.hooks.say(vetLine(vet));
  }

  /** Command. A creature cries out (its hurt or die sound, `which`): pitched by its size and its own voice, a little different every time, quieter for a small hit (bestiary/voices.js). `amount`: the damage of a hurt cry. */
  cry(m, which, amount) {
    const b = m.body, name = m.def.snd[which];
    this.hooks.sound(name, b.x, b.y + 0.5, b.z, creatureVoice(name, m.def, {voice: voicePitch(m.id), amount}));
  }

  /** Command. Death: sound, drops, particles, removal. `eaten`: a predator caught it (alive/hunt.js), so it leaves no drops. */
  kill(m, eaten = false) {
    if (m.buddy) { this.hooks.faint(m); return; } // a Buddy at 0 health faints back into its ball: no drops (buddies/)
    if (goesDown(m, this.hooks.hardcorePets?.())) { downPet(this, m); return; } // a pet never dies by accident: it goes down (pets/down.js); only the Hardcore pets setting lets it die
    const b = m.body, carcass = fellsCarcass(m, eaten);
    this.cry(m, "die");
    const drops = eaten ? [] : dropsFor(m.kind, m.variant.young && m.def.dropsYoung ? m.def.dropsYoung : m.def.drops, Math.random); // richer from a higher threat tier (smart/tiers.js)
    if (!carcass) for (const [key, n] of drops) this.hooks.drop(key, n, b.x, b.y + 0.4, b.z);
    this.hooks.particles.burst([b.x, b.y + b.h * 0.5, b.z], m.def.blood ?? [0.95, 0.95, 0.9], m.def.boss ? 60 : 14, 2.6, 0.12, 0.6, 6);
    enemyDeath(this, m);
    if (m.spawnKey) this.deadSpawnKeys.add(m.spawnKey);
    this.hooks.died?.(m); // the world remembers (alive/runtime.js)
    dropCarried(this, m);
    if (carcass) layDown(m, drops, this.time); // the goods stay in the carcass until it is butchered (butcher)
    else this.remove(m);
  }

  /**
   * Command. Butchers a carcass: its goods fall (at `at`, where the butcher stands and holds them; else at its place) and the carcass is gone.
   * @param {Mob} m - a creature with `carcass` @param {number[]} [at] - [x, y, z] where the goods fall @throws {Error} when it is no carcass
   */
  butcher(m, at = [m.body.x, m.body.y, m.body.z]) {
    if (!m.carcass || m.removed) throw new Error(`mobs.butcher: ${m.kind} is no carcass`);
    for (const [key, n] of m.carcass.drops) this.hooks.drop(key, n, at[0], at[1] + 0.4, at[2]);
    this.remove(m);
  }

  /** Command. One step of a carcass: it falls to the ground and lies still (its kind's own AI, hazards and the rest do not run). */
  settleCarcass(m, dt) {
    const b = m.body;
    b.vx = b.vz = 0;
    b.vy = Math.max(b.vy - FALL_ACCEL * (this.world.terrain?.gravityScale ?? 1) * dt, -45);
    moveBody(this.world, b, 0, b.vy * dt, 0, {step: 0});
  }

  /**
   * Command. Advances creatures, spawning and hives.
   * @param {number} dt
   * @param {object} ctx
   * @param {{x:number,y:number,z:number,w:number,h:number,yaw:number,dead:boolean,gone:boolean}} ctx.player - feet position, body width and height (creatures keep out of the body: contact.js) and view heading (yaw 0 looks toward -z): attackers come from the front. `dead` is true for anyone hostile creatures must ignore (dead, creative, spectator: targeting.js `mobPlayerView`); `gone` is true when no body is there (dead or spectator)
   * @param {number} ctx.timeOfDay - 0..1 (0.5..1 is dusk to dawn)
   * @param {number} ctx.day - daylight 0..1 (render.js skyState `day`): the sun burns zombies, calm creatures stay calm by day
   * @param {number} ctx.lamp - light level the player carries (0 none; interact.js lampLevel): bats keep away from it
   * @param {string|null} ctx.heldKey - item key in the player's hand (waddlers follow berries)
   * @param {boolean} ctx.spawning - whether random spawning is on
   * @throws {Error} when ctx misses day, lamp or the player's yaw, width or height
   */
  update(dt, ctx) {
    for (const [k, v] of [["ctx.day", ctx.day], ["ctx.lamp", ctx.lamp], ["ctx.player.yaw", ctx.player.yaw], ["ctx.player.w", ctx.player.w], ["ctx.player.h", ctx.player.h]]) if (typeof v !== "number") throw new Error(`mobs.update: ${k} must be a number`);
    this.spawnTimer += dt; this.hiveTimer += dt; this.time += dt;
    this.walkers = [...this.list.filter(w => w.frontier && !w.removed).map(w => w.body), ...(this.hooks.walkers?.() ?? [])];
    if (this.time >= this.gridAt) { this.grid.rebuild(this.list); this.gridAt = this.time + GRID_PERIOD; }
    ctx.playerSpeed = this.prevPlayer && dt > 0 ? Math.hypot(ctx.player.x - this.prevPlayer.x, ctx.player.z - this.prevPlayer.z) / dt : 0; // blocks per second
    this.prevPlayer = {x: ctx.player.x, z: ctx.player.z}; this.ctx = ctx;
    const realRules = rulesKeyOf(worldIdOf(this.world)) === "real"; // farm/numbers.js WORLD_RULES: the Frontier's husbandry rules
    const players = ctx.players ?? [ctx.player]; // each creature thinks about the nearest player given
    const local = ctx.player, due = [], crowd = [];
    for (const m of [...this.list]) {
      if (m.ridden && !m.removed && hazardStep(this, m, dt)) continue; // a mount takes the hazards its rider's weight carries it into (the rider takes the player's own)
      if (m.carcass && rotted(m, this.time)) { this.remove(m); continue; } // nobody butchered it
      if (m.removed || m.puppet || m.held || m.ridden) continue; // a puppet is another online player's creature: its owner thinks for it; a held one is nailed by a bolt or lifted by the gauntlet (arsenal/); a ridden one moves with its rider (farm/ride.js)
      const b = m.body;
      m.seen ??= this.time - dt; // its wait starts the first step it is due; without this a creature the budget never reached never grew a wait and starved
      ctx.player = nearestPlayer(players, b);
      const dist = Math.hypot(b.x - ctx.player.x, b.z - ctx.player.z);
      const keepNear = m.def.keepNear ?? DESPAWN_DISTANCE; // a kind may stay longer (the giants: 110)
      // hunt5 R1(a): under the real rules a wild deer stays while any person's body is near too (a hunter does not hunt empty land)
      if (dist > keepNear && !m.friend && !m.carcass && !m.bst?.squad && !m.mission && !(realRules && m.kind === "deer" && bodyWithin(this.walkers, b, keepNear))) { this.hooks.leaving?.(m); this.remove(m); continue; } // far away (a herd folds into a token, alive/herds.js); a mission's creature (fleet/missions.js) stays until the mission ends
      if (voidStep(this, m, this.rescuePet)) continue; // fell under the world floor: lost (a pet is brought back to the player)
      if (m.wild && this.stranded(m, dt, dist)) { this.hooks.leaving?.(m); this.remove(m); continue; } // left on a roof or other built floor (a herd folds into its token and comes back on the ground)
      const stand = this.hooks.stand?.(m); // a creature that fights another creature (a Buddy, or one a Buddy hit) thinks about it instead of a player (buddies/)
      due.push({m, dist: stand ? Math.hypot(b.x - stand.x, b.z - stand.z) : dist, player: stand ?? ctx.player, near: ctx.player, priority: (this.time - (m.seen ?? this.time - dt)) / (1 + dist / PRIORITY_DISTANCE)});
    }
    due.sort((a, c) => c.priority - a.priority);
    const start = performance.now();
    for (const {m, dist, player, near} of due) {
      if (m.removed) continue;
      ctx.player = player;
      m.seen = this.time;
      this.think(m, dt, ctx, dist);
      if (!m.removed && !m.ridden && isPresent(near) && keepApart(this.world, m, near, near === local ? this.hooks.pushPlayer : null)) crowd.push({m, near}); // never inside the player's body, whatever the AI did (a mount carries its rider: it is skipped)
      this.animate(m, dt);
      if (performance.now() - start > MOB_BUDGET_MS) break;
    }
    // a creature that pushed the player may have pushed it into another: the creatures in contact once more, so a crowd round the player leaves no overlap
    for (const {m, near} of crowd) if (!m.removed) keepApart(this.world, m, near, near === local ? this.hooks.pushPlayer : null);
    const spawnRound = this.spawnTimer >= SPAWN_PERIOD, hiveRound = this.hiveTimer >= HIVE_SCAN_PERIOD;
    if (spawnRound) this.spawnTimer = 0;
    if (hiveRound) this.hiveTimer = 0;
    for (const player of players) {
      ctx.player = player;
      if (spawnRound) { this.spawnPointsNear(ctx); if (ctx.spawning) { this.askSpawnRing(ctx.player); this.randomSpawn(ctx); } }
      if (hiveRound) this.checkHives(ctx);
    }
    ctx.player = local;
    enemyFrame(this, ctx);
    plagueFrame(this, dt, ctx);
  }

  /**
   * Command. Counts the seconds a wild creature has stood on a built floor (m.strandT, reset when it stands on natural ground, climbs or flies).
   * Returns true once it should go: STRAND_SECONDS on built floor, and farther than STRAND_HIDE from the player (it never vanishes in plain sight).
   *
   * @param {Mob} m @param {number} dt @param {number} dist - blocks to the nearest player
   * @returns {boolean}
   */
  stranded(m, dt, dist) {
    if (perches(m.kind, m.def) || m.friend || m.buddy || m.owner || standsOnNatural(this.world, m.body)) { m.strandT = 0; return false; }
    m.strandT += dt;
    return m.strandT >= STRAND_SECONDS && dist > STRAND_HIDE;
  }

  /** Command. Turns village spawn points near the player into gnomes. */
  spawnPointsNear(ctx) {
    for (const s of this.spawnPoints.values()) {
      if (this.deadSpawnKeys.has(s.key) || this.list.some(m => m.spawnKey === s.key)) continue;
      if (Math.hypot(s.x - ctx.player.x, s.z - ctx.player.z) > (s.radius ?? SPAWN_POINT_RADIUS)) continue; // a spawn point may name its own radius (the giants' use 100)
      if (s.reachY !== undefined && Math.abs(s.y - ctx.player.y) > s.reachY) continue; // the dungeon levels lie one under another: only the player's own level
      if (this.hooks.owns && !this.hooks.owns(s.x, s.z)) continue; // online: another player is nearer
      if (!this.mayLive(s.kind) || (s.shop && !allows(worldIdOf(this.world), `shop:${s.shop}`))) continue; // the world's profile (universe/profiles.js)
      if (ctx.player.dead && KINDS[s.kind]?.hostile) continue; // a hostile post (a lair, a dungeon room) wakes only for a player it may target; the friendly ones (villagers, shops) fill in for everyone
      if (this.world.getBlock(Math.floor(s.x), Math.floor(s.y), Math.floor(s.z)) < 0 || !spawnGate(this.world, s)) continue;
      const m = this.spawn(s.kind, s.x + 0.5, s.y, s.z + 0.5, {home: [s.x, s.z], spawnKey: s.key, shop: s.shop, plan: s.plan, variant: s.variant, guard: s.guard, flag: s.flag, folk: s.folk, role: s.role, colony: s.colony, presentation: s.presentation, ages: s.ages, hat: s.hat, household: s.household});
      if (s.scale) { m.health *= s.scale.health; m.maxHp = m.def.health * s.scale.health; m.tier = s.scale.tier; m.delve = s.scale.delve; } // a dungeon's creature: tougher by tier and delve level (dungeons/tier.js)
      if (s.was) { m.was = s.was; m.gen = s.gen ?? 0; } // a citizen of a fallen village: a zombie that can be cured back into what it was (plague/fallen.js)
    }
  }

  /**
   * Command (may send a question to the planner worker). The data of one chunk column that decides whether its spots are calm (enemies/calm.js `calmColumn`), from the world's planner
   * worker (planner.js), or null while the answer is on its way. A world without a planner worker (the stand-in worlds of node tests) works it out here, on the spot.
   */
  calmColumn(cx, cz) {
    const scout = this.world.scout;
    return scout ? scout.calmColumn(cx, cz, this.world.extras) : calmColumn(this.world.terrain, this.world.extras, cx, cz);
  }

  /**
   * Command (as `calmColumn`). Whether hostile creatures may not appear by themselves at the cell (enemies/calm.js): true or false, or null while the planner worker's answer is on its
   * way. (`calmPlace` asked the same on the page's thread: planning the structures of a cold cell there took seconds, in new country at the speed of a coaster.)
   */
  calmAt(x, y, z) {
    if (this.world.terrain.age) return false; // an Age has no structures
    const info = this.calmColumn(x >> 4, z >> 4);
    return info && calmByColumn(info, x, y, z, this.world.terrain.surfaceY(x, z));
  }

  /** Command (sends questions to the planner worker for the columns it does not know yet). Asks for every column a random spawn around the player can pick (SPAWN_MAX out), so the answer is there before the pick. */
  askSpawnRing(player) {
    if (this.world.terrain.age || !this.world.scout) return;
    const first = v => Math.floor((v - SPAWN_MAX) / CS), last = v => Math.floor((v + SPAWN_MAX) / CS);
    for (let cz = first(player.z); cz <= last(player.z); cz++) for (let cx = first(player.x); cx <= last(player.x); cx++) this.calmColumn(cx, cz);
  }

  /** Command. One random spawn attempt around the player: day animals on land, night animals, fish on water, cave creatures underground. */
  randomSpawn(ctx) {
    const a = Math.random() * Math.PI * 2, d = lerp(SPAWN_MIN, SPAWN_MAX, Math.random());
    const x = Math.floor(ctx.player.x + Math.cos(a) * d), z = Math.floor(ctx.player.z + Math.sin(a) * d);
    if (this.hooks.owns && !this.hooks.owns(x, z)) return; // online: another player is nearer, their game spawns here
    const col = this.world.column(x >> 4, z >> 4);
    if (!col || !col.ready) return;
    if (this.world.terrain.front || this.world.terrain.frontMission?.(x, z) != null) return; // the Front: soldiers come from the generator's posts (front/pieces.js), nothing spawns by chance
    if (this.world.terrain.cinder) { this.cinderSpawn(x, z); return; } // under the world's roof: its own table, no day or night (worlds/cinder/spawns.js)
    const night = ctx.timeOfDay > 0.5 && ctx.timeOfDay < 0.98;
    const airless = lifeless(this.world); // the Moon and the station: no Earth life, only the Moon's own creatures (space/creatures.js), and no caves to look for
    if (airless && !this.world.terrain.cube) return; // the Orbital Station: nothing lives in its halls
    const underground = !airless && ctx.player.y < 40 && Math.random() < 0.8;
    const inTube = airless && !!this.world.terrain.lavaTubes && ctx.player.y + TUBE_DEPTH < this.world.topY(Math.floor(ctx.player.x), Math.floor(ctx.player.z));
    let y, kind;
    if (inTube) { // under the Moon's ground: the Moon's creatures on the floor of the tube (the dark check below keeps them to the unlit parts)
      y = this.findCaveFloor(x, Math.floor(ctx.player.y), z);
      if (y === null) return;
      kind = moonKind(Math.random());
      if (ENEMY_KINDS[kind].fly) y += 1;
    } else if (underground) {
      const wetY = Math.random() < WET_TRY ? findWaterCell(this.world, x, Math.floor(ctx.player.y), z) : null;
      const lavaY = wetY === null && Math.random() < LAVA_TRY ? findLavaCell(this.world, x, Math.floor(ctx.player.y), z) : null;
      y = wetY ?? lavaY ?? this.findCaveFloor(x, Math.floor(ctx.player.y), z);
      if (y === null) return;
      if (!this.world.terrain.age) { const info = this.calmColumn(x >> 4, z >> 4); if (!info || inVastBox(info, x, y, z)) return; } // no wild cave creatures inside the big structures (vast/), a forced one of the world's requests too: their halls are lived in (an Age has none). No answer yet: no spawn this time
      const pool = y < DEEP_Y ? CAVE_FALLBACK.deep : CAVE_FALLBACK.shallow;
      kind = lavaY !== null ? biomeSpawn(this.world.terrain, x, y, z, pick, "lava") : wetY === null ? caveEnemy(this.world, x, y, z, pick) ?? pick(pool) : biomeSpawn(this.world.terrain, x, y, z, pick, true) ?? "cavefin"; // a deep biome's own creatures first (deep/biomes/spawns.js)
    } else {
      y = this.world.topY(x, z) + 1;
      if (y <= 1) return;
      const ground = this.world.getBlock(x, y - 1, z);
      if (ground < 0 || (ground > 0 && blocks[ground].liquid && blocks[ground].liquid !== "water")) return;
      const biome = BIOMES[col.biomes[(z & 15) * 16 + (x & 15)]];
      if (airless) { kind = moonSpawnKind(Math.random()); if (ENEMY_KINDS[kind].fly) y += 1; }
      else if (ground > 0 && blocks[ground].liquid) kind = pick(biome.water);
      else if (night) {
        const pool = nightPool(biome, isMothy(biome, BIOMES)); // zombies and nightkites come from the biome's own night row (biomes.js)
        kind = pick(pool);
        if (kind === "nightkite") y += 10 + Math.floor(Math.random() * 8);
        else y += 1;
      } else kind = pick(seasonalFauna(biome.fauna, biome.key, ctx.season).filter(([k]) => k !== "gnome")); // the biome's row, its local animals and the season's comings and goings (wild/fauna.js)
    }
    if (this.world.terrain.cube && !underground && !inTube && Math.random() < ALIEN_SHARE) { kind = alienKind(Math.random()); if (ENEMY_KINDS[kind].fly) y += 1; } // the Moon and the cube worlds: now and then an alien instead (space/aliens.js)
    kind = plagueKind(kind); // a wild zombie is now and then a runner, brute, spitter, bloater or armored one (plague/rules.js ZOMBIE_MIX)
    if (!kind || !this.mayLive(kind)) return;
    if (!KINDS[kind]) throw new Error(`randomSpawn: no creature kind "${kind}" (named by a deep biome's spawns?)`);
    const surface = !airless && !underground && !inTube;
    if (surface && !KINDS[kind].hostile && !ANIMAL_KINDS[kind] && !KINDS[kind].fly && !blocks[this.world.getBlock(x, y - 1, z)]?.liquid) { // a land creature of the day table: natural ground only (footing.js; animals have the same rule in spawnSpot)
      const feet = groundCellAt(this.world, x, z);
      if (feet === null) return;
      y = feet;
    }
    const shadowed = airless && this.world.terrain.shadowAt?.(x, z); // a permanently shadowed place of the Moon is dark at any hour (space/terrain.js)
    if ((KINDS[kind].hostile || KINDS[kind].dark) && !KINDS[kind].lit && !spawnDark(this.world.getLight(x, Math.floor(y), z), ctx.day) && !shadowed) return; // hostiles appear only in the dark (night outdoors, unlit caves and rooms), never in light: a torch keeps an area safe
    if (KINDS[kind].hostile && this.hooks.zoneAllows && !this.hooks.zoneAllows(x, Math.floor(y), z, KINDS[kind])) return; // the danger zones: none in the Safe home regions, tougher kinds only where the rating allows (bestiary/zones.js)
    if (KINDS[kind].hostile && this.calmAt(x, Math.floor(y), z) !== false) return; // no hostiles in built places that are not about fighting: the test facility, villages, halls (enemies/calm.js); null (no answer from the planner yet) spawns none this time
    if (ANIMAL_KINDS[kind]) { if (this.hooks.allowAnimals?.(kind, x, z) !== false) this.hooks.stocked?.(kind, x, z, this.spawnAnimals(kind, x, z).length); } // not near a herd that will come back, fewer where hunted (alive/herds.js)
    else if (ENEMY_KINDS[kind]) spawnEnemy(this, kind, x + 0.5, y, z + 0.5);
    else if (this.countNear(kind, x, z) < densityOf(kind)) this.spawn(kind, x + 0.5, y, z + 0.5, {wild: surface && !KINDS[kind].hostile});
  }

  /** Command. One spawn attempt in the Cinderlands at the column (x, z): the world's table picks the kind and the height; the density cap still applies. */
  cinderSpawn(x, z) {
    const s = cinderSpawnAt(this.world.terrain.cinder, x, z, Math.random());
    if (!s || !this.mayLive(s.kind) || this.countNear(s.kind, x, z) >= densityOf(s.kind)) return;
    if (ENEMY_KINDS[s.kind]) spawnEnemy(this, s.kind, s.x, s.y, s.z); else this.spawn(s.kind, s.x, s.y, s.z, {});
  }

  /** Query. How many creatures of a kind are within DENSITY_RADIUS blocks of (x, z). */
  countNear(kind, x, z) {
    return this.list.filter(m => m.kind === kind && Math.hypot(m.body.x - x, m.body.z - z) <= DENSITY_RADIUS).length;
  }

  /** Query. How many creatures of a kind stand within DENSITY_RADIUS blocks of (x, z) or are folded into a herd token there (`hooks.folded(kind, x, z, radius)`, alive/herds.js): a folded member still counts against a cap. */
  countNearWithFolded(kind, x, z) {
    return this.countNear(kind, x, z) + (this.hooks.folded?.(kind, x, z, DENSITY_RADIUS) ?? 0);
  }

  /**
   * Command. Spawns an animal, or its herd (animals.js GROUP_SIZE) spread over a few blocks around the column (x, z), sharing a group id.
   * Stops at the kind's density (KIND_CAP around the spot). Butterflies make their home at a flower close by when there is one.
   * @returns {Mob[]} what was spawned
   */
  spawnAnimals(kind, x, z) {
    const n = Math.min(groupSize(kind), densityOf(kind) - this.countNear(kind, x, z));
    if (n <= 0) return [];
    const group = n > 1 ? this.nextGroup++ : undefined, made = [];
    const look = SEA_LOOKS[kind] ? seaLook(kind, SEAS[seaOf(this.world.terrain, x, z)].key, Math.random()) : undefined, variant = look && {look}; // one look for the whole school
    let home = [x + 0.5, z + 0.5];
    const taken = new Set(); // cells a herd mate already stands on: two animals in one spot never separate (the steering has no direction between them)
    for (let i = 0; i < n; i++) {
      let spot = null;
      for (let tries = 0; tries < HERD_SPOT_TRIES && !spot; tries++) {
        const sx = x + (i ? Math.round((Math.random() - 0.5) * 2 * GROUP_SPREAD) : 0), sz = z + (i ? Math.round((Math.random() - 0.5) * 2 * GROUP_SPREAD) : 0), found = taken.has(`${sx},${sz}`) ? null : spawnSpot(this.world, kind, sx, sz);
        if (found) { spot = found; taken.add(`${sx},${sz}`); }
      }
      if (!spot) continue;
      if (kind === "butterfly" && !made.length) { const f = flowerNear(this.world, Math.floor(spot[0]), Math.floor(spot[1]), Math.floor(spot[2]), FLOWER_SEARCH); if (f) { spot[0] = f[0] + 0.5; spot[1] = f[1] + 1; spot[2] = f[2] + 0.5; } }
      if (!made.length) home = [spot[0], spot[2]];
      made.push(this.spawn(kind, spot[0], spot[1], spot[2], {group, home, wild: true, variant}));
    }
    return made;
  }

  /** Query. A y with air above a solid block near a start height (a cave floor), or null (y may be under 0 in the deep band). */
  findCaveFloor(x, y0, z) {
    for (let k = 0; k < 24; k++) {
      const y = clamp(y0 + Math.floor((Math.random() - 0.5) * 24), this.world.minY + 2, 100); // down to the world floor (the deep band's, or 0 in an Age)
      const here = this.world.getBlock(x, y, z), above = this.world.getBlock(x, y + 1, z), below = this.world.getBlock(x, y - 1, z);
      if (here === 0 && above === 0 && below > 0 && blocks[below].solid && !blocks[below].liquid) return y;
    }
    return null;
  }

  /** Command. Scans for hive blocks near the player and lets mites out. */
  checkHives(ctx) {
    const px = Math.floor(ctx.player.x), py = Math.floor(ctx.player.y), pz = Math.floor(ctx.player.z);
    const now = performance.now() / 1000;
    for (let y = py - HIVE_SCAN[1]; y <= py + HIVE_SCAN[1]; y++) for (let z = pz - HIVE_SCAN[2]; z <= pz + HIVE_SCAN[2]; z++) for (let x = px - HIVE_SCAN[0]; x <= px + HIVE_SCAN[0]; x++) {
      if (this.world.getBlock(x, y, z) !== ID.hive) continue;
      const key = `${x},${y},${z}`;
      if (now - (this.hiveCooldowns.get(key) ?? -1e9) < HIVE_COOLDOWN) continue;
      this.hiveCooldowns.set(key, now);
      this.hooks.sound("mob_mite_chitter", x, y, z);
      for (let k = 0; k < HIVE_MITES; k++) {
        const free = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dz]) => this.world.getBlock(x + dx, y, z + dz) === 0);
        if (free) this.spawn("mite", x + 0.5 + free[0], y, z + 0.5 + free[1]);
      }
    }
  }

  /** Query. Whether a creature stands under the day sky (daylight at least CALM_DAY and sky light at least CALM_SKY at its middle): the overworld day is calm. */
  inDaylight(m, ctx) {
    const b = m.body;
    return ctx.day >= CALM_DAY && this.world.getLight(Math.floor(b.x), Math.floor(b.y + b.h / 2), Math.floor(b.z)).sky >= CALM_SKY;
  }

  /** Command. One AI step. */
  think(m, dt, ctx, dist) {
    const b = m.body, p = ctx.player;
    m.age += dt; m.timer -= dt; m.cooldown = Math.max(0, m.cooldown - dt); m.flash = Math.max(0, m.flash - dt);
    m.fleeTimer = Math.max(0, m.fleeTimer - dt); m.stunned = Math.max(0, m.stunned - dt); m.talkCooldown = Math.max(0, m.talkCooldown - dt);
    m.provoked = Math.max(0, (m.provoked ?? 0) - dt);
    if (m.carcass) { this.settleCarcass(m, dt); return; }
    if (p.dead) { // anger is against a player it may hunt: it drops the moment the player goes creative or spectator (or dies); a hit still sets fleeTimer, so a struck animal still runs
      m.provoked = 0;
      if (m.hunting && (m.def.hostile || m.def.boss)) dropAggro(m); // a rush or a swing in progress is called off at once, not when its own timer runs out
    }
    m.hunting = !p.dead;
    if (m.injured) downStep(this, m, dt, p); // a pet that is down rests and whimpers; its kind's own AI below does not run (pets/down.js)
    else if (m.kind === "gnome" && this.downPets.size && m.shop !== "vet" && dist < HINT_RANGE && isPresent(p) && this.time >= (m.hintUntil ?? 0)) this.vetHint(m);
    const toP = Math.atan2(-(p.x - b.x), -(p.z - b.z)); // yaw that faces the player (yaw 0 faces -z)
    const water = isWaterId(this.world.getBlock(Math.floor(b.x), Math.floor(b.y + 0.2), Math.floor(b.z)));
    if (hazardStep(this, m, dt)) return; // air, burning, lava, thorns, suffocation and the fall: one step for every kind (hazards.js)
    if (m.buddy && this.hooks.buddyStep(m, dt)) return; // a Buddy moves itself, unless it fights with its kind's own moves (buddies/ai.js)
    let wantX = 0, wantZ = 0, speed = 0;
    const walk = (yaw, s) => { s = safeSpeed(this.world, m, yaw, s, dist); m.dir = yaw; wantX = -Math.sin(yaw) * s; wantZ = -Math.cos(yaw) * s; speed = s; }; // it does not walk off a cliff or into lava of its own will (hazards.js)
    const wanderHome = (radius, rest) => {
      const home = anchor(m), waits = settled(m); // its goal's spot (shelter, bed) or its home (alive/drives.js)
      if (waits) { radius = SHELTER_RADIUS; rest = SHELTER_REST; } // waiting out the rain or the night at its spot
      const away = Math.hypot(b.x - home[0], b.z - home[1]), pace = m.def.speed * (waits && away > radius ? TRAVEL_PACE : WANDER_PACE); // on its way to a spot it walks on
      if (m.timer <= 0) {
        if (m.state === "walk") { m.state = "idle"; m.timer = waits && away > radius ? 0 : rest[0] + Math.random() * rest[1]; } // on its way to a spot: no rest between legs
        else if (waits && away <= radius) { m.timer = rest[0] + Math.random() * rest[1]; return; } // stay put
        else {
          m.state = "walk"; m.timer = 1.5 + Math.random() * 3;
          if (away > radius) m.timer = Math.min(m.timer, away / pace); // heading home: stop on arrival, not past it
          m.dir = away > radius ? Math.atan2(-(home[0] - b.x), -(home[1] - b.z)) : Math.random() * Math.PI * 2;
        }
      }
      if (m.state === "walk") walk(m.dir, pace);
    };
    const from = m.fleeFrom ?? p; // what it runs from: a creature it saw or a sound it heard (alive/reactions.js), else the player
    const flee = () => { walk(Math.atan2(from.x - b.x, from.z - b.z) + Math.sin(m.age * 3) * 0.4, m.def.speed * 1.9); };
    const looking = react(this, m); // it noticed something: stand and face it, its own AI waits
    settleGoal(m, this.time); // flee > shelter > bed > wander, without flipping back and forth (alive/drives.js)
    if (looking) { m.dir = Math.atan2(-(m.look.x - b.x), -(m.look.z - b.z)); m.state = "idle"; }
    const idleSound = (period) => { if (Math.random() < dt / (period * callSpacing(m.goal)) && dist < 24) { this.hooks.sound(m.def.snd.idle, b.x, b.y + 0.5, b.z, {pitch: voicePitch(m.id)}); this.hooks.called?.(m); } }; // its own pitch, seldom at rest; a mate may answer (alive/voice.js)

    const catScared = (m.catScared ?? 0) > 0; // a tame cat hissed at it (cats/index.js scareFoes): it runs from the cat and takes no step of its own
    if (catScared) { m.catScared -= dt; flee(); }
    if (!looking && !catScared && !m.injured) switch (m.kind) {
      case "gnome": {
        if (m.escort && escortStep({m, mobs: this, dist, toP, walk})) break; // a courier walks with the player, or runs (deep/folk/escort.js); fighting is the soldier's step
        if (m.soldier && soldierStep({m, mobs: this, dt, ctx, dist, toP, walk})) break; // a soldier at war with a foe (alive/soldiers.js); at peace it goes on below
        const life = m.fleeTimer <= 0 ? this.hooks.life?.(m, dt, dist) : null; // its day: to bed, asleep, to a meal, eating (alive/life.js)
        const job = !life && m.job && !m.wary && m.fleeTimer <= 0 ? this.hooks.job?.(m, dt) : null; // at its trade: walks to its spot, works there (occupations/runtime.js)
        if (m.fleeTimer > 0) flee();
        else if (life) { if (life.yaw !== undefined) { m.state = "walk"; walk(life.yaw, life.speed); } else { m.state = life.state; m.dir = life.face; } }
        else if (dist < 6 && isPresent(p) && m.wary) { m.state = "idle"; walk(Math.atan2(p.x - b.x, p.z - b.z), m.def.speed * WARY_PACE); } // its village lost someone to you: it steps back, no greeting
        else if (job) {
          if (job.yaw !== undefined) walk(job.yaw, job.speed); else { m.state = "work"; m.dir = job.face; }
          if (m.talkCooldown <= 0 && dist < 4.5 && isPresent(p)) { m.talkCooldown = 30; this.hooks.sound("mob_gnome_hello", b.x, b.y + 1, b.z); this.hooks.say(`${m.job.tag} says hello`); } // it keeps working and says its name and trade
        } else if (dist < 6 && isPresent(p) && !m.shop) { // a shopkeeper does not wave: it carries on with its job in front of the customer (the shop branch below)
          m.state = "greet"; m.dir = toP;
          if (m.talkCooldown <= 0 && dist < 4.5) { m.talkCooldown = 30; this.hooks.sound("mob_gnome_hello", b.x, b.y + 1, b.z); if (m.gnomeName) this.hooks.say(`${m.job?.tag ?? (m.soldier ? soldierTag(m.gnomeName) : m.gnomeName)} says hello`); } // a village gnome says its name (alive/villages.js)
        } else if (m.shop) { // a shopkeeper stays at its counter and works (shops/runtime.js keepPose)
          const hx = m.home[0] + 0.5 - b.x, hz = m.home[1] + 0.5 - b.z;
          if (Math.hypot(hx, hz) > KEEPER_SLACK) { m.state = "walk"; walk(Math.atan2(hx, hz), m.def.speed * WARY_PACE); } else { m.state = "work"; if (dist < 14 && isPresent(p)) m.dir = toP; }
          idleSound(14);
        } else { if (m.state === "greet" || m.state === "work") m.state = "idle"; wanderHome(m.homeRadius ?? 10, [1.5, 3]); idleSound(14); } // residents of the big structures keep near their routine's spot (vast/residents.js sets homeRadius)
        break;
      }
      case "fluffback": {
        if (m.fleeTimer > 0) flee(); else { wanderHome(14, [2, 5]); idleSound(12); }
        break;
      }
      case "puddlehop": {
        if (m.timer <= 0) {
          m.timer = 0.7 + Math.random() * 1.6;
          if (m.fleeTimer > 0) m.dir = toP + Math.PI + (Math.random() - 0.5);
          else if (Math.random() < 0.4) m.dir = Math.random() * Math.PI * 2;
          if ((b.onGround || water) && safeSpeed(this.world, m, m.dir, m.def.speed, dist) > 0) { hopTo(m, m.dir, m.def.speed, water ? 3.2 : 6); this.hooks.sound(m.def.snd.idle, b.x, b.y, b.z, {volume: 0.5}); }
        }
        break;
      }
      case "waddler": {
        const follows = ctx.heldKey === "berries" && dist < 14 && dist > 2;
        if (m.fleeTimer > 0) flee();
        else if (follows) walk(toP, m.def.speed * 1.3);
        else { wanderHome(12, [2, 5]); idleSound(10); }
        const under = this.world.getBlock(Math.floor(b.x), Math.floor(b.y - 0.1), Math.floor(b.z));
        m.sliding = under > 0 && (blocks[under].slip || blocks[under].key.includes("snow")) && speed > 0.1;
        if (m.sliding) { wantX *= 1.6; wantZ *= 1.6; }
        break;
      }
      case "glowmoth": {
        if (m.timer <= 0) { m.timer = 1 + Math.random() * 2; m.dir = Math.random() * Math.PI * 2; m.climb = (Math.random() - 0.5) * 1.5; }
        walk(m.dir, m.def.speed);
        b.vy += ((m.climb ?? 0) - b.vy) * Math.min(1, dt * 2);
        if (Math.random() < dt * 5) this.hooks.particles.add([b.x, b.y + 0.2, b.z], [(Math.random() - 0.5) * 0.3, -0.1, (Math.random() - 0.5) * 0.3], [0.55, 1, 0.85], 0.05, 1.2, 0.05);
        if (Math.random() < dt / 9 && dist < 16) this.hooks.sound(m.def.snd.idle, b.x, b.y, b.z, {volume: 0.4});
        break;
      }
      case "mite": { // walks up, rears with a loud chitter and a flaring ember (the tell), bites once, scuttles off to rest; mites near you take turns
        const M = MITE;
        if (m.state === "rear") {
          m.yaw += angleDiff(toP, m.yaw) * Math.min(1, dt * 10);
          if (m.timer <= 0) {
            if (dist < M.reach && Math.abs(p.y - b.y) < 1.6 && !p.dead) { this.hooks.hurtPlayer(M.damage, b.x, b.z, M.knock, "mite"); this.hooks.sound("mob_mite_bite", b.x, b.y, b.z); }
            m.state = "scuttle"; m.timer = M.rest; m.cooldown = M.rest;
          }
        } else if (m.state === "scuttle") { walk(toP + Math.PI + Math.sin(m.age * 3 + m.id) * 0.6, m.def.speed); if (m.timer <= 0) m.state = "idle"; }
        else if (dist < M.sight && !p.dead) {
          walk(toP + Math.sin(m.age * 2 + m.id) * 0.2, m.def.speed);
          if (dist < M.near && Math.abs(p.y - b.y) < 1.6 && m.cooldown <= 0 && !this.list.some(o => o !== m && o.kind === "mite" && (o.state === "rear" || o.state === "scuttle") && Math.hypot(o.body.x - p.x, o.body.z - p.z) < M.sight)) { // one mite at a time: the others wait until it has bitten and run off
            m.state = "rear"; m.timer = M.rear; this.hooks.sound(m.def.snd.idle, b.x, b.y, b.z, {volume: 1});
          }
          if (b.hitWall && b.onGround) { b.vy = 6; b.onGround = false; }
        } else wanderHome(8, [0.5, 1.5]);
        if (Math.random() < dt / 6 && dist < 24) this.hooks.sound(m.def.snd.idle, b.x, b.y, b.z, {volume: 0.5});
        break;
      }
      case "sporeling": {
        const range = 7, spit = 14, calm = this.inDaylight(m, ctx) && !(m.provoked > 0); // under the day sky it leaves you alone unless you hit it
        if (calm) { wanderHome(8, [2, 4]); m.puff = Math.max(0, (m.puff ?? 0) - dt); break; }
        if (dist < range && !p.dead) walk(toP + Math.PI + Math.sin(m.age) * 0.5, m.def.speed * 1.2);
        else if (dist < spit && !p.dead) {
          m.dir = toP; walk(toP + Math.PI / 2 * (Math.sin(m.age * 0.4) > 0 ? 1 : -1), m.def.speed * 0.5);
          if (m.cooldown <= 0) {
            m.cooldown = 2.6; m.puff = 0.4;
            this.hooks.sound("mob_sporeling_puff", b.x, b.y + 0.9, b.z);
            const o = [b.x, b.y + 1.0, b.z], dx = p.x - o[0], dy = p.y + 1.1 - o[1], dz = p.z - o[2], len = Math.hypot(dx, dy, dz), speedS = 13;
            this.hooks.shoot({x: o[0], y: o[1], z: o[2], vx: dx / len * speedS, vy: dy / len * speedS + len * 0.12, vz: dz / len * speedS, damage: 2, kind: "spore", by: m.kind});
          }
        } else wanderHome(8, [2, 4]);
        m.puff = Math.max(0, (m.puff ?? 0) - dt);
        break;
      }
      case "boulderback": {
        if (p.dead && (m.state === "windup" || m.state === "charge")) { m.state = "idle"; m.timer = 0; } // a rush is called off when the player is no longer a target
        if (m.state === "windup") {
          m.dir = toP; if (m.timer <= 0) { m.state = "charge"; m.timer = 1.3; this.hooks.sound("mob_boulderback_stomp", b.x, b.y, b.z); m.dir = toP; }
        } else if (m.state === "charge") {
          walk(m.dir, 11);
          if (dist < 1.6 && Math.abs(p.y - b.y) < 1.8 && m.cooldown <= 0) { m.cooldown = 1.5; this.hooks.hurtPlayer(7, b.x, b.z, 9, "boulderback"); m.state = "rest"; m.timer = 2.2; m.stunned = 0; }
          else if (m.timer <= 0 || b.hitWall) { m.state = "rest"; m.timer = 2.5; m.stunned = 2; this.hooks.sound("mob_boulderback_stomp", b.x, b.y, b.z, {volume: 0.6}); }
        } else if (m.state === "rest") { if (m.timer <= 0) m.state = "idle"; }
        else {
          const aggro = ((dist < 8 && !this.inDaylight(m, ctx)) || m.provoked > 0) && dist < 26 && !p.dead; // under the day sky it charges only when hit
          if (aggro) { m.state = "windup"; m.timer = 0.9; this.hooks.sound("mob_boulderback_grumble", b.x, b.y, b.z); m.dir = toP; }
          else { wanderHome(14, [3, 6]); idleSound(14); }
        }
        break;
      }
      default: {
        const ai = ENEMY_AI[m.kind] ?? ANIMAL_AI[m.kind];
        if (!ai) throw new Error(`mobs: no AI for ${m.kind}`);
        const face = yaw => { m.dir = yaw; m.yaw += angleDiff(yaw, m.yaw) * Math.min(1, dt * 8); };
        if (ai({mobs: this, m, dt, ctx, dist, toP, water, walk, wanderHome, flee, idleSound, face})) return;
      }
    }

    // steering to velocity
    const flying = !!m.def.fly;
    if (speed > 0.05 && !flying && !water && avoids(m)) { const w = steerAround(this, m, wantX, wantZ); wantX = w.x; wantZ = w.z; } // round the neighbours, never through them (alive/crowd.js)
    if (m.kind !== "puddlehop" && m.state !== "dive") {
      const accel = (flying ? 6 : b.onGround ? 22 : 5) * dt;
      b.vx += clamp(wantX - b.vx, -accel, accel); b.vz += clamp(wantZ - b.vz, -accel, accel);
    } else if (m.kind === "puddlehop" && b.onGround) { b.vx *= 0.6; b.vz *= 0.6; }
    if (flying) { /* flyers steer vy in their own branch */ }
    else if (water) { b.vy += clamp((m.kind === "puddlehop" ? 0.5 : 2.2) - b.vy, -20 * dt, 20 * dt); }
    else b.vy = Math.max(b.vy - FALL_ACCEL * (this.world.terrain?.gravityScale ?? 1) * dt, -45);
    // jump over one-block steps, and out of water at a bank (a swimmer is never on the ground, so it could not leave a pond)
    if (!flying && b.hitWall && (b.onGround || water) && speed > 0.2 && m.kind !== "puddlehop" && m.state !== "rest") { b.vy = m.def.jump ?? (m.kind === "boulderback" ? 7 : 7.4); b.onGround = false; }
    moveBody(this.world, b, b.vx * dt, b.vy * dt, b.vz * dt, {step: m.def.step ?? (m.kind === "boulderback" ? 1.05 : 0.6)});
    if (b.hitWall) { b.vx *= 0.5; b.vz *= 0.5; }
    const heading = flying ? Math.atan2(-b.vx, -b.vz) : m.dir; // a flyer turns slowly (low accel), so it faces where it moves, not where it wants to go: no sideways drift
    if (Math.abs(b.vx) + Math.abs(b.vz) > 0.1 && speed > 0.05 && m.state !== "dive") m.yaw += angleDiff(heading, m.yaw) * Math.min(1, dt * 8);
    else if (m.state === "greet" || m.state === "windup" || m.state === "work" || m.state === "eat" || m.state === "queue" || m.state === "cook" || m.state === "camp" || looking) m.yaw += angleDiff(m.dir, m.yaw) * Math.min(1, dt * 10);
    m.speedNow = Math.hypot(b.vx, b.vz);
  }

  /** Command. Poses the model from its state and lights it. */
  animate(m, dt) {
    const b = m.body, g = m.model.group, P = m.model.parts;
    const mo = stepMotion(m.motion ??= newMotion(), b, m.yaw, turnRateFor(b.h), dt, {free: !!(m.ridden || m.sitting), squash: !m.def.fly && !m.def.water}); // the model follows the body smoothly (motion.js); the body and m.yaw stay as the AI left them
    const commanded = m.speedNow; // the legs go by the distance really walked (a creature against a wall does not tread the air); the AI's own speed is given back below
    if (dt > 0) m.speedNow = mo.moved / dt;
    m.phase += m.speedNow * dt * (m.kind === "boulderback" ? 2.6 : 4.2);
    const swing = Math.sin(m.phase) * clamp(m.speedNow * 0.35, 0, 0.9);
    // yaw: the model faces -z at yaw 0; mob.yaw is the heading in the same convention
    g.position.set(b.x, b.y + mo.offset, b.z);
    g.rotation.y = mo.yaw;
    g.rotation.z = 0; g.rotation.x = 0;
    applyScale(mo, g);
    const set = (name, rx, ry = 0, rz = 0) => { if (P[name]) P[name].rotation.set(rx, ry, rz); };
    switch (m.kind) {
      case "gnome":
        if (m.life && this.hooks.lifePose?.(m, g, P, set)) break; // asleep, eating, stirring a pot (alive/life.js)
        if (m.state === "work" && !m.job?.act && this.hooks.keepPose?.(m, P, set)) break; // a shopkeeper at its counter (shops/acts.js), unless it is at a job act (occupations/poses.js)
        set("legL", swing); set("legR", -swing);
        set("armL", -swing * 0.8); set("armR", ...armRightPose(m.state, m.age, swing * 0.8)); // a wave and a thrust reach forward (people/gesture.js)
        set("head", 0, m.state === "greet" ? Math.sin(m.age * 2) * 0.2 : 0);
        if (m.job) this.hooks.jobPose?.(m, P, set); // a trade's work pose, tool and carried goods (occupations/poses.js)
        break;
      case "fluffback":
        set("legFL", swing); set("legBR", swing); set("legFR", -swing); set("legBL", -swing);
        set("head", m.state === "idle" ? 0.7 + Math.sin(m.age * 3) * 0.1 : 0);
        break;
      case "puddlehop": {
        const air = b.onGround ? 0 : 1;
        set("legL", -0.9 * air); set("legR", -0.9 * air);
        g.rotation.x = clamp(-b.vy * 0.05, -0.4, 0.4);
        if (P.body) P.body.scale.y = b.onGround ? 1 + Math.sin(m.age * 4) * 0.04 : 1.1;
        break;
      }
      case "waddler":
        if (m.sliding) { g.rotation.x = -1.3; P.root.position.y = b.y; set("flipL", 0, 0, 1.2); set("flipR", 0, 0, -1.2); }
        else { g.rotation.z = Math.sin(m.phase) * 0.12 * clamp(m.speedNow, 0, 1); set("footL", swing * 0.6); set("footR", -swing * 0.6); set("flipL", 0, 0, 0.3 + Math.abs(swing)); set("flipR", 0, 0, -0.3 - Math.abs(swing)); }
        break;
      case "glowmoth": {
        const flap = Math.sin(m.age * 40) * 0.9;
        set("wingL", 0, 0, flap); set("wingR", 0, 0, -flap);
        g.position.y += Math.sin(m.age * 3) * 0.05;
        break;
      }
      case "mite":
        for (const k of ["0", "1", "2"]) for (const s of ["-1", "1"]) set(`leg${k}${s}`, 0, Math.sin(m.phase * 1.5 + Number(k) * 2 + (s === "1" ? 1.6 : 0)) * 0.5, 0);
        g.rotation.z = Math.sin(m.age * 12) * 0.03;
        g.rotation.x = m.state === "rear" ? 0.6 : 0; // the tell: it rears its head up
        if (P.ember) { const flare = m.state === "rear" ? 1.6 + Math.sin(m.age * 30) * 0.2 : 1; P.ember.scale.set(flare, flare, flare); }
        break;
      case "sporeling":
        set("legL", swing); set("legR", -swing);
        if (P.cap) P.cap.scale.set(1 + (m.puff ?? 0) * 0.5, 1 - (m.puff ?? 0) * 0.4, 1 + (m.puff ?? 0) * 0.5);
        g.rotation.z = Math.sin(m.age * 2) * 0.04;
        break;
      case "boulderback":
        set("legFL", swing); set("legBR", swing); set("legFR", -swing); set("legBL", -swing);
        set("head", m.state === "windup" ? 0.5 + Math.sin(m.age * 30) * 0.05 : m.state === "rest" ? 0.6 : 0);
        g.rotation.x = m.state === "charge" ? 0.12 : 0;
        break;
      default: (ENEMY_ANIM[m.kind] ?? animateAnimal)(m, {b, g, P, set, swing});
    }
    m.speedNow = commanded;
    if (m.injured || m.carcass) downPose(m, g); // on its side on the ground, over whatever pose its kind made (pets/down.js)
    // light and hurt flash
    const l = this.world.getLight(Math.floor(b.x), Math.floor(b.y + b.h * 0.5), Math.floor(b.z));
    cellLight(m.model.lit, l, m.def.water ? WATER_MIN_LIGHT * minLightScale() : 0); // the shader lights the creature like the blocks of its cell
    this.blob(m, l.sky / 15);
    const f = m.flash > 0 ? 1 : 0;
    m.model.lit.color.setRGB(1 + f * FLASH_RED, 1 - f * FLASH_FADE, 1 - f * FLASH_FADE);
    m.model.bright.color.setRGB(1, 1, 1);
    enemyTint(m);
    plagueTint(m);
  }

  /**
   * Command. Puts the blob shadow under a creature through the game's hooks (shaders/blob.js; no hooks, no blobs, as in tests): none for a creature in water or one you cannot see.
   * @param {Mob} m @param {number} sky - sky light of its cell 0..1
   */
  blob(m, sky) {
    if (!this.hooks.blob) return;
    const b = m.body;
    if (!m.model.group.visible || m.def.water || isWaterId(this.world.getBlock(Math.floor(b.x), Math.floor(b.y + BLOB_WATER_PROBE), Math.floor(b.z)))) { this.hooks.unblob(m); return; }
    this.hooks.blob(m, b, {width: b.w, height: b.h}, sky);
  }

  /**
   * Command. The player's right click on a creature (befriend or sit a dog).
   * @param {Mob} m
   * @param {string|undefined} heldKey - item key in hand
   * @returns {boolean} true when the click was used
   */
  interact(m, heldKey) { return plagueUse(this, m, heldKey) || (m.def.interact?.(this, m, heldKey) ?? enemyUse(this, m, heldKey) ?? (petClick(this, m, heldKey) || interactAnimal(this, m, heldKey, this.ctx.player))); } // a kind may take the click itself (def.interact: fleet/marines.js recruits; an enemy entry's `use`: the Moon's Coin-Op Cheese Robot); the Antidote cures first (plague/infection.js)

  /** Query. Friends as save data: [{kind, name, color, sit}]. */
  friendsJson() { return friendsToJson(this); }

  /** Command. Brings saved friends back next to the player. */
  restoreFriends(saved, player) {
    const made = restoreFriends(this, saved, player);
    made.forEach((m, i) => { if (saved[i].injured) { downPet(this, m); m.health = saved[i].health ?? m.health; } }); // a pet that was down when you saved is down still (pets/down.js)
  }

  /** Command. Called by the game each frame: how bright daylight is now (0 night .. 1 noon). Kept for other readers of `skyScale`; the creature shader takes the daylight from the renderer uniforms. */
  setSkyScale(v) { this.skyScale = v; }

  /**
   * Query (reuses its output). Lights of the glowing creatures nearest to a point, nearest first, for the dynamic light list: [x, y, z, radius].
   * Runs every frame, so it builds nothing: the nearest `maxCount` are kept by insertion in fixed buffers, and the returned list and its
   * entries are the same arrays every call (valid until the next call; the renderer copies them into its uniforms at once).
   * @param {number[]} near - [x, y, z] @param {number} maxCount
   * @returns {number[][]}
   */
  lights(near, maxCount) {
    const best = this.lightBest, dist = this.lightDist, out = this.lightOut;
    let n = 0;
    for (const m of this.list) {
      if (!m.def.light) continue;
      const dx = m.body.x - near[0], dz = m.body.z - near[2], d = Math.sqrt(dx * dx + dz * dz); // not Math.hypot: it allocates in V8
      if (n === maxCount && !(d < dist[n - 1])) continue;
      let i = n < maxCount ? n++ : n - 1;
      for (; i > 0 && dist[i - 1] > d; i--) { dist[i] = dist[i - 1]; best[i] = best[i - 1]; }
      dist[i] = d; best[i] = m;
    }
    out.length = n;
    for (let i = 0; i < n; i++) {
      const l = this.lightPool[i] ??= [0, 0, 0, 0], b = best[i].body;
      l[0] = b.x; l[1] = b.y + 0.3; l[2] = b.z; l[3] = best[i].def.light;
      out[i] = l;
    }
    best.length = n; // drop references to creatures past the nearest n
    return out;
  }
}

/**
 * Natural spawning density of each kind: how many it keeps within DENSITY_RADIUS of a spawn spot (see DENSITY_RADIUS). It is the stop of the spawn loop (without a density the loop would
 * fill the world), tuning and not a technical limit: it never limits how many exist. Gnomes have no entry: they are not a natural spawn (the wild day table leaves them out and villages
 * place them), and an old entry of 12 (from the first version, where it was a cap on all gnomes in the world; a2b1f6c6 made it a density) never applied to anything.
 */
const KIND_CAP = {fluffback: 8, puddlehop: 6, waddler: 7, glowmoth: 6, mite: 6, sporeling: 5, boulderback: 3, ...ANIMAL_CAP, ...ENEMY_CAP};

/**
 * Query. The natural density of a kind (KIND_CAP). A kind that spawns naturally without one is a bug: it throws, so the kind does not silently stop spawning.
 * @param {string} kind
 * @returns {number}
 * @example densityOf("sheep") // 10
 */
function densityOf(kind) {
  if (KIND_CAP[kind] === undefined) throw new Error(`mobs: no natural spawn density for "${kind}" (KIND_CAP)`);
  return KIND_CAP[kind];
}

/** Causes of harm that are not creatures, as the death card says them. */
const CAUSES = {blast: "an explosion", radiation: "radiation", fall: "a fall", drown: "drowning", burn: "burning", sunlight: "the sun", cold: "the cold", ...DUNGEON_CAUSES}; // fall, drown and burn: the causes Player.hurt names

/**
 * Pure function. What a hurt tag (game.hurtPlayer) is called on the death card: a creature's name, or another cause; null when unknown.
 * Projectiles carry the kind of the creature that fired them (`by`), so a spore names the sporeling.
 *
 * @param {string} tag
 * @returns {string|null}
 * @example causeName("zombie") // "Zombie"
 * @example causeName("blast") // "an explosion"
 * @example causeName("drown") // "drowning"
 * @example causeName("no_such_thing") // null
 */
export const causeName = tag => KINDS[tag]?.name ?? CAUSES[tag] ?? null;

/** Pure function. Picks a key from [[key, weight], ...]; undefined for an empty list. @example pick([["a", 1]]) // "a" */
function pick(pairs) {
  const total = pairs.reduce((s, [, w]) => s + w, 0);
  let r = Math.random() * total;
  for (const [k, w] of pairs) { r -= w; if (r <= 0) return k; }
  return pairs.length ? pairs[pairs.length - 1][0] : undefined;
}
