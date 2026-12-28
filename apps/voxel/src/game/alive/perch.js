/**
 * Birds that land, peck, lift as a wave and roost (living-world plan A5, agents/plans/alive.md). A flock flies a while, then lands together on
 * what its species can hold with its feet (alive/grip.js: wires and rails in a line, fence and lamp posts, pilings and masts, roofs and ridges,
 * leaves, crops), pecks, and lifts again; anyone coming near lifts the whole flock at once (the scatter of animals.js spreads to the mates).
 * Before dusk the flock picks a roost near its home (finches and crows: a leafy tree, more so in the cold; gulls: pilings and roofs by the water),
 * gathers there with a short chorus and stays all night; a dawn chorus lifts it. The flock's state lives on its group record (mobs.js `groups`), so
 * it costs one block search per flock every FLY_SECONDS, and perched birds skip steering.
 */
import {blocks} from "../blocks.js";
import {DAWN} from "./dayphase.js";
import {SPECIES, gripOfId, appeal, slotsOn, lineYaw, standsAlone, runsAlong} from "./grip.js";

/** Landing gives up after this many seconds (a bird that cannot reach its spot does not hold the flock in the air). */
const LAND_TIMEOUT = 12;
/** Perch search: blocks around the flock's middle and its grid step; roost search around home; the flock sits within ROOST_SPREAD of the first perch found. */
const PERCH_RADIUS = 14, PERCH_STEP = 1, ROOST_RADIUS = 24, ROOST_SPREAD = 3;
/**
 * How far under a column's top block the search looks for a perch (a fence under a wire, a post beside a roof). Not a game rule: a cost bound, so one
 * search stays at about PERCH_RADIUS^2 * 3 block reads; anything deeper is almost always under a roof or a crown the birds cannot get through.
 */
const SCAN_DOWN = 3;
/** A failed search waits this long before the next. */
const RETRY_SECONDS = 4;
/** Roosting begins at this time of day (just before dusk, alive/dayphase.js DUSK 0.45) and ends at DAWN. */
const ROOST_START = 0.44;
/** A bird sits when this close to its spot (blocks; over it by up to the spot's lip as well: it hops down onto a fence post its body could not sink to). */
const SIT_NEAR = 0.35;
/** Chorus: calls per bird when the flock settles to roost and when it wakes, spread over this many seconds. */
const CHORUS_CALLS = 3, CHORUS_SECONDS = 4;
/** Seasons whose nights are cold enough that a roost wants shelter (the season names of seasons.js). */
const COLD_SEASONS = ["fall", "winter"];
/** Birds of a flock standing in a ragged row face about the same way; this is how far (radians) each strays from the flock's heading when no line says which way. */
const FACE_SCATTER = 0.5;

/**
 * Pure function. Whether a block id is somewhere some small bird perches (see alive/grip.js: leaves, crops, thatch, roofs, thin rails, wires,
 * posts). Pillars only count when they stand alone, which needs the world: see perchSpots.
 * @param {number} id
 * @returns {boolean}
 * @example isPerch(ID.oak_leaves) // true
 * @example isPerch(ID.fence) // true (the post top)
 * @example isPerch(ID.stone) // false
 */
export const isPerch = id => !!gripOfId(id);

/**
 * Query. Perch spots [x, y, z, yaw, lip] (the middle of the surface a bird stands on, the way a line runs there or null, and how far its collision stands over it) around (cx, cz), best
 * first, at most `count`, from a grid of `step` blocks within `radius`. Looks at each column's top block and SCAN_DOWN below it for the
 * first thing the species can grip with open air above; a block holds several birds when it is a line. "Best" is distance divided by how much
 * the species likes the thing (grip.js `appeal`).
 * @param {(x: number, z: number) => number} topY - highest block of a column, -1 when not loaded
 * @param {(x: number, y: number, z: number) => number} getBlock
 * @param {number} cx @param {number} cz @param {number} radius @param {number} step @param {number} count
 * @param {{species: object, roosting: boolean, cold: boolean}} [want] - who is looking and why (default: a finch by day)
 * @returns {number[][]}
 * @example perchSpots(topY, getBlock, 0, 0, 14, 2, 3) // [[2.5, 9, 0.5, null], [0.5, 9, 2.5, null], [2.5, 9, 2.5, null]] under one tree
 */
export function perchSpots(topY, getBlock, cx, cz, radius, step, count, want = FINCH_DAY) {
  const found = [], x0 = Math.round(cx), z0 = Math.round(cz), {species, roosting, cold} = want;
  for (let dz = -radius; dz <= radius; dz += step) for (let dx = -radius; dx <= radius; dx += step) {
    const d = Math.hypot(dx, dz);
    if (d > radius) continue;
    const x = x0 + dx, z = z0 + dz, top = topY(x, z);
    if (top < 0) continue;
    for (let y = top; y >= top - SCAN_DOWN; y--) {
      const id = getBlock(x, y, z), g = gripOfId(id), def = blocks[id];
      if (g && (y === top || !blocks[getBlock(x, y + 1, z)]?.solid)) {
        const w = appeal(g, species, roosting, cold);
        if (w > 0 && (!g.pillar || standsAlone(getBlock, x, y, z))) {
          const along = g.along ?? (g.kind === "post" && !g.pillar ? runsAlong(getBlock, x, y, z) : null), n = slotsOn(g, species), yaw = along ? lineYaw(along, 1) : null;
          for (let k = 0; k < n; k++) {
            const off = n > 1 ? ((k + 0.5) / n - 0.5) * (g.run / 16) : 0;
            found.push([d / w, x + (along === "x" ? g.cx + off : g.cx), y + g.top, z + (along === "z" ? g.cz + off : g.cz), yaw, g.lip]);
          }
          break;
        }
      }
      if (def?.solid && def.opaque !== false) break; // the ground or a wall: nothing below is under open sky
    }
  }
  return found.sort((a, b) => a[0] - b[0]).slice(0, count).map(s => s.slice(1));
}

/**
 * Query. Spots for a whole flock in one place: the perch best for the species within `radius` of (cx, cz), then up to `count` spots within
 * ROOST_SPREAD of it, side by side in the same tree or along the same wire, rail or ridge; when that place is too small the rest of the flock takes the next best spots.
 * @returns {number[][]} empty when nothing to perch on is near
 * @example clusterSpots(topY, getBlock, 4, 4, 24, 5).length // 5 when a tree stands within 24 blocks
 */
export function clusterSpots(topY, getBlock, cx, cz, radius, count, want = FINCH_DAY) {
  const first = perchSpots(topY, getBlock, cx, cz, radius, PERCH_STEP, 1, want)[0];
  if (!first) return [];
  const near = perchSpots(topY, getBlock, Math.floor(first[0]), Math.floor(first[2]), ROOST_SPREAD, 1, count, want);
  if (near.length >= count) return near;
  const rest = perchSpots(topY, getBlock, cx, cz, radius, PERCH_STEP, count, want).filter(s => !near.some(n => n[0] === s[0] && n[1] === s[1] && n[2] === s[2]));
  return [...near, ...rest].slice(0, count); // a lone piling or a short wire: the rest of the flock takes the next best perches
}

/** Pure function. Who is looking for a perch: a species row, whether it wants a bed for the night, whether the weather is cold. */
export const wanting = (species, roosting, cold) => ({species, roosting, cold});
const FINCH_DAY = wanting(SPECIES.finch, false, false);

/**
 * Each flock's perch state, keyed by its group record (mobs.js `groups`), or by the finch itself when it has no group. Kept here, not
 * on the group: a finch with no group gets animals.js's shared NO_GROUP, which is frozen. Weak, so a flock that is gone is forgotten.
 */
const flocks = new WeakMap();

/**
 * Query. The perch state of finch `m`'s flock ("fly", "land", "sit", "roost"), or undefined before its first step.
 * @param {object} m @param {{mobs: object[]}} group - its flock (animals.js groupOf)
 * @returns {string|undefined}
 */
export const flockState = (m, group) => flocks.get(group.mobs.length ? group : m)?.state;

/**
 * Command. The perch target of one bird this step, from its flock's state (created and advanced here, kept in `flocks`): null while the flock
 * flies, else the bird's spot `{x, y, z, yaw}`. Sets `m.perched` when the bird sits on it, and turns `m.dir` to the spot's yaw then. A bird with
 * no group is a flock of one. The species is the bird's kind (alive/grip.js SPECIES; a kind with no row is read as a finch).
 *
 * Birds on one line all face the same way (the flock's heading, which changes at each landing: birds on a wire face into the wind together);
 * on a post, a roof or a tree each strays a little from it.
 * @param {object} mobs - the creature manager (`time`, `world`, `ctx.season`, `hooks.sound`)
 * @param {object} m - the bird @param {{mobs: object[]}} group - its flock (animals.js groupOf)
 * @param {number} tod - time of day @param {boolean} scattered - the flock is lifting (someone came near)
 * @returns {{x: number, y: number, z: number, yaw: number}|null}
 */
export function perchTarget(mobs, m, group, tod, scattered) {
  const t = mobs.time, w = mobs.world, key = group.mobs.length ? group : m, species = SPECIES[m.kind] ?? SPECIES.finch;
  let f = flocks.get(key);
  if (!f) flocks.set(key, f = {state: "fly", next: t + species.fly[0] * Math.random(), until: 0, spots: [], calls: [], face: 0, species, alone: group.mobs.length ? null : {mobs: [m]}});
  group = f.alone ?? group;
  const leader = group.mobs[0] === m; // the flock's state moves once a step, on its first bird
  if (leader) advance(f, mobs, group, tod, scattered, w);
  const i = group.mobs.indexOf(m), spot = (f.state === "land" || f.state === "sit" || f.state === "roost") ? f.spots[i] : null;
  if (!spot) { m.perched = false; return null; }
  const yaw = spotYaw(f, spot, i), b = m.body, near = Math.hypot(b.x - spot[0], b.z - spot[2]) < SIT_NEAR && b.y - spot[1] < SIT_NEAR + spot[4] && spot[1] - b.y < SIT_NEAR;
  if (near && !m.perched) { m.perched = true; m.dir = yaw; b.x = spot[0]; b.y = spot[1]; b.z = spot[2]; }
  return {x: spot[0], y: spot[1], z: spot[2], yaw};
}

/**
 * Pure function. The yaw of the bird on a spot [x, y, z, lineYaw|null]: along its line, the way of the two that is nearest the flock's heading;
 * off a line, the flock's heading plus a small stray per bird.
 * @param {{face: number}} f - the flock record @param {number[]} spot @param {number} i - the bird's index in the flock
 * @returns {number}
 * @example spotYaw({face: 0.2}, [0, 0, 0, Math.PI / 2], 0) // Math.PI / 2 (a line along x, facing -x is nearer 0.2 than +x)
 * @example spotYaw({face: 0.2}, [0, 0, 0, null], 0) // 0.2 + the stray of bird 0
 */
export function spotYaw(f, spot, i) {
  if (spot[3] === null) return f.face + Math.sin(i * GOLDEN) * FACE_SCATTER;
  return Math.cos(spot[3] - f.face) >= 0 ? spot[3] : spot[3] + Math.PI;
}
/** Golden angle (radians): a stray per bird index that never repeats and looks random. */
const GOLDEN = 2.399963;

/** Command. Moves a flock's state on: fly -> land -> sit -> fly by the clock, any -> roost at dusk, roost -> fly at dawn, any -> fly when scattered. */
function advance(f, mobs, group, tod, scattered, w) {
  const t = mobs.time, n = group.mobs.length, sp = f.species, topY = (x, z) => w.topY(x, z), getBlock = (x, y, z) => w.getBlock(x, y, z);
  const roosting = sp.roosts && tod >= ROOST_START && tod < DAWN, cold = COLD_SEASONS.includes(mobs.ctx?.season);
  playCalls(f, mobs, t);
  if (f.state === "roost") {
    if (roosting && !scattered) return;
    chorus(f, mobs, group); f.state = "fly"; f.next = t + sp.fly[0]; return; // dawn (or someone at the tree): up they go
  }
  if (roosting && t >= f.next) {
    const home = group.mobs[0].home, spots = clusterSpots(topY, getBlock, home[0], home[1], ROOST_RADIUS, n, wanting(sp, true, cold));
    if (spots.length) { f.state = "roost"; f.spots = spots; f.face = Math.random() * TAU; chorus(f, mobs, group); return; }
    f.next = t + RETRY_SECONDS; f.state = "fly"; return;
  }
  if (scattered) { if (f.state !== "fly") { f.state = "fly"; f.next = t + sp.fly[0] + sp.fly[1] * Math.random(); } return; }
  if (f.state === "fly" && t >= f.next) {
    let cx = 0, cz = 0;
    for (const o of group.mobs) { cx += o.body.x / n; cz += o.body.z / n; }
    const spots = clusterSpots(topY, getBlock, cx, cz, PERCH_RADIUS, n, wanting(sp, false, cold));
    if (spots.length) { f.state = "land"; f.spots = spots; f.face = Math.random() * TAU; f.until = t + LAND_TIMEOUT; } else f.next = t + RETRY_SECONDS;
  } else if (f.state === "land" && (t >= f.until || group.mobs.every((o, i) => o.perched || !f.spots[i]))) {
    f.state = "sit"; f.until = t + sp.sit[0] + sp.sit[1] * Math.random();
  } else if (f.state === "sit" && t >= f.until) {
    f.state = "fly"; f.next = t + sp.fly[0] + sp.fly[1] * Math.random();
  }
}
const TAU = Math.PI * 2;

/** Command. A short chorus: each bird of the flock calls a few times over the next CHORUS_SECONDS of game time (playCalls plays them). */
function chorus(f, mobs, group) {
  for (const o of group.mobs) for (let k = 0; k < CHORUS_CALLS; k++) f.calls.push({bird: o, at: mobs.time + Math.random() * CHORUS_SECONDS});
}

/** Command. Plays the chorus calls that are due, from where each bird is now. */
function playCalls(f, mobs, t) {
  if (!f.calls.length) return;
  for (const c of f.calls) if (c.at <= t && !c.bird.removed) { const b = c.bird.body; mobs.hooks.sound(c.bird.def.snd.idle, b.x, b.y, b.z); }
  f.calls = f.calls.filter(c => c.at > t && !c.bird.removed);
}
