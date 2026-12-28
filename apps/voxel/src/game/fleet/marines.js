/**
 * Marines and deck pilots: the carrier's crew on foot. They stand on the deck and fight hostile creatures that come near. Right click one to
 * recruit it (it joins your squad); `/squad` gives the whole squad one order:
 *   follow: stay close, shoot what comes near     hold: stand still, shoot what comes near
 *   attack: hunt the creature you look at (else the nearest hostile)     cover: crouch behind a block that shields them from the nearest hostile
 * A recruit that falls far behind, or cannot reach you (a ladder), comes to your side again after a few seconds. Recruits never despawn: they ride along while you
 * fly or drive (stowed), wait in the squad when you leave their ground unloaded, step out beside you when you stand on loaded ground, and are saved with the world.
 * The AI is the bestiary's own (bestiary/kit.js `entry`): one `ai` step per creature, a far one thinks only now and then.
 */
import {limb, deco, entry, steer, drive, say, heading, wander} from "../bestiary/kit.js";
import {person, walkPose, gunPose, missBy, jitter, unit, standAt} from "../bestiary/outlaws.js";
import {GUNS, AMMO} from "../military/data.js";

export const MARINE_KIND = "marine";

/**
 * The squad's one order, the creature it names for `attack`, and the recruits that are stowed: {hue, health} of each squad member that is not in the world
 * now (it rode along in your plane or tank, or you went where its ground is not loaded). Stowed recruits step out next to you when you stand on loaded ground.
 * Module state: a world has one player, and `resetSquad` clears it when a world starts.
 */
export const squad = {order: "follow", target: null, stowed: []};
export const ORDERS = {
  follow: "stay close and shoot what comes near",
  hold: "stand still and shoot what comes near",
  attack: "hunt what you are looking at, else the nearest hostile",
  cover: "crouch behind a block from the nearest hostile",
};

/** Command. Back to the default order, no target, nobody stowed. */
export function resetSquad() { squad.order = "follow"; squad.target = null; squad.stowed = []; }

/** The service rifle: the arsenal's ranger rifle, but a marine's rounds do `damage` and carry `spread` degrees of error; `every` s between shots, a reload after `mag` shots. */
const RIFLE = {...GUNS.ranger_rifle, damage: 5, spread: 2.2, every: 0.55, reload: 2.4, knock: 2};
/** Blocks: how far a marine sees a hostile creature, how close it stands to the player when following, how far it will chase an `attack` target and the least range it keeps. */
const SIGHT = 26, STAY = 4, FAR = 14, KEEP = 6;
/** Seconds between two searches for a foe (cheap: a far marine and an idle one do not search every frame). */
const LOOK_EVERY = 0.4;
/** Blocks and seconds: a recruit farther than LOST_DISTANCE (or LOST_HEIGHT above or below you) for LOST_SECONDS is put next to you. */
const LOST_DISTANCE = 60, LOST_HEIGHT = 6, LOST_SECONDS = 4;
/** Seconds the rifle stays up after a shot. */
const FIRE_SHOWS = 0.4;
/** A marine in cover stands up to shoot for this many seconds out of every PEEK_EVERY. */
const PEEK_EVERY = 3.5, PEEK_SECONDS = 1.2;
/** Cover search: rings (blocks) round the marine and headings per ring; a spot is cover when a block lies between its crouched chest (0.7 over the feet) and the foe's eyes. */
const COVER = {rings: [2, 4, 6], dirs: 8, chest: 0.7, eyes: 1.5};
/** Where a marine's rifle starts: blocks in front of its body and over its feet. */
const MUZZLE = {front: 0.55, up: 1.35};
const MUZZLE_FLASH = [1, 0.85, 0.5];
const GOLDEN_ANGLE = 2.399963;

/** Pure function. The side-step of a marine around its leader: a ring spot that differs per creature id so a squad does not stack on one block. @example slotAround(1, 3)[0] // 2.0 (about) */
export const slotAround = (id, radius) => [Math.cos(id * GOLDEN_ANGLE) * radius, Math.sin(id * GOLDEN_ANGLE) * radius];

/**
 * Pure function. How fast a follower walks, from how far it is from where it should stand: still when near, the base speed when some way off, a run when far.
 *
 * @param {number} gap - blocks to its spot @param {number} base - its walking speed
 * @returns {number}
 * @example followSpeed(0.5, 3.4) // 0
 * @example followSpeed(6, 3.4) // 3.4
 * @example followSpeed(30, 3.4) // 5.1
 */
export const followSpeed = (gap, base) => gap < 1.2 ? 0 : gap > 12 ? base * 1.5 : base;

/** Pure function. Whether a creature is something a marine shoots: hostile, not on a friendly or neutral summon team (summon/teams.js), not a friend, a Buddy, a trainer or a dormant statue, and alive. */
export const isFoe = o => !!o.def.hostile && !o.team && !o.friend && !o.buddy && !o.trainer && !o.removed && o.health > 0 && o.state !== "dormant";

/** Query. Whether no block lies on the straight line between two points. */
export const clear = (world, from, to) => { const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], len = Math.hypot(...d) || 1; return !world.raycast(from, d.map(v => v / len), len); };

const muzzleOf = m => [m.body.x - Math.sin(m.yaw) * MUZZLE.front, m.body.y + MUZZLE.up, m.body.z - Math.cos(m.yaw) * MUZZLE.front];
export const chestOf = o => [o.body.x, o.body.y + o.body.h * 0.6, o.body.z];

/**
 * Query. The creature a marine fights: the squad's target when the order is `attack` and it still lives, else the nearest foe in sight (a clear line to it).
 * @returns {object|null}
 */
function pickFoe(a) {
  const {m, mobs} = a, b = m.body;
  if (m.bst.squad && squad.order === "attack" && squad.target && isFoe(squad.target)) return squad.target;
  const range = m.bst.squad && squad.order === "attack" ? SIGHT * 2 : SIGHT, from = muzzleOf(m);
  return mobs.grid.nearest(b.x, b.z, range, o => isFoe(o) && Math.abs(o.body.y - b.y) < SIGHT && clear(mobs.world, from, chestOf(o)), m);
}

/**
 * Command. One rifle shot at a creature: the bullet flies within the spread, a block in the way stops it, a body it passes hurts. Draws the tracer.
 * @param {object} a - AI step @param {object} foe - the target creature
 */
function fire(a, foe) {
  const {m, mobs} = a, w = mobs.world, from = muzzleOf(m), at = chestOf(foe), dist = Math.hypot(at[0] - from[0], at[1] - from[1], at[2] - from[2]);
  const dir = jitter(unit([at[0] - from[0], at[1] - from[1], at[2] - from[2]]), RIFLE.spread), block = w.raycast(from, dir, RIFLE.range);
  const reach = block ? block.t : RIFLE.range, hits = missBy(from, dir, at) < foe.body.w / 2 + 0.2 && reach > dist - 0.5;
  const end = hits ? dist : reach, to = [from[0] + dir[0] * end, from[1] + dir[1] * end, from[2] + dir[2] * end];
  if (!hits && block) mobs.hooks.bulletLanded(block, to, dir); // the hole and dust of the material (military/impacts.js)
  mobs.hooks.tracer(from, to, AMMO[RIFLE.ammo[0]].tracer);
  mobs.hooks.particles.burst(from, MUZZLE_FLASH, 5, 1.5, 0.07, 0.12, 0);
  mobs.hooks.sound(RIFLE.sfx, from[0], from[1], from[2]);
  if (hits) mobs.hurt(foe, RIFLE.damage, m.body.x, m.body.z, RIFLE.knock);
}

/**
 * Query. The nearest cover spot: a cell within the rings where a block stands between the marine's crouched chest and the foe's eyes, or null.
 * @param {object} a - AI step @param {object} foe @returns {number[]|null} [x, z] cell centre
 */
function coverSpot(a, foe) {
  const {m, mobs} = a, b = m.body, w = mobs.world, eyes = [foe.body.x, foe.body.y + COVER.eyes, foe.body.z];
  for (const r of COVER.rings) for (let k = 0; k < COVER.dirs; k++) {
    const t = (k + (m.id % 2) * 0.5) / COVER.dirs * Math.PI * 2, x = Math.floor(b.x + Math.cos(t) * r), z = Math.floor(b.z + Math.sin(t) * r);
    const y = standAt(w, x, Math.floor(b.y), z);
    if (y === null) continue;
    const chest = [x + 0.5, y + COVER.chest, z + 0.5];
    if (!clear(w, chest, eyes)) return [x + 0.5, z + 0.5];
  }
  return null;
}

/**
 * Query. A standing cell beside the player for the creature with this id: [x, y, z] (cell centre, feet), or null when no loaded standing cell is there.
 * @param {object} world @param {{x: number, y: number, z: number}} p - the player's body @param {number} id
 */
function placeBeside(world, p, id) {
  const [dx, dz] = slotAround(id, STAY - 1), x = Math.floor(p.x + dx), z = Math.floor(p.z + dz), y = standAt(world, x, Math.floor(p.y), z);
  return y === null ? null : [x + 0.5, y, z + 0.5];
}

/** Command. Puts a lost recruit on a standing cell beside the player (keeps its place when no cell is loaded there yet). @returns {boolean} whether it moved */
function rejoin(a) {
  const {m, mobs, ctx} = a, at = placeBeside(mobs.world, ctx.player, m.id);
  if (!at) return false;
  const b = m.body; [b.x, b.y, b.z] = at; b.vx = b.vy = b.vz = 0;
  return true;
}

/** Command. A recruit leaves the world and waits in `squad.stowed` (a passenger of your plane or tank, or left where its ground is not loaded: it would fall through the void there). */
export function stow(mobs, m) {
  squad.stowed.push({hue: m.variant.hue, health: m.health});
  mobs.remove(m);
}

/** Command. Stows every recruit in the world (the player took a helm: they ride along). @returns {number} how many */
export function stowAll(mobs) {
  const riders = mobs.list.filter(o => o.kind === MARINE_KIND && o.bst?.squad);
  for (const m of riders) stow(mobs, m);
  return riders.length;
}

/**
 * Command. Stowed recruits step out beside the player, each on a loaded standing cell; the ones that find none wait. @returns {number} how many came out
 * @param {object} mobs @param {{x: number, y: number, z: number}} p - the player's body
 */
export function unstow(mobs, p) {
  const waiting = [];
  let out = 0;
  for (const s of squad.stowed) {
    const at = placeBeside(mobs.world, p, out + waiting.length + 1);
    if (!at) { waiting.push(s); continue; }
    const m = mobs.spawn(MARINE_KIND, at[0], at[1], at[2], {variant: {hue: s.hue}});
    m.health = Math.min(s.health, m.def.health); m.bst = {squad: true};
    out++;
  }
  squad.stowed = waiting;
  return out;
}

/** Query. The squad as save data: {order, crew: [{hue, health}]} (those in the world and the stowed ones), or null when there is no squad. */
export function squadToJSON(mobs) {
  const crew = [...squad.stowed, ...mobs.list.filter(o => o.kind === MARINE_KIND && o.bst?.squad).map(m => ({hue: m.variant.hue, health: m.health}))];
  return crew.length ? {order: squad.order, crew} : null;
}

/** Command. Takes a saved squad back: everyone starts stowed and steps out beside the player once the ground is loaded. @param {object|null|undefined} saved - squadToJSON */
export function restoreSquad(saved) {
  resetSquad();
  if (!saved) return;
  if (saved.order in ORDERS) squad.order = saved.order;
  squad.stowed = saved.crew.map(c => ({hue: c.hue, health: c.health}));
}

/** Command. Walks toward a point at the speed `followSpeed` gives. @returns {number} the gap */
function walkTo(a, x, z, base) {
  const b = a.m.body, gap = Math.hypot(x - b.x, z - b.z), speed = followSpeed(gap, base);
  steer(a, heading(x - b.x, z - b.z), speed);
  a.m.state = speed ? "walk" : "idle";
  return gap;
}

/** Command. The squad member's step after it picked its foe: movement by the order, shooting when it can. */
function squadStep(a, foe) {
  const {m, dt, ctx} = a, p = ctx.player, b = m.body, st = m.bst, speed = m.def.speed;
  const lost = a.dist > LOST_DISTANCE || Math.abs(p.y - b.y) > LOST_HEIGHT;
  st.lostT = lost ? (st.lostT ?? 0) + dt : 0;
  if (st.lostT > LOST_SECONDS && rejoin(a)) st.lostT = 0;
  const order = squad.order, [sx, sz] = slotAround(m.id, STAY - 1), stand = () => walkTo(a, p.x + sx, p.z + sz, speed);
  if (order === "hold") { steer(a, 0, 0, {face: false}); m.state = "idle"; }
  else if (order === "cover" && foe) {
    st.cover = st.cover && Math.hypot(st.cover[0] - b.x, st.cover[1] - b.z) < COVER.rings[2] * 2 ? st.cover : coverSpot(a, foe);
    const gap = st.cover ? walkTo(a, st.cover[0], st.cover[1], speed * 1.2) : 0;
    if (!gap || gap < 0.6) { steer(a, 0, 0, {face: false}); m.state = "cover"; }
  } else if (order === "attack" && foe) {
    const d = Math.hypot(foe.body.x - b.x, foe.body.z - b.z);
    if (d > FAR || !clear(a.mobs.world, muzzleOf(m), chestOf(foe))) walkTo(a, foe.body.x, foe.body.z, speed);
    else if (d < KEEP) steer(a, heading(foe.body.x - b.x, foe.body.z - b.z) + Math.PI, speed * 0.6, {face: false});
    else { steer(a, 0, 0, {face: false}); m.state = "idle"; }
  } else { st.cover = null; stand(); }
  if (!foe) return;
  a.face(heading(foe.body.x - b.x, foe.body.z - b.z));
  shoot(a, foe, order === "cover");
}

/** Command. Fires at the foe on the marine's rhythm: a shot every RIFLE.every s, a reload when the magazine is empty. A marine in cover shoots only while it peeks out. */
function shoot(a, foe, covered) {
  const {m, dt} = a, st = m.bst;
  st.shotT = Math.max(0, (st.shotT ?? 0) - dt); st.peekT = ((st.peekT ?? 0) + dt) % PEEK_EVERY;
  if (st.reloadT > 0 || (covered && st.peekT > PEEK_SECONDS)) return;
  if (st.shotT > 0 || !clear(a.mobs.world, muzzleOf(m), chestOf(foe))) return;
  fire(a, foe);
  st.shotT = RIFLE.every; st.fireT = FIRE_SHOWS; st.loaded--;
  if (st.loaded <= 0) { st.reloadT = RIFLE.reload; say(a, "bst_gun_reload", 0.7); }
}

/**
 * Deck traffic: a crew member with a `beat` (the next post's [x, z], set where the crew is made) walks there and back, resting a while at each end: every TRIP_EVERY
 * seconds (a random time in the range) it sets out at TRIP_SPEED of its walking speed and arrives within TRIP_ARRIVE blocks.
 */
const TRIP_EVERY = [14, 34], TRIP_SPEED = 0.7, TRIP_ARRIVE = 1.5;

/** Pure function. A time from a [lo, hi] range for a random share 0..1. @example inRange([14, 34], 0) // 14 @example inRange([14, 34], 0.5) // 24 */
export const inRange = ([lo, hi], share) => lo + (hi - lo) * share;

/** Command. A crew member nobody recruited: stands about its post (or walks its beat to the next post and back), turns to the player when near, and still defends itself against a foe in sight. */
function onDuty(a, foe) {
  const {m, dist, toP, dt} = a, st = m.bst;
  if (foe) { a.face(heading(foe.body.x - m.body.x, foe.body.z - m.body.z)); steer(a, 0, 0, {face: false}); shoot(a, foe, false); return; }
  st.dutyT = (st.dutyT ?? inRange(TRIP_EVERY, Math.random())) - dt;
  if (m.beat && st.dutyT <= 0) { // out on the beat: toward the far post, or home
    const goal = st.away ? m.home : m.beat;
    if (walkTo(a, goal[0], goal[1], m.def.speed * TRIP_SPEED) < TRIP_ARRIVE) { st.away = !st.away; st.dutyT = inRange(TRIP_EVERY, Math.random()); steer(a, 0, 0, {face: false}); m.state = "idle"; }
    return;
  }
  if (st.away) { steer(a, 0, 0, {face: false}); m.state = "idle"; } else wander(a, 4, 1.4, [2, 4]); // resting at the far post, or about the home post
  if (dist < 6 && m.state !== "walk") a.face(toP);
}

const SKIN = ["#e0b48c", "#c08a60", "#8a5a3a", "#f0cca8"];
const LOOKS = {marine: {shirt: "#4a5a3a", pants: "#3a4430"}, pilot: {shirt: "#8a7a5a", pants: "#6a5a40"}};
/** Pure function. A look from its key: the crew kind ("marine" or "pilot") and a skin, from the creature's key "<kind>:<skin index>". @example marineLook("pilot:2").skin // "#8a5a3a" */
export const marineLook = key => { const [kind, skin = "0"] = String(key ?? "marine:0").split(":"); return {hue: key ?? "marine:0", pilot: kind === "pilot", skin: SKIN[+skin % SKIN.length]}; };
/** Near-pure function (uses Math.random). A random crew look key of one kind. */
export const randomLookKey = kind => `${kind}:${Math.floor(Math.random() * SKIN.length)}`;

const marine = entry(MARINE_KIND, {
  def: {name: "Marine", note: "Carrier crew. Right click to recruit; /squad gives orders.", size: [0.6, 1.8], health: 30, speed: 3.4, cap: 12, danger: 0, hostile: false, keepNear: 130, // unrecruited crew only (mobs.js keeps squad members): it must exceed fleet/runtime.js CREW_NEAR, or a post's marine would be made and removed in turn
    blood: [0.75, 0.2, 0.2],
    drops: [["gnome_coin", 1, 2, 0.5]], snd: {idle: "bst_person_hurt", hurt: "bst_person_hurt", die: "bst_person_die"},
    interact: (mobs, m) => recruit(mobs, m)},
  variant: marineLook,
  model: ({skin, pilot}) => {
    const k = LOOKS[pilot ? "pilot" : "marine"];
    return [
      ...person({skin, shirt: k.shirt, pants: k.pants, boots: "#2a221a", belt: "#4a3a22"}),
      limb("rifle", "handR", [0.08, 0.9, 0.14], [0, 0.1, -0.03], "#5a4a32"), deco("barrelM", "rifle", [0.05, 0.4, 0.05], [0, -0.95, 0], "#4a4e58"),
      ...(pilot
        ? [deco("cap", "head", [0.5, 0.2, 0.5], [0, 0.22, 0], "#6a4a2a"), deco("goggles", "head", [0.46, 0.1, 0.05], [0, 0.12, -0.23], "#d8c060"), deco("scarf", "body", [0.6, 0.12, 0.36], [0, 0.32, 0], "#e8e4dc")]
        : [deco("helmet", "head", [0.5, 0.22, 0.5], [0, 0.24, 0], "#4a5a3a"), deco("strap", "head", [0.46, 0.05, 0.03], [0, -0.1, -0.2], "#2a3020"), deco("vestM", "body", [0.6, 0.46, 0.36], [0, 0.06, 0], "#5a6244")]),
    ];
  },
  ai(a) {
    const {m, dt, mobs} = a, st = m.bst;
    if (st.squad && mobs.world.getBlock(Math.floor(m.body.x), Math.floor(m.body.y) - 1, Math.floor(m.body.z)) === -1) { stow(mobs, m); return true; } // its ground is not loaded (the player went far): it waits in the squad until you stand on loaded ground
    st.lookT = (st.lookT ?? 0) - dt;
    if (st.lookT <= 0) { st.lookT = LOOK_EVERY + Math.random() * 0.1; st.foe = pickFoe(a); }
    if (st.foe && !isFoe(st.foe)) st.foe = null;
    st.loaded ??= RIFLE.mag; st.fireT = Math.max(0, (st.fireT ?? 0) - dt);
    if (st.reloadT > 0) { st.reloadT -= dt; if (st.reloadT <= 0) st.loaded = RIFLE.mag; }
    if (st.squad) squadStep(a, st.foe); else onDuty(a, st.foe);
    if (st.fireT > 0) m.state = "fire";
    return drive(a);
  },
  anim(m, pose) {
    const s = m.state;
    walkPose(pose.set, pose.swing, s === "fire" || s === "cover" || s === "reload");
    gunPose({state: s === "cover" ? "reload" : s}, pose, true);
  },
});

/**
 * Command. The player's right click on a marine: joins or leaves the squad. (mobs.js `interact` calls a kind's `def.interact`.)
 * @param {object} mobs @param {object} m @returns {boolean} true: the click was used
 */
function recruit(mobs, m) {
  m.bst ??= {};
  m.bst.squad = !m.bst.squad;
  mobs.hooks.say(m.bst.squad ? `${m.def.name} joins your squad (${squadSize(mobs)})` : `${m.def.name} goes back to its post`);
  return true;
}

/** Query. How many marines are in the squad (stowed ones too). */
export const squadSize = mobs => mobs.list.filter(o => o.kind === MARINE_KIND && o.bst?.squad).length + squad.stowed.length;

/**
 * Command. Recruits (`on` true) or dismisses (false) every marine within `radius` blocks of a point. @returns {number} how many changed
 * @param {object} mobs @param {number[]} at - [x, y, z] @param {number} radius @param {boolean} on
 */
export function recruitAll(mobs, at, radius, on) {
  let n = 0;
  for (const m of mobs.near(at, radius)) if (m.kind === MARINE_KIND && !!m.bst?.squad !== on) { (m.bst ??= {}).squad = on; n++; }
  return n;
}

export const MARINE_KINDS = {[MARINE_KIND]: marine};
