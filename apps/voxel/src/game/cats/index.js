/**
 * Cats: what a cat does that a dog does not. A fish wins a wild cat (animals.js COMPANION, `isFishFood`), and a friend cat follows you,
 * sits when you tell it, rubs against your legs and purrs when you stand still, curls up to sleep (on a bed when one is near) when you
 * rest, hisses at the small night monsters near you so they run (`scareFoes`), and now and then leaves a gift at your feet. Kittens
 * grow up. The house cat is animals.js `cat`; the wild cats (ocelot, lynx, leopard) are bestiary kinds (cats/wild.js) that call `friendCat`
 * once tamed, so every tame cat behaves the same. The AI is a few cheap checks per second: no scan runs while a cat has nothing to do.
 */
import {blocks} from "../blocks.js";
import {teleportNear, isLoadedAt, hdist} from "../animals.js";
import {giftFor, wantsSleep, KITTEN_SECONDS} from "./rules.js";
import {isPresent} from "../targeting.js";

/** Friend cat: keeps this far from you (blocks), runs when farther than RUN, teleports beyond TELEPORT, hurries at these multiples of its speed. */
const FOLLOW = 2.5, RUN = 8, TELEPORT = 40, TROT = 1.2, SPRINT = 1.8;
/** Rubbing: you stand still (blocks per second under STILL) and it is within RUB_RANGE; it walks up to RUB_TOUCH and circles you at CIRCLE times its speed. */
const STILL = 0.6, RUB_RANGE = 4, RUB_TOUCH = 0.9, CIRCLE = 0.5;
/** Sleep: a bed within BED_RADIUS blocks is a cat's first choice; it gives up walking to one after BED_GIVE_UP s and rescans every BED_SCAN_EVERY s. */
const BED_RADIUS = 6, BED_GIVE_UP = 10, BED_SCAN_EVERY = 5;
/** Purr (s between purrs) awake and asleep; a heart now and then while it rubs; a sleeper's "z" puff every this many seconds. */
const PURR_EVERY = 9, SLEEP_PURR_EVERY = 14, HEART_EVERY = 7, ZZZ_EVERY = 2.5;
/** Gifts: on average one every RUB_GIFT_MEAN seconds while it rubs against you, and one every FOLLOW_GIFT_MEAN while it walks beside you. */
const RUB_GIFT_MEAN = 90, FOLLOW_GIFT_MEAN = 240;
/** Scaring: every SCARE_EVERY s a friend cat sends the small monsters within SCARE_RADIUS running for SCARE_SECONDS, and arches its back for HISS_SECONDS. */
const SCARE_EVERY = 0.5, SCARE_RADIUS = 8, SCARE_SECONDS = 4, HISS_SECONDS = 1.2;

/** Monsters a cat sends running: undead and small crawlers. (Big ones, bosses and fliers do not care about a cat.) */
export const SCARED_KINDS = new Set(["zombie", "mite", "sporeling", "mudmaw", "dripfang", "puffcap", "column_adder", "wickimp", "vampire_thrall"]);

/** Query (a grid test, kept constant so no closure is made per call). Whether a creature is a monster a cat scares and is not running already. */
const SCARABLE = o => SCARED_KINDS.has(o.kind) && !o.friend && !o.buddy && !(o.catScared > 0) && !o.removed;

/** Block ids of beds (furniture with `station: "cot"`), made on first use. */
let bedIds = null;
const isBed = id => (bedIds ??= new Set(blocks.filter(b => b.station === "cot").map(b => b.id))).has(id);

/**
 * Query. The nearest bed within BED_RADIUS blocks of a point, as {x, y, z (cell), top (feet height on the mattress)}, or null.
 *
 * @param {object} world - getBlock(x, y, z)
 * @param {{x: number, y: number, z: number}} at - feet position
 * @returns {{x: number, y: number, z: number, top: number}|null}
 */
export function findBed(world, at) {
  const cx = Math.floor(at.x), cy = Math.floor(at.y), cz = Math.floor(at.z);
  let best = null, bestD = Infinity;
  for (let dx = -BED_RADIUS; dx <= BED_RADIUS; dx++) for (let dz = -BED_RADIUS; dz <= BED_RADIUS; dz++) for (let dy = -1; dy <= 2; dy++) {
    const id = world.getBlock(cx + dx, cy + dy, cz + dz);
    if (id <= 0 || !isBed(id)) continue;
    const d = dx * dx + dz * dz + dy * dy;
    if (d < bestD) { bestD = d; best = {x: cx + dx, y: cy + dy, z: cz + dz, id}; }
  }
  if (!best) return null;
  const tops = blocks[best.id].boxes.map(box => box[4]);
  return {x: best.x, y: best.y, z: best.z, top: best.y + Math.max(...tops) / 16}; // boxes are in 16ths of a block
}

/** Command. A few specks above a cat: hearts (pink), "z" (pale blue). */
const speck = (mobs, m, rgb, count, life) => { const b = m.body; mobs.hooks.particles.burst([b.x, b.y + b.h + 0.1, b.z], rgb, count, 0.3, 0.07, life, -0.3); };
const HEARTS = [1, 0.35, 0.5], ZZZ = [0.75, 0.8, 1];

/** Command. Plays a voice of the cat at its body. */
const voice = (mobs, m, name, volume = 1) => mobs.hooks.sound(name, m.body.x, m.body.y + 0.3, m.body.z, {volume});

/**
 * Command. Sends the small monsters round a friend cat running (they take no cat step for SCARE_SECONDS: mobs.js `think` makes them flee) and
 * arches the cat's back. Marks each with `catScared` and where to run from.
 * @param {object} ai - the AI context (mobs.js `think`)
 */
function scareFoes(ai) {
  const {mobs, m, dt} = ai, b = m.body;
  m.hiss = Math.max(0, (m.hiss ?? 0) - dt);
  m.scareT = (m.scareT ?? 0) - dt;
  if (m.scareT > 0) return;
  m.scareT = SCARE_EVERY;
  let scared = false;
  for (let foe = mobs.grid.nearest(b.x, b.z, SCARE_RADIUS, SCARABLE, m); foe; foe = mobs.grid.nearest(b.x, b.z, SCARE_RADIUS, SCARABLE, m)) {
    foe.catScared = SCARE_SECONDS; foe.fleeFrom = {x: b.x, z: b.z}; scared = true;
  }
  if (scared) { m.hiss = HISS_SECONDS; voice(mobs, m, "mob_cat_hiss", 0.8); }
}

/**
 * Command. Drops a rare gift at the player's feet and says so.
 * @param {object} ai
 */
function bringGift(ai) {
  const {mobs, m, ctx} = ai, g = giftFor(Math.random()), p = ctx.player;
  mobs.hooks.drop(g.key, g.n, p.x, p.y + 0.5, p.z);
  voice(mobs, m, "mob_cat_trill", 0.9); speck(mobs, m, HEARTS, 8, 1);
  mobs.hooks.say(`${m.name} brings you a gift`);
}

/**
 * Command. One step of a friend cat (any kind of cat, tame): see the top of this file. Walks by `ai.walk` (mobs.js carries out the steering), so
 * the caller returns false. Sets `m.state` to "idle", "walk", "rub" or "sleep".
 *
 * @param {object} ai - the AI context of mobs.js `think` ({mobs, m, dt, ctx, dist, toP, walk, face})
 */
export function friendCat(ai) {
  const {mobs, m, dt, ctx, dist, toP, walk, face} = ai, b = m.body, p = ctx.player, speed = m.def.speed;
  m.sitting = !!m.sit; m.crouch = false;
  if (m.variant.young && m.age > KITTEN_SECONDS) m.variant.young = false; // grown up (a saved kitten starts counting again)
  if (!isLoadedAt(mobs.world, b)) return;
  if (dist > TELEPORT && isPresent(p) && teleportNear(mobs, m, p)) return;
  m.stillFor = ctx.playerSpeed < STILL ? (m.stillFor ?? 0) + dt : 0;
  m.purrT = (m.purrT ?? 0) - dt; m.heartT = (m.heartT ?? 0) - dt; m.zzzT = (m.zzzT ?? 0) - dt;
  scareFoes(ai);
  const scared = m.hiss > 0;
  if (m.sit) { m.state = "idle"; if (dist < RUN) face(toP); return; }
  if (wantsSleep({stillFor: m.stillFor, dist, sit: m.sit, scared})) { sleep(ai); return; }
  if (m.state === "sleep") { m.state = "idle"; m.bed = null; m.bedGiveUp = 0; } // you moved: it wakes
  if (m.stillFor > 0 && dist < RUB_RANGE && isPresent(p) && !scared) { rub(ai); return; }
  m.bed = null;
  if (dist > FOLLOW) { m.state = "walk"; walk(toP, speed * (dist > RUN ? SPRINT : TROT)); }
  else { m.state = "idle"; face(toP); if (isPresent(p) && Math.random() < dt / FOLLOW_GIFT_MEAN) bringGift(ai); }
}

/** Command. A cat that curls up: on the nearest bed when there is one it can reach, else where it stands. Purrs and breathes in its sleep. */
function sleep(ai) {
  const {mobs, m, dt, walk} = ai, b = m.body;
  m.bedScanT = (m.bedScanT ?? 0) - dt;
  if (m.bed === undefined || m.bed === null && m.bedScanT <= 0) { m.bedScanT = BED_SCAN_EVERY; m.bed = findBed(mobs.world, b); m.bedGiveUp = 0; }
  const bed = m.bed;
  if (bed && m.bedGiveUp < BED_GIVE_UP) {
    const away = hdist(b, {x: bed.x + 0.5, z: bed.z + 0.5});
    if (away > 0.35) { m.state = "walk"; m.bedGiveUp += dt; walk(Math.atan2(-(bed.x + 0.5 - b.x), -(bed.z + 0.5 - b.z)), m.def.speed * TROT); return; }
    b.y = bed.top; b.vy = 0; b.vx = b.vz = 0; b.onGround = true; // on the mattress (a bed has no collision of its own)
  }
  m.state = "sleep";
  if (m.purrT <= 0) { m.purrT = SLEEP_PURR_EVERY; voice(mobs, m, "mob_cat_purr", 0.35); }
  if (m.zzzT <= 0) { m.zzzT = ZZZ_EVERY; speck(mobs, m, ZZZ, 2, 1.6); }
}

/** Command. A cat that rubs against you: walks up, circles close with its tail up and head pushing, purrs, a heart now and then, a gift once in a long while. */
function rub(ai) {
  const {mobs, m, dt, dist, toP, walk, face} = ai, speed = m.def.speed;
  m.state = "rub";
  if (dist > RUB_TOUCH) walk(toP, speed * TROT);
  else { m.circle ??= Math.random() < 0.5 ? 1 : -1; walk(toP + m.circle * Math.PI / 2, speed * CIRCLE); }
  if (dist < RUB_TOUCH * 2) face(toP + (m.circle ?? 1) * Math.PI / 2 * 0.5);
  if (m.purrT <= 0) { m.purrT = PURR_EVERY; voice(mobs, m, "mob_cat_purr", 0.7); }
  if (m.heartT <= 0 && dist < RUB_TOUCH * 2) { m.heartT = HEART_EVERY; speck(mobs, m, HEARTS, 3, 1); }
  if (dist < RUB_TOUCH * 2 && Math.random() < dt / RUB_GIFT_MEAN) bringGift(ai);
}
